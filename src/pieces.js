// Бөліктер: бөлу, өшіру, шетінен тарту, мәтін жолағын тарту, таймлайнды басу.
import { $, activeCuts, cutAt, fmtSec, PPS, S, T, tl, TL, Y_CLIP, Y_LANE } from './core.js';
import { movePiece } from './clips.js';
import { justDragged } from './dragpiece.js';
import { paint, rebuild, resegment } from './editor.js';
import { landing, pushSeek, seek, v } from './play.js';
import { laneAdd, padW } from './timeline.js';
import { addText, clamp, dropSel, openTool, refreshUi, selText } from './tools.js';

// ---------- Бөлу: видеоны сызық тұрған жерден бөледі, бөлікті таңдап өшіруге болады ----------

// Бөліктердің шеттері: бөлу белгілері мен қосулы кесінділердің басы-соңы.
function bounds() {
  const b = new Set([0, S.duration]);
  for (const m of S.marks) b.add(m);
  for (const g of S.segs) b.add(g.t0);
  for (const c of activeCuts()) { b.add(Math.max(0, c.start)); b.add(Math.min(S.duration, c.end)); }
  return [...b].sort((x, y) => x - y);
}

export function pieceAt(time) {
  if (!(time >= 0 && time < S.duration) || cutAt(time)) return null;
  const b = bounds();
  for (let i = 0; i < b.length - 1; i++) if (time >= b[i] && time < b[i + 1]) return { start: b[i], end: b[i + 1] };
  return null;
}

export function showPiece(p) {
  S.piece = p;
  S.tab = p ? 'clip' : null;
  S.sheet = null;
  refreshUi();
}

export function splitHere() {
  v.pause();
  const time = T.scrub;
  const p = pieceAt(time);
  // Шетке тым жақын жерден бөлмейміз: одан көзге көрінбейтін қиқым шығады.
  if (p && time - p.start > 0.15 && p.end - time > 0.15) S.marks.push(time);
  // Сызық кесілген жерде тұрса, бөлетін ештеңе жоқ: одан кейінгі бөлікті таңдап береміз.
  const c = cutAt(time);
  showPiece(pieceAt(Math.min(S.duration - 0.01, c ? landing(c) : time + 0.01)));
}

export function deletePiece() {
  const p = S.piece;
  if (!p) return;
  paint(p.start, p.end, true);
  S.marks = S.marks.filter((m) => m <= p.start || m >= p.end);
  S.piece = null;
  S.tab = null;
  rebuild();
  refreshUi();
}

// Таңдалған бөліктің көршісі: dir -1 сол жақтағы, 1 оң жақтағы қалатын бөлік (арадағы кесінділерден аттайды).
// Қалатын бөліктердің бәрі, солдан оңға.
export function keptPieces() {
  const b = bounds();
  const list = [];
  for (let i = 0; i < b.length - 1; i++) if (b[i + 1] - b[i] > 0.02 && !cutAt((b[i] + b[i + 1]) / 2)) list.push({ start: b[i], end: b[i + 1] });
  return list;
}

export function neighbour(p, dir) {
  if (!p) return null;
  const list = keptPieces();
  let i = list.findIndex((x) => Math.abs(x.start - p.start) < 0.01);
  if (i < 0) return null;
  // Екі кесіндінің арасында қалған қиқымды көрші деп санамаймыз: онымен ауысқаны көзге көрінбейді.
  for (i += dir; list[i] && list[i].end - list[i].start < 0.3;) i += dir;
  return list[i] || null;
}

// Бөлікті көршісімен орын ауыстырады.
export function shiftPiece(dir) {
  const p = S.piece;
  const n = neighbour(p, dir);
  if (!n) return;
  v.pause();
  const at = movePiece(p.start, p.end, dir < 0 ? n.start : n.end);
  if (at == null) return;
  resegment();
  seek(at + 0.01);
  showPiece(pieceAt(at + 0.01));
}

