// Таймлайнды салу: сызғыш, видео жолағы (кадрлары thumbs.js-тен), дыбыс толқыны, кесілген жерлер. Астындағы жолақтарды tllanes.js салады.
import { DB_MIN, HOP } from '../detect.js';
import { $, canvas, ctx, fmt, laneList, PPS, S, tabLane, textRows, tl, TL, TL_MAX, tlh, tlIn, Y_CLIP, Y_WAVE } from './core.js';
import { segEnd, srcOf } from './clips.js';
import { joinButtons, joinOf, transOf } from './joins.js';
import { placeSel, selItem } from './selbar.js';
import { drawLanes } from './tllanes.js';
export { laneAdd } from './tllanes.js'; // ескі атауы: сынақтар осы жерден оқиды

// ---------- Таймлайн ----------

const C = {};
const UI_FONT = 'Onest, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
let hatch = null;
let hatch2 = null;
export let padW = 0;
function stripes(color) {
  const p = document.createElement('canvas');
  p.width = p.height = 8;
  const g = p.getContext('2d');
  g.strokeStyle = color;
  g.globalAlpha = 0.7;
  g.lineWidth = 1.4;
  g.beginPath();
  g.moveTo(-2, 10); g.lineTo(10, -2);
  g.moveTo(-6, 6); g.lineTo(6, -6);
  g.moveTo(2, 14); g.lineTo(14, 2);
  g.stroke();
  return ctx.createPattern(p, 'repeat');
}

export function readColors() {
  const cs = getComputedStyle(document.documentElement);
  for (const k of ['bg', 'surface', 'raise', 'stage', 'ink', 'ink2', 'ink3', 'line', 'accent', 'accent-soft', 'retake', 'retake-soft', 'bar', 'bar-ink', 'sub', 'sub-ink', 'snd', 'snd-ink', 'sfx', 'sfx-ink', 'pic', 'pic-ink', 'txi', 'txi-ink', 'fxb', 'fxb-ink', 'lkb', 'lkb-ink', 'shb', 'shb-ink', 'bgb', 'bgb-ink', 'mkb', 'mkb-ink']) C[k] = cs.getPropertyValue('--' + k).trim();
  hatch = stripes(C.accent);
  hatch2 = stripes(C.retake);
}

export function layoutTimeline() {
  padW = tl.clientWidth / 2;
  tlIn.style.width = Math.ceil(S.duration * PPS + tl.clientWidth) + 'px';
  $('tl-cover').style.left = Math.round(padW - 58) + 'px'; // обложка батырмасы бірінші клиптің алдында
  placeSel();
}

// Қатар көп болса таспа тігінен айналады. Бірдеңе таңдалғанда оның қатары көрінетін жерге келтіріледі (бір рет: әрі қарай адам өзі айналдырады).
let shown = '';
function reveal() {
  const it = selItem();
  const key = S.tab + ':' + (it ? it.id : S.piece ? S.piece.start : '');
  if (key === shown) return;
  shown = key;
  if (S.tab === 'clip' || S.tab === 'gap') { tl.scrollTop = 0; return; }
  if (!it) return;
  const kind = tabLane(), row = S.tab === 'text' ? textRows().of[it.id] : 0;
  const ln = laneList().find((x) => x.kind === kind && x.row === row);
  if (!ln) return;
  // Қатар көрінбей тұрса, ол сыятындай ең аз айналдырамыз: видео жолағы мүмкіндігінше көрініп тұрсын.
  const want = Math.max(0, ln.y + ln.h + 4 - tl.clientHeight);
  if (ln.y - 2 < tl.scrollTop || want > tl.scrollTop) tl.scrollTop = want;
}

function rr(x, y, w, h, r) {
  ctx.beginPath();
  if (ctx.roundRect) ctx.roundRect(x, y, w, h, r); else ctx.rect(x, y, w, h);
}

