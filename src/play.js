// Уақыт пен ойнату: сызықты қою (seek), кесіндіден кідірмей өту, кадр циклі (tick), «Қайтару» батырмасы.
import { t } from '../i18n.js';
import { keptSegments } from '../detect.js';
import { $, activeCuts, cutAt, fmt, outTime, PPS, S, T, tl } from './core.js';
import { locate, segEnd } from './clips.js';
import { draw } from './timeline.js';
import { placeSel, selDrag } from './selbar.js';
import { placeOf } from './frame.js';
import { soundTick, wakeSound } from './soundplay.js';
import { clamp, fillWrite } from './tools.js';
import { curLine } from './subtitles.js';
import { drawOverlay } from './overlay.js';

// ---------- Уақыт: сызық ортада тұрады, таймлайн астынан жылжиды ----------

export let v = $('v');    // көрініп, ойнап тұрған ойнатқыш
export let vb = $('v2'); // күтіп тұрған екіншісі: келесі секіретін жерде дайын тұрады

// Ойнатқышты таймлайндағы t сәтіне қояды. Ол сәт басқа видеода болса, алдымен сол видеоны жүктейді.
// Видео ауысса true қайтарады (ондайда ойнату тоқтайды, қайта қосу керек).
function put(el, t, m = locate(t)) {
  const fresh = el._sid !== m.src.id;
  if (fresh) { el._sid = m.src.id; el.src = m.src.url; el.load(); }
  el._seg = m.seg;
  el._want = m.local;
  try { el.currentTime = m.local; } catch { /* видео әлі дайын емес: loadedmetadata кезінде қойылады */ }
  return fresh;
}
// Ойнатқыш қазір таймлайнның қай сәтін көрсетіп тұр.
const timeOf = (el) => (el._seg ? el._seg.t0 + (el.currentTime - el._seg.in) : 0);

for (const el of [v, vb]) {
  el.addEventListener('loadedmetadata', () => {
    if (el._want != null && Math.abs(el.currentTime - el._want) > 0.02) el.currentTime = el._want;
  });
  // Клиптің файлы таймлайн бітпей тұрып бітсе, келесі клипке өтеміз.
  el.addEventListener('ended', () => {
    if (el !== v || !v._seg) return;
    const to = hop(segEnd(v._seg) + 0.001);
    if (to >= S.duration - 0.05) return;
    if (!swapTo(to)) { put(v, to); T.scrub = to; v.play().catch(() => {}); }
  });
}

// Екі ойнатқыш та жобаның кадрына дәл қойылады: өлшемі басқа видео сақталғандағыдай, сол кадрдың ішінде көрінеді.
export function fitPlayers(x, y, w, h) {
  for (const el of [v, vb]) Object.assign(el.style, { left: x + 'px', top: y + 'px', width: w + 'px', height: h + 'px' });
}

// Тік пішінде (frame.js) видео кадрды толтырып, адамның тұсына жылжиды. Әр кадр сайын шақырылады.
export function aimPlayers() {
  for (const el of [v, vb]) {
    const src = S.srcs.find((s) => s.id === el._sid);
    if (!src) continue;
    const [x, , w, h] = placeOf(src, el.currentTime);
    const fit = w > 1.001 || h > 1.001 ? 'cover ' + (w > 1.001 ? ((x / (1 - w)) * 100).toFixed(2) : 50) + '% 50%' : 'contain';
    if (el._fit === fit) continue;
    el._fit = fit;
    el.style.objectFit = fit.split(' ')[0];
    el.style.objectPosition = fit.slice(fit.indexOf(' ') + 1 || fit.length);
  }
}

export function resetPlayers() {
  for (const el of [v, vb]) { el._sid = null; el._seg = null; put(el, 0); }
  T.standbyAt = -2;
}

export function pushSeek() {
  if (v.seeking || !S.segs.length) return;
  const m = locate(T.scrub);
  if (v._seg !== m.seg || v._sid !== m.src.id || Math.abs((v.currentTime || 0) - m.local) > 0.02) put(v, T.scrub, m);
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
// Сондықтан екінші ойнатқыш келесі секіретін жерде (кесіндінің соңы не келесі клиптің басы)
// алдын ала дайын тұрады, жеткенде соған ауысамыз.

// Кесіндіден кейін қай сәтке түсеміз. Кесінділер жалғасып тұрса, бәрінен бірден өтеміз.
export function landing(c) {
  let to = c.end + 0.001;
  for (let k = cutAt(to); k && k.end + 0.001 > to; k = cutAt(to)) to = k.end + 0.001;
  return to;
}
// x сәті кесілген жерге түссе, оның соңын береді.
const hop = (x) => { const k = cutAt(x); return k ? landing(k) : x; };

// t сәтінен кейін ойнатқыш қай жерге секіруі керек: келесі кесіндінің соңы не келесі клиптің басы. Жоқ болса -1.
function jumpAfter(t) {
  const c = activeCuts().find((k) => k.end > t + 0.02);
  const g = S.segs.find((x) => x.t0 > t + 0.02);
  if (g && (!c || g.t0 < c.start)) return hop(g.t0 + 0.001);
  return c ? landing(c) : -1;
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
    at = jumpAfter(T.scrub);
    if (at >= S.duration - 0.05) at = -1;
  }
  if (at === T.standbyAt) return;
  T.standbyAt = at;
  if (at >= 0) put(vb, at);
}

function swapTo(to) {
  const a = v, b = vb;
  if (!T.swapOk || Math.abs(T.standbyAt - to) > 0.01 || b.seeking || b.readyState < 2 || Math.abs(timeOf(b) - to) > 0.06) return false;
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
    put(a, to);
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
    const m = locate(T.scrub);
    if (v._seg !== m.seg || Math.abs((v.currentTime || 0) - m.local) > 0.02) put(v, T.scrub, m);
    prime();
    wakeSound();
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
  soundTick();
  for (const p of [v, vb]) if (p.playbackRate !== S.speed) p.playbackRate = S.speed;
  if ($('editor').classList.contains('is-on')) {
    if (!v.paused && !v.seeking && v._seg) {
      const t = timeOf(v);
      const c = cutAt(t);
      // Кесілген жерге не клиптің соңына жеттік пе. Соңына бір кадр қалғанда өтеміз, артық кадр көрінбесін.
      const to = c ? landing(c) : t >= segEnd(v._seg) - 0.03 ? hop(segEnd(v._seg) + 0.001) : -1;
      if (to < 0) {
        T.scrub = t;
      } else if (to >= S.duration - 0.05) {
        v.pause();
        T.scrub = c ? c.start : Math.min(t, S.duration);
        if (c) put(v, c.start);
      } else if (!swapTo(to)) {
        const fresh = put(v, to);
        T.scrub = to;
        if (fresh) v.play().catch(() => {});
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
