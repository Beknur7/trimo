// Авто монтаж: бір батырмамен пауза мен қайталауды кеседі, субтитр жазады, шаблонды қояды, екпін түсетін жерлерге
// жақындату мен дыбыс эффектісін, астына музыка қояды. Бәрі таймлайнға жолақ болып түседі: адам әрі қарай өзі түзетеді.
// Мұның бәрі телефонның өзінде жасалады. Мағынасына қарай сток кадр іздеу бұл жерде жоқ: оған сервер керек.
import { t } from '../i18n.js';
import { $, activeCuts, S, T, toast } from './core.js';
import { rebuild } from './editor.js';
import { commit } from './history.js';
import { applyPack, packOf } from './packs.js';
import { seek, v } from './play.js';
import { loadSound } from './sound.js';
import { runSubs } from './subtitles.js';
import { closeTool, refreshUi } from './tools.js';

let busy = false;
export const autoBusy = () => busy;

const GAP = 6;      // екі екпіннің арасы кемінде осынша секунд
const ZOOM = 1.6;   // жақындатудың ұзақтығы
const wait = (ms) => new Promise((ok) => setTimeout(ok, ms));

// Екпін түсетін сәттер (таймлайн уақыты): видеоның басы, сосын үзілістен кейін басталатын сөйлемдер.
// Субтитр болмаса, кесілген жерден кейінгі бөліктердің басы алынады.
export function accents() {
  const L = S.subs.lines;
  const starts = L.length
    ? L.filter((l, i) => i === 0 || l.start - L[i - 1].end > 0.25).map((l) => l.start)
    : activeCuts().map((c) => c.end);
  const out = [];
  for (const s of [0.1, ...starts].sort((a, b) => a - b)) {
    if (s + ZOOM > S.duration - 0.2) break;
    if (activeCuts().some((c) => c.start < s + ZOOM && c.end > s)) continue; // кесілген жерге тимейді
    if (!out.length || s - out[out.length - 1] >= GAP) out.push(s);
  }
  return out;
}

// Алдыңғы авто монтаж қойғандарын алып тастайды: қайта басқанда екі еселенбесін.
function clearAuto() {
  S.bands = S.bands.filter((b) => !b.auto);
  S.sound.tracks = S.sound.tracks.filter((x) => !x.auto);
}

async function placeSound(kind, key, start, vol, max) {
  let buf;
  try {
    buf = await loadSound(key);
  } catch {
    return; // интернет жоқ болса, дыбыссыз жалғаса береді
  }
  const end = Math.min(S.duration, start + Math.min(buf.duration, max));
  if (end - start < 0.1) return;
  S.sound.tracks.push({ id: S.nextId++, kind, key, name: '', start, end, off: 0, len: buf.duration, vol, auto: true });
}

export async function autoMontage(key) {
  const p = packOf(key);
  if (busy || !p || !S.segs.length) return false;
  busy = true;
  try {
    v.pause();
    // 1. Қайталанған сөйлемдердің ең жақсысы қалады, паузалар кесіледі.
    S.useRetakes = true;
    $('retakes').checked = true;
    rebuild();
    // 2. Субтитр. Барысы субтитр құралында көрінеді, сол жерден тоқтатуға да болады.
    if (!S.subs.lines.length) {
      S.tab = 'sub';
      S.sheet = null;
      refreshUi();
      runSubs();
      while (S.subBusy) await wait(300);
      if (!S.subs.lines.length && $('sb-err').hidden) return false; // адам өзі тоқтатты
    }
    // 3. Шаблон: субтитр түрі, фильтр, градиент, дауыс.
    clearAuto();
    applyPack(p.key);
    // 4. Екпін: жақындату жолағы мен «whoosh».
    S.bands = S.bands.filter((b) => b.kind !== 'fx');
    const at = accents();
    for (const s of at) S.bands.push({ id: S.nextId++, kind: 'fx', key: 'push', power: 0.5, start: s, end: s + ZOOM, auto: true });
    for (const s of at.slice(1)) await placeSound('sfx', 'whoosh', s, 70, 5);
    // 5. Музыка: дауысты баспайтындай ақырын.
    await placeSound('music', p.music, 0, 22, S.duration);
    closeTool();
    T.lane = 'sub'; // жолақ көп: субтитр қатары ашық тұрсын
    seek(0);
    commit();
    toast(t(S.subs.lines.length ? 'am.done' : 'am.nosubs'));
    return true;
  } finally {
    busy = false;
  }
}
