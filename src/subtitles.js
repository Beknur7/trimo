// Авто субтитр: сөзді тану жұмысшысы, жолдарға бөлу, барысын көрсету.
import { t } from '../i18n.js';
import { alignWords, makeChunks, makeLines, stampWords, SURE, sureWords } from '../subs.js';
import { phrases, SR } from '../retake.js';
import { HOP } from '../detect.js';
import { loadFont, TEMPLATES } from '../text.js';
import { $, fail, S, T, toast } from './core.js';
import { timelinePcm } from './clips.js';
import { seek, v } from './play.js';
import { placeSel, selItem } from './selbar.js';
import { clamp, fillWrite, refreshUi } from './tools.js';
import { commitSoon } from './history.js';

// ---------- Субтитр ----------

let subWorker = null;

export function subItems() {
  const st = S.subs.style;
  return S.subs.lines.filter((l) => l.text.trim()).map((l) => ({ ...st, id: 'sub' + l.id, text: l.text, start: l.start, end: l.end }));
}
export function allItems() {
  return S.subs.lines.length ? [...subItems(), ...S.texts] : S.texts;
}
export function curLine() {
  const L = S.subs.lines;
  if (!L.length) return null;
  const t = T.scrub;
  return L.find((l) => t >= l.start && t < l.end) || L.find((l) => l.start > t) || L[L.length - 1];
}

// Мәтін мен субтитр бір құралда тұрады. S.tab қайсысы таңдалғанын айтады: 'text' не 'sub'.
// Субтитр әлі жасалмаған болса, «Бастау» жолы, танып жатқанда барысы, қалған кезде батырмалар көрінеді.
export function fillSubPanel() {
  if (S.tab !== 'text' && S.tab !== 'sub') return;
  const has = S.subs.lines.length > 0;
  const run = S.subBusy && S.tab === 'sub';
  const empty = !run && S.tab === 'sub' && !has;
  $('sb-run').hidden = !run;
  $('sb-empty').hidden = !empty;
  $('tx-blks').hidden = run || empty;
  if (S.tab === 'sub' && has && !S.subs.lines.some((l) => l.id === S.subSel)) S.subSel = curLine().id;
  const need = !!selItem();
  for (const b of $('p-text').querySelectorAll('[data-need]')) b.disabled = !need;
}

export function stepSub(d) {
  const L = S.subs.lines;
  const i = L.findIndex((l) => l.id === S.subSel);
  const next = L[clamp(i + d, 0, L.length - 1)];
  if (!next) return;
  v.pause();
  S.subSel = next.id;
  seek(next.start + 0.01);
  fillWrite();
  placeSel();
}

function setSubBar(what, p) {
  const pct = Math.round(clamp(p, 0, 1) * 100);
  $('sb-what').textContent = what;
  $('sb-bar').style.width = pct + '%';
  $('sb-n').textContent = pct + '%';
}

export function stopSubs() {
  if (subWorker && S.subBusy) { subWorker.terminate(); subWorker = null; }
  S.subBusy = false;
  S.subJob = null;
}

function subFail(msg, detail) {
  stopSubs();
  fillSubPanel();
  $('sb-hint').hidden = true;
  fail($('sb-err'), msg);
  if (!detail) return;
  // Техникалық себебі: скриншот жіберсе, не болғаны бірден көрінеді.
  const d = document.createElement('small');
  d.className = 'err-d';
  d.textContent = detail;
  $('sb-err').append(d);
}

function subWhy(m) {
  const msg = m.stage === 'lib-fetch' || m.stage === 'model'
    ? t('sb.err.load')
    : t('sb.err.device');
  return [msg, [m.stage, m.threads + ' ' + t('cores'), String(m.message || '').slice(0, 160)].filter(Boolean).join(' · ')];
}