// Бөліктің шеті кесілген жермен шектессе, сол кесіндінің арғы шетін береді: бөлікті соған дейін ұзартуға болады.
function cutEdge(x, dir) {
  const on = activeCuts();
  for (let i = 0; i < 60; i++) {
    const c = on.find((k) => (dir < 0
      ? Math.abs(k.end - x) < 0.004 && k.start < x - 0.004
      : Math.abs(k.start - x) < 0.004 && k.end > x + 0.004));
    if (!c) break;
    x = dir < 0 ? c.start : c.end;
  }
  return x;
}

// Таңдалған бөліктің жақтауы: екі шетіндегі тұтқадан тартса, бөлік қысқарады не ұзарады.
const clipEl = $('tl-clip');
clipEl.style.top = Y_CLIP + 'px';
clipEl.style.height = (TL.thumb + TL.wave) + 'px';
const lenEl = $('cl-len');
export let clipDrag = null;
let clipEndAt = 0;

export function placeClip() {
  const p = S.tab === 'clip' ? S.piece : null;
  clipEl.hidden = !p;
  if (!p) return;
  clipEl.style.left = (padW + p.start * PPS) + 'px';
  clipEl.style.width = Math.max(4, (p.end - p.start) * PPS) + 'px';
  lenEl.textContent = fmtSec(p.end - p.start);
}

clipEl.addEventListener('pointerdown', (e) => {
  const side = e.target.dataset.h;
  const p = S.piece;
  if (!side || !p) return;
  e.preventDefault();
  v.pause();
  T.held = true;
  T.lastProg = -1;
  const MIN = 0.2;
  clipDrag = {
    side, x: e.clientX, a: p.start, b: p.end, layer: JSON.stringify(S.layer),
    lo: side === 'l' ? cutEdge(p.start, -1) : p.start + MIN,
    hi: side === 'l' ? p.end - MIN : cutEdge(p.end, 1),
  };
  try { e.target.setPointerCapture(e.pointerId); } catch { /* міндетті емес */ }
});
clipEl.addEventListener('pointermove', (e) => {
  const d = clipDrag;
  if (!d) return;
  const dt = (e.clientX - d.x) / PPS;
  S.layer = JSON.parse(d.layer);
  let a = d.a, b = d.b;
  if (d.side === 'l') {
    a = clamp(d.a + dt, d.lo, d.hi);
    if (a > d.a + 0.01) paint(d.a, a, true);        // қысқарту: артық жер кесіледі
    else if (a < d.a - 0.01) paint(a, d.a, false);  // ұзарту: кесілген жер қайтарылады
    else a = d.a;
  } else {
    b = clamp(d.b + dt, d.lo, d.hi);
    if (b < d.b - 0.01) paint(b, d.b, true);
    else if (b > d.b + 0.01) paint(d.b, b, false);
    else b = d.b;
  }
  S.piece = { start: a, end: b };
  rebuild();
  S.piece = { start: a, end: b };
  refreshUi();
  // Тартып жатқан шеттің кадры көрініп тұрады.
  T.scrub = d.side === 'l' ? a : Math.max(a, b - 0.04);
  pushSeek();
});
const endClipDrag = () => {
  const d = clipDrag;
  if (!d) return;
  clipDrag = null;
  clipEndAt = performance.now();
  T.held = false;
  const p = S.piece;
  if (p) {
    // Көрші бөлікке тірелсе, екеуі қосылып кетпесін: арасына бөлу белгісі қойылады.
    for (const x of [p.start, p.end]) {
      if (x > 0.01 && x < S.duration - 0.01 && !bounds().some((q) => Math.abs(q - x) < 0.004)) S.marks.push(x);
    }
    S.marks = S.marks.filter((m) => !cutAt(m));
    rebuild();
  }
};
clipEl.addEventListener('pointerup', endClipDrag);
clipEl.addEventListener('pointercancel', endClipDrag);

