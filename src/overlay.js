// Видео үстіндегі қабат: фото, градиент, мәтінді салу; мәтін мен фотоны саусақпен жылжыту, үлкейту.
import { drawTexts, SIZE_MAX, SIZE_MIN } from '../text.js';
import { $, og, ov, S, T } from './core.js';
import { aimPlayers, fitPlayers, togglePlay, v } from './play.js';
import { drawPics, PIC_MAX, PIC_MIN, selPic } from './pics.js';
import { syncVids } from './vidpics.js';
import { clamp, dropSel, fillStyle, openTool, openWrite, refreshUi, selectText, styleTarget } from './tools.js';
import { drawShade, shadeAt } from './shade.js';
import { drawLook } from './look.js';
import { drawSafe } from './safe.js';
import { primeKeys, syncKeys } from './keyui.js';
import { drawMark, markHit, openMark } from './mark.js';
import { drawCover } from './cover.js';
import { allItems } from './subtitles.js';

// ---------- Видео үстіндегі қабат: мәтінді көрсетеді, саусақпен жылжытуға, үлкейтуге береді ----------

export let ovBoxes = [];
let picBoxes = [];
let ovRect = { ox: 0, oy: 0, k: 1 };
let drag = null;
let pinch = null;
const touches = new Map();
let tapDown = false;
let snapX = false;

// Қазір өлшемі өзгеретін нәрсе: таңдалған фото (ені) не мәтін (қарпінің өлшемі).
const sizer = () => (S.tab === 'pic'
  ? { item: selPic(), key: 'w', min: PIC_MIN, max: PIC_MAX }
  : { item: styleTarget(), key: 'size', min: SIZE_MIN, max: SIZE_MAX });

function selBox() {
  if (S.tab === 'pic') return picBoxes.find((x) => x.pid === S.picSel) || null;
  if (S.tab === 'sub') return ovBoxes.find((x) => typeof x.id === 'string') || null;
  if (S.tab === 'text') return ovBoxes.find((x) => x.id === S.sel) || null;
  return null;
}

export function drawOverlay() {
  syncKeys();
  const st = $('stage');
  const w = st.clientWidth, h = st.clientHeight;
  const dpr = Math.min(window.devicePixelRatio || 1, 3);
  if (ov.width !== Math.round(w * dpr) || ov.height !== Math.round(h * dpr)) {
    ov.width = Math.round(w * dpr);
    ov.height = Math.round(h * dpr);
  }
  og.setTransform(1, 0, 0, 1, 0, 0);
  og.clearRect(0, 0, ov.width, ov.height);
  if (!S.width || !w || !h) { ovBoxes = []; return; }
  const k = Math.min(w / S.width, h / S.height);
  const ox = (w - S.width * k) / 2, oy = (h - S.height * k) / 2;
  if (ovRect.ox !== ox || ovRect.oy !== oy || ovRect.k !== k || ovRect.w !== S.width) fitPlayers(ox, oy, S.width * k, S.height * k);
  ovRect = { ox, oy, k, w: S.width };
  aimPlayers();
  drawLook(ox, oy, S.width * k, S.height * k);
  const items = allItems();
  og.setTransform(dpr * k, 0, 0, dpr * k, ox * dpr, oy * dpr);
  og.save();
  og.beginPath();
  og.rect(0, 0, S.width, S.height);
  og.clip();
  syncVids(T.scrub, !v.paused);
  picBoxes = drawPics(og, S.width, S.height, T.scrub);
  drawShade(og, S.width, S.height, shadeAt(T.scrub));
  // Тоқтап тұрғанда таңдалған мәтін анимациясыз салынады: кіру анимациясының басында көрінбей қалмасын.
  ovBoxes = drawTexts(og, S.width, S.height, items, T.scrub, !v.paused ? null : S.tab === 'text' ? S.sel : S.tab === 'sub' && S.subSel ? 'sub' + S.subSel : null);
  og.restore();
  drawMark(og, S.width, S.height);
  drawSafe(og, S.width, S.height, 1 / k);
  drawCover(og, S.width, S.height, 1 / k);
  if (drag && snapX) {
    og.fillStyle = '#F0553A';
    og.fillRect(S.width / 2 - 1 / k, 0, 2 / k, S.height);
  }
  const b = selBox();
  if (b) {
    const pad = 5 / k;
    og.strokeStyle = 'rgba(0,0,0,0.5)';
    og.lineWidth = 3 / k;
    og.strokeRect(b.x - pad, b.y - pad, b.w + pad * 2, b.h + pad * 2);
    og.strokeStyle = '#FFFFFF';
    og.lineWidth = 1.5 / k;
    og.strokeRect(b.x - pad, b.y - pad, b.w + pad * 2, b.h + pad * 2);
    // Бұрыштағы нүкте: тартса, мәтін үлкейеді не кішірейеді.
    og.beginPath();
    og.arc(b.x + b.w + pad, b.y + b.h + pad, 7 / k, 0, Math.PI * 2);
    og.fillStyle = '#FFFFFF';
    og.fill();
    og.strokeStyle = 'rgba(0,0,0,0.55)';
    og.lineWidth = 1.5 / k;
    og.stroke();
  }
}

function ovPoint(e) {
  const r = ov.getBoundingClientRect();
  return { x: (e.clientX - r.left - ovRect.ox) / ovRect.k, y: (e.clientY - r.top - ovRect.oy) / ovRect.k };
}

function touchDist() {
  const [a, b] = [...touches.values()];
  return Math.hypot(a.x - b.x, a.y - b.y);
}

