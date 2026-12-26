// Клиптер: ашылған видеолар (S.srcs) мен олардың таймлайндағы реті (S.segs). Экранға тимейді, тек есеп.
import { analyzeLevels, DB_MIN, findCuts, HOP } from '../detect.js';
import { SR } from '../retake.js';
import { S } from './core.js';

// ---------- Клиптер ----------
// S.srcs: әр видео бір рет талданып, осында тұрады: { id, file, url, duration, db, pcm, levels, retakes, thumbs }.
// S.segs: таймлайн солдан оңға қандай кесінділерден тұратыны: { src, in, out, t0 }.
//   src: видеоның id-і; in, out: сол видеоның ішіндегі секунд; t0: таймлайндағы басы (compose есептейді).
// Қалған күйдің бәрі (кесінділер, белгілер, мәтін, субтитр) таймлайн уақытымен жазылады.

export const srcOf = (id) => S.srcs.find((x) => x.id === id);
export const segEnd = (g) => g.t0 + (g.out - g.in);

// S.segs өзгерген сайын шақырылады: жалғасып тұрған көршілерді біріктіреді, t0 мен жалпы ұзақтықты,
// таймлайн бойындағы дыбыс деңгейін (толқын мен сөз іздеуге керек) қайта есептейді.
export function compose() {
  const segs = [];
  for (const g of S.segs) {
    if (g.out - g.in < 1e-4) continue;
    const p = segs[segs.length - 1];
    if (p && p.src === g.src && Math.abs(p.out - g.in) < 1e-4) p.out = g.out;
    else segs.push({ src: g.src, in: g.in, out: g.out, t0: 0 });
  }
  let t = 0;
  for (const g of segs) { g.t0 = t; t += g.out - g.in; }
  S.segs = segs;
  S.duration = t;
  const one = segs.length === 1 ? srcOf(segs[0].src) : null;
  if (one && segs[0].in === 0 && segs[0].out === one.duration) {
    S.db = one.db;
    S.levels = one.levels;
    return;
  }
  const db = new Float32Array(Math.max(1, Math.ceil(t / HOP))).fill(DB_MIN);
  for (const g of segs) {
    const s = srcOf(g.src);
    const a = Math.round(g.in / HOP), k = Math.round(g.t0 / HOP);
    const n = Math.min(Math.round((g.out - g.in) / HOP), s.db.length - a, db.length - k);
    if (n > 0) db.set(s.db.subarray(a, a + n), k);
  }
  S.db = db;
  S.levels = analyzeLevels(db);
}

// Таймлайндағы t сәті қай видеоның қай секунды.
export function locate(t) {
  let g = S.segs[S.segs.length - 1];
  for (const x of S.segs) if (t < segEnd(x)) { g = x; break; }
  return { seg: g, src: srcOf(g.src), local: Math.min(g.out, Math.max(g.in, g.in + (t - g.t0))) };
}

// Видеоның өз уақытымен берілген аралықтарды (пауза, қайталау) таймлайнға түсіреді.
function through(segs, list, kind) {
  const out = [];
  for (const g of segs) {
    for (const c of list) {
      const a = Math.max(c.start, g.in), b = Math.min(c.end, g.out);
      if (b - a > 0.05) out.push({ ...c, start: g.t0 + a - g.in, end: g.t0 + b - g.in, kind, on: true });
    }
  }
  return out;
}

function pausesOf(s) {
  if (s.cutKey !== S.strength) { s.cutKey = S.strength; s.cuts = findCuts(s.db, s.duration, S.strength, s.levels); }
  return s.cuts;
}

// Бүкіл таймлайнның паузалары, қазіргі қаттылықпен. Әр видео өз дыбыс деңгейімен өлшенеді.
export function autoPauses() {
  return S.segs.flatMap((g) => through([g], pausesOf(srcOf(g.src)), 'pause'));
}

export function newProject(src) {
  S.srcs = [src];
  S.segs = [{ src: src.id, in: 0, out: src.duration }];
  compose();
  S.retakes = through(S.segs, src.retakes, 'retake');
}

// Жаңа видеоны таймлайнның соңына қосады. Қосылған жердің таймлайндағы басын қайтарады.
export function addSource(src) {
  S.srcs.push(src);
  S.segs = [...S.segs, { src: src.id, in: 0, out: src.duration }];
  compose();
  const g = S.segs[S.segs.length - 1];
  S.pauses.push(...through([g], pausesOf(src), 'pause'));
  S.retakes.push(...through([g], src.retakes, 'retake'));
  return g.t0;
}

