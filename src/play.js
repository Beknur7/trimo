// Уақыт пен ойнату: сызықты қою (seek), кесіндіден кідірмей өту, кадр циклі (tick), «Қайтару» батырмасы.
import { t } from '../i18n.js';
import { keptSegments } from '../detect.js';
import { $, activeCuts, cutAt, fmt, outTime, PPS, S, T, tl } from './core.js';
import { draw } from './timeline.js';
import { placeSel, selDrag } from './pieces.js';
import { clamp, fillWrite } from './tools.js';
import { curLine } from './subtitles.js';
import { drawOverlay } from './overlay.js';

// ---------- Уақыт: сызық ортада тұрады, таймлайн астынан жылжиды ----------

const now = () => T.scrub;

export function pushSeek() {
  if (v.seeking) return;
  if (Math.abs((v.currentTime || 0) - T.scrub) > 0.02) {
    try { v.currentTime = T.scrub; } catch { /* видео әлі дайын емес */ }
  }
}

export function seek(t) {
  T.scrub = clamp(t, 0, S.duration);
  pushSeek();
}

export function setPlaying(on) {
  $('play').classList.toggle('is-playing', on);
  $('play').setAttribute('aria-label', t(on ? 'pause' : 'play'));
}

// ---------- Кесілген жерде кідірмей ойнату ----------
// Бір ойнатқышпен кесіндіден аттап өткенде телефон жаңа жерді іздеп, видео бір сәт тоқтап қалады.
// Сондықтан екінші ойнатқыш келесі кесіндінің соңында алдын ала дайын тұрады, жеткенде соған ауысамыз.

export let v = $('v');    // көрініп, ойнап тұрған ойнатқыш
export let vb = $('v2'); // күтіп тұрған екіншісі: келесі кесіндінің соңында дайын тұрады

// Кесіндіден кейін қай сәтке түсеміз. Кесінділер жалғасып тұрса, бәрінен бірден өтеміз.
export function landing(c) {
  let to = c.end + 0.001;
  for (let k = cutAt(to); k && k.end + 0.001 > to; k = cutAt(to)) to = k.end + 0.001;
  return to;
}

// Телефон дыбысты видеоны тек саусақ басылған сәтте бастауға рұқсат береді.
// Сол сәтте екінші ойнатқышты да бір рет қозғап аламыз, кейін өзіміз қоса аламыз.
function prime() {
  if (T.primed) return;
  T.primed = true;
  const b = vb;
  b.muted = true;
  let p;
  try { p = b.play(); } catch { /* рұқсат жоқ: ескі тәсілмен қаламыз */ }
  const done = () => { if (b !== v) b.pause(); b.muted = false; T.standbyAt = -2; };
  if (p && p.then) p.then(done, () => { b.muted = false; });
  else done();
}

function prep() {
  let at = -1;
  if (T.swapOk) {
    const c = activeCuts().find((k) => k.end > T.scrub + 0.02);
    if (c) at = landing(c);
    if (at >= S.duration - 0.05) at = -1;
  }
  if (at === T.standbyAt) return;
  T.standbyAt = at;
  if (at >= 0) { try { vb.currentTime = at; } catch { /* видео әлі дайын емес */ } }
}

function swapTo(to) {
  const a = v, b = vb;
  if (!T.swapOk || Math.abs(T.standbyAt - to) > 0.01 || b.seeking || b.readyState < 2 || Math.abs(b.currentTime - to) > 0.06) return false;
  v = b;
  vb = a;
  let p;
  try { p = b.play(); } catch { p = Promise.reject(); }
  a.pause();
  b.classList.add('is-on');
  a.classList.remove('is-on');
  T.scrub = to;
  T.standbyAt = -2;
  // Браузер екіншісін қосуға рұқсат бермесе, біріншісіне қайтып, бұдан былай ескі тәсілмен аттаймыз.
  p?.catch?.(() => {
    T.swapOk = false;
    if (v !== b) return;
    v = a;
    vb = b;
    a.classList.add('is-on');
    b.classList.remove('is-on');
    a.currentTime = to;
    a.play().catch(() => {});
  });
  return true;
}

export function togglePlay() {
  if (v.paused) {
    const kept = keptSegments(activeCuts(), S.duration);
    if (!kept.length) return;
    const last = kept[kept.length - 1].end;
    if (T.scrub >= last - 0.05) T.scrub = kept[0].start;
    if (Math.abs((v.currentTime || 0) - T.scrub) > 0.02) v.currentTime = T.scrub;
    prime();
    v.play().catch(() => {});
  } else {
    v.pause();
  }
}

export let pillCut = null;
let pillOn = null;
export const resetPill = () => { pillCut = null; };

// Алдын ала көру: түпнұсқа видео ойнайды, кесілген жерге жеткенде аттап өтеді.
export function tick() {
  if ($('editor').classList.contains('is-on')) {
    if (!v.paused && !v.seeking) {
      const t = v.currentTime;
      const c = cutAt(t);
      if (c) {
        const to = landing(c);
        if (to >= S.duration - 0.05) { v.pause(); T.scrub = c.start; v.currentTime = c.start; }
        else if (!swapTo(to)) v.currentTime = to;
      } else {
        T.scrub = t;
      }
    }
    if (!vb.seeking) prep();
    const want = T.scrub * PPS;
    if (!T.held && performance.now() - T.userScrollAt > 160 && Math.abs(tl.scrollLeft - want) > 0.6) {
      tl.scrollLeft = want;
      T.lastProg = tl.scrollLeft;
    }
    $('t-now').textContent = fmt(outTime(T.scrub));

    const c = S.cuts.find((k) => T.scrub >= k.start && T.scrub < k.end) || null;
    if (c !== pillCut || (c && c.on !== pillOn)) {
      pillCut = c;
      pillOn = c ? c.on : null;
      $('cut-tog').hidden = !c;
      if (c) $('cut-tog').textContent = t(c.on ? 'restore' : 'cut');
    }

    if (S.tab === 'sub' && S.subs.lines.length && !selDrag && document.activeElement !== $('wr-input')) {
      const l = curLine();
      if (l && l.id !== S.subSel) {
        S.subSel = l.id;
        placeSel();
        if (S.sheet === 'write') fillWrite();
      }
    }
    draw();
    drawOverlay();
  }
  requestAnimationFrame(tick);
}
