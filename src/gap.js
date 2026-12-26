// Кесілген (қызыл) жер: таймлайнда таңдау, қайтару және біржола алып тастау (#p-gap).
// Алып тасталған жер таймлайннан жоғалады: видео сол жерге қысқарады, кейін тұрғанның бәрі солға жылжиды. Артқа қайтару батырмасы орнына келтіреді.
import { $, activeCuts, cutAt, S } from './core.js';
import { compose, segEnd } from './clips.js';
import { rebuild, resegment, toggleCut } from './editor.js';
import { commit } from './history.js';
import { seek, v } from './play.js';
import { closeTool, refreshUi } from './tools.js';

// ---------- Қызыл жер ----------

// t сәті тұрған қызыл аралық. Жалғасып тұрған кесінділер (пауза мен қолмен кескен жер қатар тұрса) бір аралық саналады.
export function gapAt(t) {
  const c = cutAt(t);
  if (!c) return null;
  const on = activeCuts();
  let a = c.start, b = c.end;
  for (let i = 0; i < 60; i++) {
    const p = on.find((k) => k.start < a - 0.004 && k.end >= a - 0.004);
    const n = on.find((k) => k.end > b + 0.004 && k.start <= b + 0.004);
    if (!p && !n) break;
    if (p) a = p.start;
    if (n) b = n.end;
  }
  return { start: Math.max(0, a), end: Math.min(S.duration, b) };
}

// Барлық қызыл аралық, солдан оңға.
export function gaps() {
  const list = [];
  for (const c of activeCuts()) {
    const g = gapAt((c.start + c.end) / 2);
    if (g && !list.some((x) => Math.abs(x.start - g.start) < 0.004)) list.push(g);
  }
  return list.sort((x, y) => x.start - y.start);
}

// [a, b) аралығын таймлайннан алып тастайды. Таймлайн уақытымен жазылғанның бәрі бірге қысқарады не жылжиды.
export function dropRange(a, b) {
  const len = b - a;
  const f = (t) => (t <= a ? t : t < b ? a : t - len);
  const span = (it) => ({ ...it, start: f(it.start), end: f(it.end) });
  const live = (min) => (it) => it.end - it.start > min;
  S.segs = S.segs.flatMap((g) => {
    const e = segEnd(g), out = [];
    if (g.t0 < a - 1e-6) out.push({ src: g.src, in: g.in, out: g.in + Math.min(e, a) - g.t0, t0: 0 });
    if (e > b + 1e-6) out.push({ src: g.src, in: g.in + Math.max(g.t0, b) - g.t0, out: g.out, t0: 0 });
    return out;
  });
  for (const k of ['pauses', 'retakes', 'layer']) S[k] = S[k].map(span).filter(live(0.02));
  S.marks = S.marks.filter((m) => m <= a || m >= b).map(f).filter((m, i, all) => all.findIndex((x) => Math.abs(x - m) < 0.004) === i);
  S.trans = S.trans.map((e) => ({ ...e, at: f(e.at) })); // қызыл жердегі өту жаңа жікке түседі
  for (const k of ['texts', 'bands', 'pics']) S[k] = S[k].map(span).filter(live(0.05));
  S.sound.tracks = S.sound.tracks.map(span).filter(live(0.05));
  const subs = S.subs;
  subs.lines = subs.lines.map(span).filter(live(0.02));
  if (subs.words) subs.words = subs.words.map(span).filter(live(0.005));
  compose();
}

function done(at) {
  resegment();
  rebuild();
  closeTool();
  seek(Math.min(at, Math.max(0, S.duration - 0.02)));
  commit();
}

export function showGap(g) {
  S.piece = g;
  S.tab = 'gap';
  S.sheet = null;
  refreshUi();
}

export function buildGapUi() {
  $('gp-restore').addEventListener('click', () => {
    const g = S.tab === 'gap' && S.piece;
    if (!g) return;
    v.pause();
    // Аралықтағы әр кесінді қайтарылады (қолмен кескені де, автомат тапқаны да).
    for (let i = 0; i < 60; i++) {
      const c = activeCuts().find((k) => k.start < g.end - 0.004 && k.end > g.start + 0.004);
      if (!c) break;
      toggleCut(c);
    }
    closeTool();
    commit();
  });
  $('gp-del').addEventListener('click', () => {
    const g = S.tab === 'gap' && S.piece;
    if (!g) return;
    v.pause();
    dropRange(g.start, g.end);
    done(g.start);
  });
  $('gp-all').addEventListener('click', () => {
    v.pause();
    const list = gaps();
    // Соңынан бастап аламыз: алдыңғы аралықтардың уақыты өзгермейді.
    for (const g of list.reverse()) dropRange(g.start, g.end);
    done(0);
  });
}
