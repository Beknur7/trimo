// Фильтр, пресет және баптау: видеоның түсі. Таймлайндағы 'look' жолағынан алынады (bands.js), салуы grade.js арқылы.
import { bandAt, hasBand } from './bands.js';
import { $, S, T } from './core.js';
import { cutReady, loadCutout, personMask } from './cutout.js';
import { fxOn, fxParams } from './fx.js';
import { placeOf } from './frame.js';
import { makeGrader } from './grade.js';
import { v } from './play.js';

// ---------- Түрлер ----------
// tab: 'preset' кино стильдері, 'filter' қарапайым түс фильтрлері.
// p: шейдер параметрлері. lo, hi: көлеңке мен жарық жерге қосылатын реңк (кинодағы teal-orange секілді).

export const LOOKS = [
  { key: 'cinema', tab: 'preset', p: { contrast: 0.16, sat: -0.06, vig: 0.3, lo: [-0.05, 0.02, 0.07], hi: [0.07, 0.02, -0.06] } },
  { key: 'golden', tab: 'preset', p: { warm: 0.55, sat: 0.12, contrast: 0.06, bright: 0.02, hi: [0.06, 0.03, -0.04] } },
  { key: 'mocha', tab: 'preset', p: { sat: -0.28, warm: 0.4, contrast: 0.1, fade: 0.25, lo: [0.05, 0.02, -0.02] } },
  { key: 'film', tab: 'preset', p: { fade: 0.5, contrast: -0.06, sat: -0.16, warm: 0.2, tint: 0.2, vig: 0.15 } },
  { key: 'night', tab: 'preset', p: { bright: -0.07, warm: -0.6, sat: -0.15, contrast: 0.16, vig: 0.4, lo: [-0.02, 0.0, 0.06] } },
  { key: 'forest', tab: 'preset', p: { tint: 0.6, sat: -0.14, contrast: 0.12, fade: 0.15, lo: [-0.03, 0.04, 0.0], hi: [0.04, 0.03, -0.03] } },
  { key: 'matte', tab: 'preset', p: { bright: -0.04, fade: 0.55, contrast: 0.1, sat: -0.22 } },
  { key: 'pastel', tab: 'preset', p: { bright: 0.07, contrast: -0.12, sat: -0.12, fade: 0.35, hi: [0.03, 0.0, 0.03] } },
  { key: 'warm', tab: 'filter', p: { warm: 0.6, sat: 0.05 } },
  { key: 'cool', tab: 'filter', p: { warm: -0.6, sat: 0.02 } },
  { key: 'vivid', tab: 'filter', p: { sat: 0.4, contrast: 0.14 } },
  { key: 'bright', tab: 'filter', p: { bright: 0.1, contrast: 0.05, sat: 0.06 } },
  { key: 'bw', tab: 'filter', p: { sat: -1, contrast: 0.22, vig: 0.2 } },
  { key: 'sepia', tab: 'filter', p: { sat: -1, contrast: 0.06, fade: 0.2, lo: [0.07, 0.03, -0.03], hi: [0.1, 0.06, -0.06] } },
  { key: 'rose', tab: 'filter', p: { bright: 0.03, tint: -0.7, warm: 0.15, fade: 0.2, sat: 0.04 } },
];
// Қолданушының өз пресеті (src/mylooks.js): tab 'mine', аты өзінде (name), p ішінде сырттан қосылған түс кестесі (lut, lutmix) болуы мүмкін.
export function addUserLook(look) { if (!LOOKS.some((x) => x.key === look.key)) LOOKS.push({ ...look, tab: 'mine' }); }
export function removeUserLook(key) {
  const i = LOOKS.findIndex((x) => x.key === key && x.tab === 'mine');
  if (i >= 0) LOOKS.splice(i, 1);
}
// Қолмен баптау: ползунок -100..100 (fade мен vig 0..100), шейдерге жеткенде k-ға көбейтіледі.
export const ADJ = [
  { key: 'bright', k: 0.22, min: -100 }, { key: 'contrast', k: 0.45, min: -100 }, { key: 'sat', k: 0.8, min: -100 },
  { key: 'warm', k: 1.1, min: -100 }, { key: 'fade', k: 0.9, min: 0 }, { key: 'vig', k: 0.8, min: 0 },
  // Ретушь (өз қойындысында): soft теріні тегістейді, glow теріні жарықтандырады.
  { key: 'soft', k: 1, min: 0, tab: 'ret' }, { key: 'glow', k: 1, min: 0, tab: 'ret' },
];
export const lookOff = () => ({ key: null, amount: 1, adj: { bright: 0, contrast: 0, sat: 0, warm: 0, fade: 0, vig: 0, soft: 0, glow: 0 } });