ov.addEventListener('pointerdown', (e) => {
  drawOverlay(); // соңғы орындарын жаңартамыз
  touches.set(e.pointerId, { x: e.clientX, y: e.clientY });
  // Екі саусақ: таңдалған мәтінді шымшып үлкейту.
  if (touches.size === 2) {
    const z = sizer();
    drag = null;
    tapDown = false;
    if (z.item) pinch = { ...z, d: Math.max(1, touchDist()), size: z.item[z.key] };
    return;
  }
  const p = ovPoint(e);
  const k = ovRect.k;
  try { ov.setPointerCapture(e.pointerId); } catch { /* міндетті емес */ }
  const sb = selBox();
  const z = sizer();
  if (sb && z.item) {
    const pad = 5 / k;
    if (Math.hypot(p.x - (sb.x + sb.w + pad), p.y - (sb.y + sb.h + pad)) < 22 / k) {
      v.pause();
      const cx = z.item.x * S.width, cy = z.item.y * S.height;
      drag = { mode: 'size', ...z, size: z.item[z.key], cx, cy, d0: Math.max(1, Math.hypot(p.x - cx, p.y - cy)), moved: true };
      return;
    }
  }
  const slack = 10 / k;
  const hit = [...ovBoxes].reverse().find((b) => p.x >= b.x - slack && p.x <= b.x + b.w + slack && p.y >= b.y - slack && p.y <= b.y + b.h + slack);
  const isSub = hit && typeof hit.id === 'string';
  const item = isSub ? S.subs.style : hit && S.texts.find((x) => x.id === hit.id);
  if (item && !isSub) primeKeys(item); // кілті бар мәтін көрініп тұрған жерінен сүйретілсін
  if (!item) {
    // Мәтінге тимесе, астындағы фотоны іздейміз.
    const pb = [...picBoxes].reverse().find((b) => p.x >= b.x && p.x <= b.x + b.w && p.y >= b.y && p.y <= b.y + b.h);
    const pic = pb && S.pics.find((x) => x.id === pb.pid);
    if (pic) primeKeys(pic);
    // Бос жер басылды: trimo белгісінің үсті болса оның парағы ашылады, әйтпесе ойнату-тоқтату.
    if (!pic) { if (markHit(p.x, p.y, S.width, S.height)) { v.pause(); openMark(); } else tapDown = true; return; }
    v.pause();
    drag = { mode: 'move', free: true, item: pic, dx: p.x - pic.x * S.width, dy: p.y - pic.y * S.height, sx: e.clientX, sy: e.clientY, moved: false, wasSel: false };
    if (S.tab !== 'pic' || S.picSel !== pic.id) {
      S.picSel = pic.id;
      S.tab = 'pic';
      S.sheet = null;
      S.piece = null;
      refreshUi();
    }
    return;
  }
  v.pause();
  const wasSel = isSub ? S.tab === 'sub' : S.tab === 'text' && S.sel === item.id;
  drag = { mode: 'move', id: hit.id, item, dx: p.x - item.x * S.width, dy: p.y - item.y * S.height, sx: e.clientX, sy: e.clientY, moved: false, wasSel };
  if (isSub) { if (S.tab !== 'sub') openTool('sub'); }
  else if (!wasSel) selectText(item.id);
});
ov.addEventListener('pointermove', (e) => {
  if (touches.has(e.pointerId)) touches.set(e.pointerId, { x: e.clientX, y: e.clientY });
  if (pinch && touches.size === 2) {
    pinch.item[pinch.key] = clamp(pinch.size * (touchDist() / pinch.d), pinch.min, pinch.max);
    return;
  }
  if (!drag) return;
  const p = ovPoint(e);
  const item = drag.item;
  if (drag.mode === 'size') {
    const d = Math.hypot(p.x - drag.cx, p.y - drag.cy);
    item[drag.key] = clamp(drag.size * (d / drag.d0), drag.min, drag.max);
    return;
  }
  if (!drag.moved && Math.hypot(e.clientX - drag.sx, e.clientY - drag.sy) < 4) return;
  drag.moved = true;
  // Мәтін кадрдан шығып кетпесін.
  const box = ovBoxes.find((b) => b.id === drag.id);
  // Фото кадрдан жартылай шыға алады: тек ортасы ішінде қалады.
  const hw = drag.free ? 0 : box ? Math.min(0.5, box.w / 2 / S.width) : 0.04;
  const hh = drag.free ? 0 : box ? Math.min(0.5, box.h / 2 / S.height) : 0.04;
  let x = clamp((p.x - drag.dx) / S.width, hw, 1 - hw);
  snapX = Math.abs(x - 0.5) < 0.025;
  if (snapX) x = 0.5;
  item.x = x;
  item.y = clamp((p.y - drag.dy) / S.height, hh, 1 - hh);
});
function endTouch(e, cancelled) {
  touches.delete(e.pointerId);
  if (pinch) {
    if (touches.size < 2) pinch = null;
    if (S.sheet === 'style') fillStyle();
    return;
  }
  if (drag) {
    const d = drag;
    drag = null;
    snapX = false;
    if (d.mode === 'size') { if (S.sheet === 'style') fillStyle(); }
    // Таңдалып тұрған мәтінді тағы бір басса, жазуға ашылады.
    else if (!cancelled && !d.moved && d.wasSel) openWrite();
  } else if (tapDown && !cancelled) {
    // Бөлік, мәтін не субтитр таңдалып тұрса, видеоны басу алдымен таңдауды алады.
    if (!dropSel()) togglePlay();
  }
  tapDown = false;
}
ov.addEventListener('pointerup', (e) => endTouch(e, false));
ov.addEventListener('pointercancel', (e) => endTouch(e, true));