// [a, b) бөлігін p нүктесіне көшіреді (p бөліктің сыртында). Таймлайн уақытымен жазылғанның бәрі бірге жылжиды.
// Бөліктің жаңа басын қайтарады, көшіретін ештеңе болмаса null.
export function movePiece(a, b, p) {
  if (p > a - 1e-3 && p < b + 1e-3) return null;
  const len = b - a;
  const f = p <= a
    ? (t) => (t < p ? t : t < a ? t + len : t < b ? t - (a - p) : t)
    : (t) => (t < a ? t : t < b ? t + (p - b) : t < p ? t - len : t);
  const edges = [a, b, p].sort((x, y) => x - y);
  // Аралықты үш шеттен бөліп, әр бөлшегін өз орнына жылжытады.
  const pieces = (x, y) => {
    const cut = [x, ...edges.filter((e) => e > x + 1e-6 && e < y - 1e-6), y];
    return cut.slice(1).map((e, i) => { const d = f((cut[i] + e) / 2) - (cut[i] + e) / 2; return [cut[i] + d, e + d, cut[i]]; });
  };
  const ranges = (list, min) => list
    .flatMap((c) => pieces(c.start, c.end).filter(([x, y]) => y - x > min).map(([x, y]) => ({ ...c, start: x, end: y })))
    .sort((x, y) => x.start - y.start);
  const rigid = (it) => { const m = (it.start + it.end) / 2, d = f(m) - m; return { ...it, start: Math.max(0, it.start + d), end: Math.min(S.duration, it.end + d) }; };

  S.segs = S.segs
    .flatMap((g) => pieces(g.t0, segEnd(g)).map(([x, y, from]) => ({ src: g.src, in: g.in + from - g.t0, out: g.in + from - g.t0 + (y - x), t0: x })))
    .sort((x, y) => x.t0 - y.t0);
  S.pauses = ranges(S.pauses, 0.02);
  S.retakes = ranges(S.retakes, 0.02);
  const layer = ranges(S.layer, 1e-3);
  S.layer = [];
  for (const k of layer) {
    const q = S.layer[S.layer.length - 1];
    if (q && q.cut === k.cut && k.start - q.end < 1e-4) q.end = k.end; else S.layer.push(k);
  }
  S.marks = S.marks.map(f).sort((x, y) => x - y);
  S.trans = S.trans.map((e) => ({ ...e, at: f(e.at) })); // бөліктің басындағы өту бөлікпен бірге көшеді
  S.texts = S.texts.map(rigid);
  S.bands = S.bands.map(rigid);
  const subs = S.subs;
  subs.lines = subs.lines.map(rigid).sort((x, y) => x.start - y.start);
  for (let i = 0; i < subs.lines.length - 1; i++) {
    if (subs.lines[i].end > subs.lines[i + 1].start) subs.lines[i].end = Math.max(subs.lines[i].start + 0.05, subs.lines[i + 1].start);
  }
  if (subs.words) subs.words = subs.words.map(rigid).sort((x, y) => x.start - y.start);
  compose();
  return f(a);
}

// [a, b) бөлігінің көшірмесін b нүктесіне қояды, одан кейінгінің бәрі оңға жылжиды. Көшірменің басын қайтарады.
export function insertCopy(a, b) {
  const len = b - a;
  const sh = (t) => (t < b - 1e-6 ? t : t + len);
  const grow = (it) => ({ ...it, start: sh(it.start), end: it.end <= b + 1e-6 ? it.end : it.end + len });
  const copy = S.segs.flatMap((g) => {
    const x = Math.max(a, g.t0), y = Math.min(b, segEnd(g));
    return y - x > 1e-4 ? [{ src: g.src, in: g.in + x - g.t0, out: g.in + y - g.t0, t0: x + len }] : [];
  });
  const rest = S.segs.flatMap((g) => {
    if (segEnd(g) <= b + 1e-6 || g.t0 >= b - 1e-6) return [{ ...g, t0: sh(g.t0) }];
    return [{ ...g, out: g.in + b - g.t0 }, { src: g.src, in: g.in + b - g.t0, out: g.out, t0: b + len }];
  });
  S.segs = [...rest, ...copy].sort((x, y) => x.t0 - y.t0);
  for (const k of ['pauses', 'retakes', 'layer', 'texts', 'bands']) S[k] = S[k].map(grow);
  S.subs.lines = S.subs.lines.map(grow);
  if (S.subs.words) S.subs.words = S.subs.words.map(grow);
  // Көшірме келесі кадрмен жалғасып кетпесін: соңына бөлу белгісі қойылады.
  S.marks = [...S.marks.map(sh).filter((m) => Math.abs(m - (b + len)) > 1e-3), b + len].sort((x, y) => x - y);
  S.trans = S.trans.map((e) => ({ ...e, at: sh(e.at) }));
  compose();
  S.marks = S.marks.filter((m) => m < S.duration - 0.05);
  return b;
}

// Сөзді тануға арналған 16 кГц дыбыс, таймлайн ретімен.
export function timelinePcm() {
  const one = S.segs.length === 1 ? srcOf(S.segs[0].src) : null;
  if (one && S.segs[0].in === 0 && S.segs[0].out === one.duration) return one.pcm;
  const out = new Float32Array(Math.ceil(S.duration * SR) + SR);
  for (const g of S.segs) {
    const s = srcOf(g.src);
    const a = Math.round(g.in * SR), k = Math.round(g.t0 * SR);
    const n = Math.min(Math.round((g.out - g.in) * SR), s.pcm.length - a, out.length - k);
    if (n > 0) out.set(s.pcm.subarray(a, a + n), k);
  }
  return out;
}

// Сақтауға: қалатын аралықтар қай видеоның қай жерінен алынатыны, шығатын ретімен.
// in, end: видеоның өз уақыты; tl: таймлайндағы басы; o: жаңа видеодағы басы.
export function runsFor(kept) {
  const out = [];
  let o = 0;
  for (const k of kept) {
    for (const g of S.segs) {
      const a = Math.max(k.start, g.t0), b = Math.min(k.end, segEnd(g));
      if (b - a < 1e-3) continue;
      out.push({ src: srcOf(g.src), in: g.in + a - g.t0, end: g.in + b - g.t0, tl: a, o });
      o += b - a;
    }
  }
  return out;
}