// Шейдерге баратын соңғы параметрлер: таңдалған түр күшіне көбейтіледі, үстіне қолмен баптау қосылады.
// Ештеңе өзгермейтін болса null (ондайда өңдеу мүлдем жүрмейді).
export function lookParams(look = S.look) {
  const base = LOOKS.find((x) => x.key === look.key);
  const a = base ? look.amount : 0;
  const p = { lo: [0, 0, 0], hi: [0, 0, 0] };
  let any = false;
  for (const { key, k } of ADJ) {
    p[key] = ((base && base.p[key]) || 0) * a + (look.adj[key] || 0) / 100 * k;
    if (Math.abs(p[key]) > 0.001) any = true;
  }
  p.tint = ((base && base.p.tint) || 0) * a;
  if (base) {
    for (const n of ['lo', 'hi']) if (base.p[n]) p[n] = base.p[n].map((x) => x * a);
    if (base.p.lut) { p.lut = base.p.lut; p.lutmix = (base.p.lutmix ?? 1) * a; }
    if (a > 0.001) any = true;
  }
  return any ? p : null;
}

// Кадрға қолданылатынның бәрі: түс (фильтр, баптау) мен fx.js-тегі эффект, өту, маска. tl: таймлайн сәті.
export function frameParams(tl, shown) {
  const p = lookParams(bandAt('look', tl) || S.look);
  const f = fxParams(tl, shown);
  if (!p && !f) return null;
  const out = { ...p, ...f, aspect: S.width / S.height };
  out.vig = ((p && p.vig) || 0) + ((f && f.vig) || 0); // виньетка екеуінде де бар: қосылады
  return out;
}

// ---------- Алдын ала көру ----------
// Видеоның үстінде тұрған #gl canvas-қа боялған кадр салынады. Түр таңдалмаса, canvas жасырулы, ештеңе есептелмейді.

let prev = null;
let prevKey = '';
let boxKey = '';

// Экранда дәл қай кадр тұрғанын браузер айтады (requestVideoFrameCallback); айтпаса currentTime алынады.
// Стабилизацияға керек: түзету көрініп тұрған кадрдікі болмаса, діріл кетпейді.
function shownFrame(el) {
  if (el.requestVideoFrameCallback && !el._watch) {
    el._watch = true;
    const on = (now, meta) => { el._shown = meta.mediaTime; el.requestVideoFrameCallback(on); };
    el.requestVideoFrameCallback(on);
  }
  const near = el._shown !== undefined && Math.abs(el._shown - el.currentTime) < 0.25;
  return { sid: el._sid, time: near ? el._shown : el.currentTime };
}

export function drawLook(ox, oy, w, h) {
  const cv = $('gl');
  const shown = shownFrame(v);
  const p = frameParams(T.scrub, shown);
  if (!p) {
    if (!cv.hidden) cv.hidden = true;
    prevKey = '';
    return;
  }
  if (!prev || prev.lost()) prev = makeGrader(cv);
  if (!prev || v.readyState < 2 || !v.videoWidth) return;
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const cw = Math.round(w * dpr), ch = Math.round(h * dpr);
  const bk = [ox, oy, w, h].join();
  if (bk !== boxKey) {
    boxKey = bk;
    Object.assign(cv.style, { left: ox + 'px', top: oy + 'px', width: w + 'px', height: h + 'px' });
  }
  // Тоқтап тұрған кадрды қайта-қайта боямаймыз.
  // Фон ауысатын болса, модель керек: жүктелмеген болса (мысалы, артқа қайтарғаннан кейін) осы жерден жүктеледі.
  if (p.bgmode && !cutReady()) loadCutout().catch(() => {});
  // Видеоның кадр ішіндегі орны (frame.js): сыймаса ортасында, шеті қара; тік пішінде кадрды толтырып, адамның соңынан жүреді.
  const src = S.srcs.find((s) => s.id === v._sid);
  const rect = src ? placeOf(src, shown.time) : [0, 0, 1, 1];
  const key = [v._sid, v.currentTime, shown.time, v.seeking, cw, ch, cutReady(), JSON.stringify(p), rect].join('|');
  if (key === prevKey && v.paused) return;
  prevKey = key;
  if (cv.width !== cw || cv.height !== ch) { cv.width = cw; cv.height = ch; }
  prev.draw(v, p, rect, p.bgmode ? personMask(v, v._sid + '|' + v.currentTime) : null);
  if (cv.hidden) cv.hidden = false;
}

// ---------- Сақтау ----------
// Сақтауда әр кадр алдымен кәдімгідей салынады, сосын осы функция оны өңдеп, орнына қайта салады (tl: кадрдың таймлайн сәті).
export function makeLookPass(w, h) {
  if (!lookParams() && !fxOn() && !hasBand('look')) return null;
  const g = makeGrader(Object.assign(document.createElement('canvas'), { width: w, height: h }));
  return g && ((ctx, frame, tl) => {
    const p = frameParams(tl);
    if (!p) return;
    g.draw(frame, p, undefined, p.bgmode ? personMask(frame) : null);
    ctx.drawImage(g.canvas, 0, 0);
  });
}