// Таймлайнның кез келген жерін басса, сызық сол сәтке барады.
export function onTimelineClick(e) {
  if (e.target.closest('#tl-sel, #tl-clip') || performance.now() - clipEndAt < 350 || justDragged()) return;
  const r = tl.getBoundingClientRect();
  const y = e.clientY - r.top;
  const t = (e.clientX - r.left + tl.scrollLeft - padW) / PPS;
  // Бөлік, мәтін не субтитр жолы таңдалып тұрғанда басқа жерді басса, таңдау алынады.
  const drop = () => { dropSel(); };
  if (!(t > -0.3 && t < S.duration + 0.3)) { drop(); return; }
  const at = clamp(t, 0, Math.max(0, S.duration - 0.02));
  const slack = 7 / PPS;
  v.pause();
  if (y >= Y_LANE - 2) {
    const kind = y < Y_LANE + TL.lane ? 'text' : 'sub';
    const list = kind === 'sub' ? S.subs.lines : S.texts;
    const add = laneAdd[kind];
    const lx = e.clientX - r.left;
    if (add && lx >= add.x - 4 && lx <= add.x + add.w) {
      if (kind === 'text') addText(); else openTool('sub');
      return;
    }
    const it = [...list].reverse().find((k) => t >= k.start - slack && t <= k.end + slack);
    if (it) {
      seek(clamp(at, it.start + 0.01, Math.max(it.start + 0.01, it.end - 0.02)));
      S.piece = null;
      if (kind === 'sub') { S.subSel = it.id; S.tab = 'sub'; }
      else { S.sel = it.id; S.tab = 'text'; }
      refreshUi();
      return;
    }
  }
  seek(at);
  if (y >= Y_CLIP && y < Y_LANE - 2) {
    // Кесілмеген жерді басса, сол бөлік таңдалады. Кесілген жерде оң жақта «Қайтару» шығады.
    const p = pieceAt(at);
    if (p) showPiece(p);
    else drop();
  } else {
    drop();
  }
}

// Таңдалған мәтіннің (не субтитр жолының) таймлайндағы жақтауы.
const selEl = $('tl-sel');
export let selDrag = null;

export function selItem() {
  if (S.tab === 'text') return selText();
  if (S.tab === 'sub') return S.subs.lines.find((l) => l.id === S.subSel) || null;
  return null;
}

export function placeSel() {
  const it = selItem();
  selEl.hidden = !it;
  if (!it) return;
  selEl.style.left = (padW + it.start * PPS) + 'px';
  selEl.style.width = Math.max(8, (it.end - it.start) * PPS) + 'px';
  selEl.style.top = (Y_LANE + (S.tab === 'text' ? 0 : 1) * TL.lane) + 'px';
}

selEl.addEventListener('pointerdown', (e) => {
  const it = selItem();
  if (!it) return;
  e.preventDefault();
  v.pause();
  let lo = 0, hi = S.duration;
  if (S.tab === 'sub') {
    const L = S.subs.lines;
    const i = L.indexOf(it);
    if (i > 0) lo = Math.min(it.start, L[i - 1].end);
    if (i < L.length - 1) hi = Math.max(it.end, L[i + 1].start);
  }
  selDrag = { it, mode: e.target.dataset.h || 'm', x: e.clientX, s: it.start, e: it.end, lo, hi };
  try { selEl.setPointerCapture(e.pointerId); } catch { /* міндетті емес */ }
});
selEl.addEventListener('pointermove', (e) => {
  const d = selDrag;
  if (!d) return;
  const dt = (e.clientX - d.x) / PPS;
  const MIN = 0.2;
  if (d.mode === 'l') d.it.start = clamp(d.s + dt, d.lo, d.e - MIN);
  else if (d.mode === 'r') d.it.end = clamp(d.e + dt, d.s + MIN, d.hi);
  else {
    const k = clamp(dt, d.lo - d.s, d.hi - d.e);
    d.it.start = d.s + k;
    d.it.end = d.e + k;
  }
  if (S.tab === 'sub') S.subs.edited = true;
  placeSel();
});
const endSelDrag = () => { selDrag = null; };
selEl.addEventListener('pointerup', endSelDrag);
selEl.addEventListener('pointercancel', endSelDrag);
