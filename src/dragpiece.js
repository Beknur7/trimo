// Бөлікті басып тұрып сүйреу: саусақты жібергенде бөлік сызық көрсеткен жерге көшеді.
import { $, PPS, T, tl, Y_CLIP, Y_LANE } from './core.js';
import { movePiece } from './clips.js';
import { resegment } from './editor.js';
import { keptPieces } from './joins.js';
import { pieceAt, showPiece } from './pieces.js';
import { seek, v } from './play.js';
import { padW } from './timeline.js';

// ---------- Сүйреу ----------
// Саусақ бір жерде 0,4 секунд тұрса, сүйреу басталады. Одан бұрын қозғалса, бұл жай айналдыру.

const HOLD = 400;
export let pieceDrag = null; // { p, x, to }
let press = null;
let timer = 0;
let raf = 0;
let endedAt = 0;
export const justDragged = () => performance.now() - endedAt < 450;

const timeAt = (x) => (x - tl.getBoundingClientRect().left + tl.scrollLeft - padW) / PPS;

function cancelPress() {
  clearTimeout(timer);
  press = null;
}

export function onPiecePress(e) {
  cancelPress();
  if (pieceDrag || e.target.closest('#tl-sel, #tl-clip') || (e.pointerType === 'mouse' && e.button !== 0)) return;
  const y = e.clientY - tl.getBoundingClientRect().top + tl.scrollTop;
  if (y < Y_CLIP || y >= Y_LANE - 2) return;
  const p = pieceAt(timeAt(e.clientX));
  if (!p || keptPieces().length < 2) return;
  press = { x: e.clientX, y: e.clientY, sl: tl.scrollLeft, p };
  timer = setTimeout(start, HOLD);
}

function start() {
  const { p, x } = press;
  press = null;
  v.pause();
  T.held = true;
  pieceDrag = { p, x, to: null };
  showPiece(p);
  $('tl-clip').classList.add('is-drag');
  try { navigator.vibrate?.(12); } catch { /* міндетті емес */ }
  raf = requestAnimationFrame(loop);
}

// Саусақ шетке жақындаса, таймлайн өзі жылжиды; түсетін жер ең жақын бөлік шетіне жабысады.
function loop() {
  const d = pieceDrag;
  if (!d) return;
  const r = tl.getBoundingClientRect();
  const edge = 56;
  const push = d.x < r.left + edge ? -(r.left + edge - d.x) : d.x > r.right - edge ? d.x - (r.right - edge) : 0;
  if (push) { T.lastProg = -1; tl.scrollLeft += Math.sign(push) * Math.min(16, 3 + Math.abs(push) / 4); }
  const t = timeAt(d.x);
  let best = null;
  for (const q of keptPieces()) {
    if (Math.abs(q.start - d.p.start) < 0.01) continue;
    for (const c of [q.start, q.end]) if (best == null || Math.abs(c - t) < Math.abs(best - t)) best = c;
  }
  d.to = best != null && (best <= d.p.start - 0.01 || best >= d.p.end + 0.01) ? best : null;
  const el = $('tl-drop');
  el.hidden = d.to == null;
  if (d.to != null) el.style.left = (padW + d.to * PPS) + 'px';
  raf = requestAnimationFrame(loop);
}

export function onPieceMove(e) {
  const x = e.touches ? e.touches[0].clientX : e.clientX;
  const y = e.touches ? e.touches[0].clientY : e.clientY;
  if (pieceDrag) {
    if (e.cancelable) e.preventDefault(); // сүйреп жатқанда таймлайн саусақпен жылжымайды
    pieceDrag.x = x;
  } else if (press && (Math.hypot(x - press.x, y - press.y) > 8 || Math.abs(tl.scrollLeft - press.sl) > 3)) {
    cancelPress();
  }
}

export function onPieceEnd() {
  cancelPress();
  const d = pieceDrag;
  if (!d) return;
  pieceDrag = null;
  cancelAnimationFrame(raf);
  endedAt = performance.now();
  T.held = false;
  T.userScrollAt = endedAt;
  $('tl-drop').hidden = true;
  $('tl-clip').classList.remove('is-drag');
  if (d.to == null) return;
  const at = movePiece(d.p.start, d.p.end, d.to);
  if (at == null) return;
  resegment();
  seek(at + 0.01);
  showPiece(pieceAt(at + 0.01));
}