export function runSubs(oneThread = false) {
  if (S.subBusy || !S.segs.length || !S.levels) return;
  $('sb-err').hidden = true;
  $('sb-hint').hidden = false;
  const chunks = makeChunks(phrases(S.db, HOP, S.duration, S.levels), S.duration);
  if (!chunks.length) { subFail(t('sb.err.nospeech')); return; }
  S.subBusy = true;
  const job = S.subJob = {};
  fillSubPanel();
  setSubBar(t('sb.prep'), 0);
  $('sb-why').hidden = true;
  // Браузерден модельді өшірмей сақтауды сұраймыз. Бермесе де жұмыс істейді.
  try { navigator.storage?.persist?.().catch(() => {}); } catch { /* ескі браузер */ }
  const outs = new Array(chunks.length).fill(null);
  try {
    subWorker = subWorker || new Worker(oneThread === true ? 'sub-worker.js?t=1' : 'sub-worker.js', { type: 'module' });
  } catch {
    subFail(t('sb.err.browser'));
    return;
  }
  subWorker.onmessage = (e) => {
    if (S.subJob !== job) return;
    const m = e.data;
    if (m.type === 'load') setSubBar(m.net ? t('sb.net', { mb: m.mb, of: m.of }) : t('sb.open'), m.p);
    else if (m.type === 'store') {
      // Бұрын жүктелген еді, бірақ қазір жоқ: браузер сақтамаған. Себебін айтамыз.
      let before = false;
      try { before = localStorage.getItem('trimo-model') === '1'; } catch { /* сақтау жабық */ }
      $('sb-why').hidden = m.had || !before;
    } else if (m.type === 'ready') {
      try { localStorage.setItem('trimo-model', '1'); } catch { /* сақтау жабық */ }
      $('sb-why').hidden = true;
      setSubBar(t('sb.run'), 0);
    }
    else if (m.type === 'note') console.warn(m.message);
    else if (m.type === 'chunk') {
      outs[m.i] = m;
      setSubBar(t('sb.run'), (m.i + 1) / chunks.length);
    } else if (m.type === 'error') {
      console.error(m.message);
      if (m.threads > 1 && oneThread !== true) {
        // Бірнеше ядромен іске қосылмаса, бір ядромен қайта көреміз: баяу, бірақ сенімді.
        stopSubs();
        runSubs(true);
        return;
      }
      subFail(...subWhy(m));
    } else if (m.type === 'done') {
      // Модель сөздің уақытын берсе, соны аламыз; бермесе, әріп санына қарап шамалаймыз.
      const words = chunks.flatMap((c, i) => {
        const o = outs[i];
        if (!o) return [];
        return o.words && o.words.length ? stampWords(o.words, c) : alignWords(o.text, c);
      });
      S.subBusy = false;
      S.subJob = null;
      S.subs.words = words;
      S.subs.edited = false;
      S.subs.timed = outs.some((o) => o && o.words && o.words.length);
      const tp = TEMPLATES.find((t) => t.key === S.subs.style.tpl);
      const shown = sureWords(words, S.sure);
      const lines = makeLines(shown, tp ? tp.lines : undefined).map((l) => ({ ...l, id: S.nextId++ }));
      if (!lines.length) { subFail(t('sb.err.empty')); return; }
      S.subs.lines = lines;
      commitSoon(50)();
      S.subSel = null;
      loadFont(S.subs.style.font).catch(() => {});
      refreshUi();
      // Күмәнді сөз жасырылса, не жасырылмай тұрса, соны айтамыз: қате сөз неге жоқ не неге бар екені түсінікті болсын.
      const doubt = words.filter((w) => w.p < SURE).length;
      if (doubt) toast(t(shown.length < words.length ? 'su.done' : 'su.kept', { n: doubt }));
    }
  };
  subWorker.onerror = (e) => {
    if (S.subJob !== job) return;
    console.error(e.message || e);
    subFail(t('sb.err.device'), 'worker · ' + String(e.message || 'load').slice(0, 160));
  };
  subWorker.postMessage({ type: 'run', pcm: timelinePcm(), sr: SR, chunks: chunks.map((c) => ({ start: c.start, end: c.end })) });
}

// Таңдалған бір жолды өшіреді. Соңғы жол өшсе, субтитр түгел тазаланады.
export function removeLine() {
  const L = S.subs.lines;
  const i = L.findIndex((l) => l.id === S.subSel);
  if (i < 0) return;
  L.splice(i, 1);
  if (!L.length) { clearSubs(); S.tab = 'text'; refreshUi(); return; }
  S.subs.edited = true; // стиль ауысқанда жолдар қайта жасалып, өшірілгені қайтып келмесін
  S.subSel = L[Math.min(i, L.length - 1)].id;
  refreshUi();
}

export function clearSubs() {
  S.subs.lines = [];
  S.subs.words = null;
  S.subs.edited = false;
  S.subSel = null;
  S.sheet = null;
  refreshUi();
}