export function draw() {
  if (!S.db) return;
  const w = tl.clientWidth;
  if (!w) return;
  const dpr = Math.min(window.devicePixelRatio || 1, 3);
  const TLH = tlh();
  if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(TLH * dpr)) {
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(TLH * dpr);
    canvas.style.width = w + 'px';
    canvas.style.height = TLH + 'px';
    tlIn.style.height = TLH + 'px';
    tl.parentElement.style.height = Math.min(TLH, TL_MAX) + 'px'; // қатар қосылғанда таспа биіктейді, шегінен асса тігінен айналады
    tl.classList.toggle('tall', TLH > TL_MAX);
    if (TLH <= TL_MAX) tl.scrollTop = 0;
    layoutTimeline();
  }
  reveal();
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, w, TLH);

  const sx = tl.scrollLeft;
  const t2x = (t) => t * PPS + padW - sx;
  const x0 = Math.max(0, t2x(0));
  const x1 = Math.min(w, t2x(S.duration));
  if (x1 <= x0) return;

  // Уақыт белгілері.
  ctx.fillStyle = C.ink2;
  ctx.font = '500 9.5px ' + UI_FONT;
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'center';
  const s0 = Math.max(0, Math.floor((sx - padW) / PPS));
  const s1 = Math.min(Math.floor(S.duration), Math.ceil((sx - padW + w) / PPS));
  for (let s = s0; s <= s1; s++) {
    const x = t2x(s);
    if (s % 2 === 0) ctx.fillText(fmt(s), x, TL.ruler / 2);
    else { ctx.globalAlpha = 0.5; ctx.beginPath(); ctx.arc(x, TL.ruler / 2, 1.2, 0, Math.PI * 2); ctx.fill(); ctx.globalAlpha = 1; }
  }
  ctx.textAlign = 'left';

  drawLanes({ t2x, x0, x1, w, C, rr });

  // Видео жолағы: үстінде кадрлар, астында дауыс толқыны.
  const clipH = TL.thumb + TL.wave;
  ctx.save();
  rr(x0, Y_CLIP, x1 - x0, clipH, 8);
  ctx.clip();
  ctx.fillStyle = C.stage;
  ctx.fillRect(x0, Y_CLIP, x1 - x0, TL.thumb);
  // Әр клиптің кадрлары өз басынан басталады, сондықтан бөлікті көшіргенде суреті бірге көшеді.
  for (const g of S.segs) {
    const ga = t2x(g.t0), gb = t2x(segEnd(g));
    if (gb <= 0 || ga >= w) continue;
    const th = srcOf(g.src).thumbs;
    const step = srcOf(g.src).thumbStep || 2;
    ctx.save();
    ctx.beginPath();
    ctx.rect(ga, Y_CLIP, gb - ga, TL.thumb);
    ctx.clip();
    for (let k = Math.max(0, Math.floor(-ga / TL.thumb)); ; k++) {
      const xa = ga + k * TL.thumb;
      if (xa >= Math.min(gb, w)) break;
      const im = th[Math.floor((g.in + ((k + 0.5) * TL.thumb) / PPS) / step)];
      if (im) ctx.drawImage(im, xa, Y_CLIP, TL.thumb, TL.thumb);
    }
    ctx.restore();
  }
  ctx.fillStyle = C.surface;
  ctx.fillRect(x0, Y_WAVE, x1 - x0, TL.wave);

  const step = 3;
  const lv = S.levels;
  const span = Math.max(12, lv.range);
  const mid = Y_WAVE + TL.wave / 2;
  const g0 = Math.floor((x0 + sx - padW) / step) * step;
  ctx.fillStyle = C.ink;
  for (let gx = g0; gx - sx + padW < x1; gx += step) {
    const x = gx - sx + padW;
    const ta = gx / PPS, tb = (gx + step) / PPS;
    const i0 = Math.max(0, Math.floor(ta / HOP));
    const i1 = Math.min(S.db.length, Math.ceil(tb / HOP));
    let m = DB_MIN;
    for (let i = i0; i < i1; i++) if (S.db[i] > m) m = S.db[i];
    const norm = Math.min(1, Math.max(0, (m - lv.floor) / span));
    const h = 2 + norm * (TL.wave - 6);
    ctx.globalAlpha = 0.8;
    ctx.fillRect(x, mid - h / 2, 2, h);
  }
  ctx.globalAlpha = 1;

  // Кесілетін жерлер.
  for (const c of S.cuts) {
    const a = Math.max(x0, t2x(c.start));
    const b = Math.min(x1, t2x(c.end));
    if (b <= 0 || a >= w || b <= a) continue;
    const rt = c.kind === 'retake';
    if (c.on) {
      ctx.globalAlpha = 0.66;
      ctx.fillStyle = C.bg;
      ctx.fillRect(a, Y_CLIP, b - a, clipH);
      ctx.globalAlpha = 1;
      ctx.fillStyle = rt ? hatch2 : hatch;
      ctx.fillRect(a, Y_CLIP, b - a, clipH);
    } else {
      ctx.strokeStyle = rt ? C.retake : C.accent;
      ctx.lineWidth = 1.5;
      ctx.setLineDash([4, 3]);
      ctx.strokeRect(a + 0.75, Y_CLIP + 0.75, Math.max(1, b - a - 1.5), clipH - 1.5);
      ctx.setLineDash([]);
    }
  }
  // Бөлу белгілері: кадр таспасындағы жіңішке саңылау.
  ctx.fillStyle = C.bg;
  for (const m of [...S.marks, ...S.segs.slice(1).map((g) => g.t0)]) {
    const x = t2x(m);
    if (x > x0 && x < x1) ctx.fillRect(x - 1, Y_CLIP, 2, clipH);
  }
  ctx.restore();

  // Түйіс батырмалары: екі бөлік түйіскен жерде тұрады, басса өту таңдалады (transui.js). Өтуі бары қызғылт, жоғы ақ.
  const open = S.sheet === 'trans' ? joinOf(S.join) : null;
  const jy = Y_CLIP + TL.thumb / 2;
  for (const j of joinButtons()) {
    const x = t2x((j.a + j.b) / 2);
    if (x < -12 || x > w + 12) continue;
    const set = !!transOf(j);
    if (open && open.b === j.b) {
      // Парағы ашық тұрған түйіс: батырманың айналасында жиек (ақ батырмада қызғылт, қызғылт батырмада ақ).
      ctx.fillStyle = set ? '#fff' : C.accent;
      rr(x - 11, jy - 11, 22, 22, 7);
      ctx.fill();
    }
    ctx.fillStyle = set ? C.accent : '#fff';
    rr(x - 8.5, jy - 8.5, 17, 17, 5);
    ctx.fill();
    ctx.strokeStyle = 'rgba(0, 0, 0, .55)';
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.fillStyle = set ? '#fff' : '#1b1b1e';
    ctx.beginPath();
    if (set) {
      // Өту белгісі: бір-біріне қараған екі үшбұрыш.
      ctx.moveTo(x - 5, jy - 4.5); ctx.lineTo(x, jy); ctx.lineTo(x - 5, jy + 4.5);
      ctx.moveTo(x + 5, jy - 4.5); ctx.lineTo(x, jy); ctx.lineTo(x + 5, jy + 4.5);
    } else {
      ctx.rect(x - 1, jy - 4.5, 2, 9);
    }
    ctx.fill();
  }
}
