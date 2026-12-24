// Таймлайнды салу: сызғыш, видео жолағы (кадрлары thumbs.js-тен), дыбыс толқыны, мәтін, субтитр және дыбыс жолақтары.
import { t } from '../i18n.js';
import { DB_MIN, HOP } from '../detect.js';
import { canvas, ctx, fmt, lanes, PPS, S, tl, TL, tlh, tlIn, Y_CLIP, Y_LANE, Y_WAVE } from './core.js';
import { segEnd, srcOf } from './clips.js';
import { placeSel } from './selbar.js';
import { trackName } from './sound.js';

// ---------- Таймлайн ----------

const C = {};
const UI_FONT = 'Onest, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
let hatch = null;
let hatch2 = null;
export let padW = 0;
// Бос жолақтағы «+ Мәтін қосу» жазуының экрандағы орны (жолақта бірдеңе болса null).
export const laneAdd = { text: null, sub: null };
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
  for (const k of ['bg', 'surface', 'raise', 'stage', 'ink', 'ink2', 'ink3', 'line', 'accent', 'accent-soft', 'retake', 'retake-soft', 'bar', 'bar-ink', 'sub', 'sub-ink', 'snd', 'snd-ink', 'sfx', 'sfx-ink', 'pic', 'pic-ink']) C[k] = cs.getPropertyValue('--' + k).trim();
  hatch = stripes(C.accent);
  hatch2 = stripes(C.retake);
}

export function layoutTimeline() {
  padW = tl.clientWidth / 2;
  tlIn.style.width = Math.ceil(S.duration * PPS + tl.clientWidth) + 'px';
  placeSel();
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
    tl.parentElement.style.height = TLH + 'px'; // дыбыс жолағы шыққанда таймлайн биіктейді
    layoutTimeline();
  }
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

  // Мәтін мен субтитр жолақтары.
  ctx.font = '600 12px ' + UI_FONT;
  const bh = TL.lane - 3;
  ['text', 'sub'].forEach((kind, li) => {
    const y = Y_LANE + li * TL.lane + 1;
    const list = kind === 'sub' ? S.subs.lines : S.texts;
    ctx.globalAlpha = list.length ? 0.4 : 0.75;
    ctx.fillStyle = list.length ? C.line : C.raise;
    rr(x0, y, x1 - x0, bh, 5);
    ctx.fill();
    ctx.globalAlpha = 1;
    laneAdd[kind] = null;
    if (!list.length) {
      // Бос жолақта не қосылатыны жазылып тұрады, сол жазуды басса қосады.
      const label = '+  ' + t(kind === 'sub' ? 'tx.auto' : 'tl.text');
      ctx.fillStyle = C.ink3;
      ctx.fillText(label, x0 + 11, y + bh / 2 + 0.5);
      laneAdd[kind] = { x: x0, w: Math.ceil(ctx.measureText(label).width) + 28 };
      return;
    }
    for (const it of list) {
      const a = t2x(it.start), b = t2x(it.end);
      if (b <= 0 || a >= w) continue;
      const on = kind === 'sub' ? it.id === S.subSel && S.tab === 'sub' : it.id === S.sel && S.tab === 'text';
      const bw = Math.max(6, b - a - (kind === 'sub' ? 1.5 : 0));
      ctx.fillStyle = on ? C['accent-soft'] : kind === 'sub' ? C.sub : C.bar;
      rr(a, y, bw, bh, 5);
      ctx.fill();
      ctx.save();
      ctx.beginPath();
      ctx.rect(a + 4, y, Math.max(0, bw - 8), bh);
      ctx.clip();
      ctx.fillStyle = on ? C.ink : kind === 'sub' ? C['sub-ink'] : C['bar-ink'];
      ctx.fillText(it.text.split('\n')[0], Math.max(a, 0) + 7, y + bh / 2 + 0.5);
      ctx.restore();
    }
  });

  // Дыбыс жолағы: музыка тұтас жолақ болып, эффектілер оның үстінен шағын белгі болып салынады.
  // Фото жолағы.
  if (S.pics.length) {
    const y = Y_LANE + lanes().indexOf('pic') * TL.lane + 1;
    ctx.globalAlpha = 0.4;
    ctx.fillStyle = C.line;
    rr(x0, y, x1 - x0, bh, 5);
    ctx.fill();
    ctx.globalAlpha = 1;
    for (const it of S.pics) {
      const a = t2x(it.start), b = t2x(it.end);
      if (b <= 0 || a >= w) continue;
      const on = it.id === S.picSel && S.tab === 'pic';
      const bw = Math.max(8, b - a);
      ctx.fillStyle = on ? C['accent-soft'] : C.pic;
      rr(a, y, bw, bh, 5);
      ctx.fill();
      ctx.save();
      ctx.beginPath();
      ctx.rect(a + 4, y, Math.max(0, bw - 8), bh);
      ctx.clip();
      ctx.fillStyle = on ? C.ink : C['pic-ink'];
      ctx.fillText('▣ ' + (it.name || t('pic')), Math.max(a, 0) + 7, y + bh / 2 + 0.5);
      ctx.restore();
    }
  }
  if (S.sound.tracks.length) {
    const y = Y_LANE + lanes().indexOf('track') * TL.lane + 1;
    ctx.globalAlpha = 0.4;
    ctx.fillStyle = C.line;
    rr(x0, y, x1 - x0, bh, 5);
    ctx.fill();
    ctx.globalAlpha = 1;
    for (const kind of ['music', 'sfx']) {
      for (const it of S.sound.tracks) {
        const a = t2x(it.start), b = t2x(it.end);
        if (it.kind !== kind || b <= 0 || a >= w) continue;
        const on = it.id === S.trackSel && S.tab === 'track';
        const bw = Math.max(8, b - a);
        ctx.fillStyle = on ? C['accent-soft'] : C[kind === 'sfx' ? 'sfx' : 'snd'];
        rr(a, y, bw, bh, 5);
        ctx.fill();
        ctx.save();
        ctx.beginPath();
        ctx.rect(a + 4, y, Math.max(0, bw - 8), bh);
        ctx.clip();
        ctx.fillStyle = on ? C.ink : C[kind === 'sfx' ? 'sfx-ink' : 'snd-ink'];
        ctx.fillText('♪ ' + trackName(it), Math.max(a, 0) + 7, y + bh / 2 + 0.5);
        ctx.restore();
      }
    }
  }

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
}
