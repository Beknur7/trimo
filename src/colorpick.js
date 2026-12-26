// Кез келген түсті таңдау: түс нүктелерінің басындағы түрлі түсті нүкте панельді #cp ашады.
// Панельде: түс алаңы (қанықтық пен ашықтық), реңк жолағы, түс коды (#RRGGBB) және пипетка (кадрдың керек жерін басып түсін алу).
// mountPick(нүктелер қатары, get, set, changed): бір панель бірнеше жерге қызмет етеді (мәтін түсі, обводка, сияние).
import { COLORS } from '../text.js';
import { $, S, T } from './core.js';
import { placeOf } from './frame.js';
import { makeLookPass } from './look.js';
import { drawPics } from './pics.js';
import { v } from './play.js';
import { setTall } from './sheetdrag.js';

const panel = $('cp'), sv = $('cp-sv'), hue = $('cp-hue'), hex = $('cp-hex'), pip = $('pip'), loupe = $('pip-l');
const mounts = [];
let cur = null;                 // панелі ашық тұрған жер
let hsv = { h: 0, s: 0, v: 1 }; // панельдегі түс
let shot = null;                // пипетка: кадрдың суреті (2D контекст)

const clamp01 = (x) => Math.max(0, Math.min(1, x));
const isHex = (c) => /^#[0-9A-F]{6}$/.test(c || '');

function toHex({ h, s, v: val }) {
  const f = (n) => {
    const k = (n + h / 60) % 6;
    return Math.round((val - val * s * Math.max(0, Math.min(k, 4 - k, 1))) * 255).toString(16).padStart(2, '0');
  };
  return ('#' + f(5) + f(3) + f(1)).toUpperCase();
}

function toHsv(c) {
  const n = parseInt(c.slice(1), 16), r = (n >> 16) / 255, g = ((n >> 8) & 255) / 255, b = (n & 255) / 255;
  const max = Math.max(r, g, b), d = max - Math.min(r, g, b);
  let h = 0;
  if (d) h = max === r ? ((g - b) / d + 6) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return { h: h * 60, s: max ? d / max : 0, v: max };
}

function paint() {
  const g = sv.getContext('2d'), W = sv.width, H = sv.height;
  g.fillStyle = toHex({ h: hsv.h, s: 1, v: 1 });
  g.fillRect(0, 0, W, H);
  const white = g.createLinearGradient(0, 0, W, 0);
  white.addColorStop(0, '#fff');
  white.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = white;
  g.fillRect(0, 0, W, H);
  const black = g.createLinearGradient(0, 0, 0, H);
  black.addColorStop(0, 'rgba(0,0,0,0)');
  black.addColorStop(1, '#000');
  g.fillStyle = black;
  g.fillRect(0, 0, W, H);
  const ring = (ctx, x, y) => {
    ctx.lineWidth = 3;
    ctx.strokeStyle = 'rgba(0,0,0,.55)';
    ctx.beginPath(); ctx.arc(x, y, 9, 0, 7); ctx.stroke();
    ctx.lineWidth = 2;
    ctx.strokeStyle = '#fff';
    ctx.beginPath(); ctx.arc(x, y, 8, 0, 7); ctx.stroke();
  };
  ring(g, hsv.s * W, (1 - hsv.v) * H);
  const q = hue.getContext('2d'), w = hue.width, h = hue.height;
  const band = q.createLinearGradient(0, 0, w, 0);
  for (let i = 0; i <= 6; i++) band.addColorStop(i / 6, toHex({ h: (i * 60) % 360, s: 1, v: 1 }));
  q.fillStyle = band;
  q.fillRect(0, 0, w, h);
  ring(q, Math.max(9, Math.min(w - 9, (hsv.h / 360) * w)), h / 2);
  const c = toHex(hsv);
  if (document.activeElement !== hex) hex.value = c.slice(1);
  $('cp-now').style.setProperty('--c', c);
}

function apply(c, keep) {
  if (!cur) return;
  if (!keep) hsv = toHsv(c);
  cur.set(c);
  cur.changed();
}

// Алаң мен жолақты саусақпен тарту.
function track(el, move) {
  const at = (e) => {
    const r = el.getBoundingClientRect();
    move(clamp01((e.clientX - r.left) / r.width), clamp01((e.clientY - r.top) / r.height));
    apply(toHex(hsv), true);
  };
  el.addEventListener('pointerdown', (e) => { try { el.setPointerCapture(e.pointerId); } catch { /* міндетті емес */ } e.preventDefault(); at(e); });
  el.addEventListener('pointermove', (e) => { if (e.buttons || e.pointerType === 'touch') at(e); });
}

// ---------- Пипетка ----------

function stopPip() {
  shot = null;
  pip.hidden = true;
  loupe.style.display = '';
  $('cp-pip').setAttribute('aria-pressed', 'false');
}

function startPip() {
  if (!S.width || !cur) return;
  v.pause();
  setTall(false); // биік парақ видеоны жауып тұрады
  const k = Math.min(1, 540 / Math.max(S.width, S.height));
  const W = Math.round(S.width * k), H = Math.round(S.height * k);
  const cv = Object.assign(document.createElement('canvas'), { width: W, height: H });
  const g = cv.getContext('2d', { willReadFrequently: true });
  g.fillStyle = '#000';
  g.fillRect(0, 0, W, H);
  const src = S.srcs.find((s) => s.id === v._sid);
  try {
    if (src && v.readyState >= 2) {
      const [x, y, w, h] = placeOf(src, v.currentTime);
      g.drawImage(v, x * W, y * H, w * W, h * H);
      const pass = makeLookPass(W, H);
      if (pass) pass(g, cv, T.scrub);
    }
    drawPics(g, W, H, T.scrub);
  } catch { /* кадр алынбаса қара қалады */ }
  shot = g;
  pip.hidden = false;
  $('cp-pip').setAttribute('aria-pressed', 'true');
}

function sample(e) {
  const r = pip.getBoundingClientRect();
  const k = Math.min(r.width / S.width, r.height / S.height);
  const fx = clamp01((e.clientX - r.left - (r.width - S.width * k) / 2) / (S.width * k));
  const fy = clamp01((e.clientY - r.top - (r.height - S.height * k) / 2) / (S.height * k));
  const cv = shot.canvas;
  const d = shot.getImageData(Math.min(cv.width - 1, Math.floor(fx * cv.width)), Math.min(cv.height - 1, Math.floor(fy * cv.height)), 1, 1).data;
  const c = ('#' + [d[0], d[1], d[2]].map((n) => n.toString(16).padStart(2, '0')).join('')).toUpperCase();
  loupe.style.display = 'block';
  loupe.style.left = e.clientX - r.left + 'px';
  loupe.style.top = e.clientY - r.top + 'px';
  loupe.style.setProperty('--c', c);
  apply(c);
}

// ---------- Байлау ----------

// Нүктелер қатарына «өз түсің» нүктесін қосады. get: қазіргі түс, set: түсті қою, changed: парақты жаңарту.
export function mountPick(dots, get, set, changed) {
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'dot-any';
  btn.dataset.i18nAria = 'cp.any';
  const m = { dots, btn, get, set, changed };
  btn.addEventListener('click', () => {
    if (cur === m) { cur = null; panel.hidden = true; stopPip(); }
    else { cur = m; dots.after(panel); panel.hidden = false; hsv = toHsv(isHex(get()) ? get() : '#FFFFFF'); setTall(true); } // панель аласа параққа сыймайды
    changed();
  });
  dots.prepend(btn);
  mounts.push(m);
}

// Парақ жаңарған сайын: нүктенің күйі мен панельдегі түс қазіргі түске келтіріледі.
export function fillPick() {
  for (const m of mounts) {
    const c = m.get();
    const own = isHex(c) && !COLORS.includes(c);
    m.btn.setAttribute('aria-pressed', String(own));
    m.btn.setAttribute('aria-expanded', String(cur === m));
    m.btn.style.setProperty('--c', own ? c : 'transparent');
  }
  if (!cur) return;
  if (cur.dots.hidden) { cur = null; panel.hidden = true; stopPip(); return; }
  const c = cur.get();
  if (isHex(c) && c !== toHex(hsv)) hsv = toHsv(c);
  paint();
}

export function buildColorPick() {
  track(sv, (x, y) => { hsv.s = x; hsv.v = 1 - y; });
  track(hue, (x) => { hsv.h = Math.min(359.9, x * 360); });
  hex.addEventListener('input', () => {
    const s = hex.value.replace(/[^0-9a-f]/gi, '').slice(0, 6).toUpperCase();
    if (s !== hex.value) hex.value = s;
    if (s.length === 6) apply('#' + s);
  });
  hex.addEventListener('focus', () => hex.select()); // басқанда бұрынғы код таңдалады, жаңасы үстінен жазылады
  hex.addEventListener('keydown', (e) => { if (e.key === 'Enter') hex.blur(); });
  hex.addEventListener('blur', () => { hex.value = toHex(hsv).slice(1); });
  $('cp-pip').addEventListener('click', () => (shot ? stopPip() : startPip()));
  pip.addEventListener('pointerdown', (e) => { try { pip.setPointerCapture(e.pointerId); } catch { /* міндетті емес */ } e.preventDefault(); sample(e); });
  pip.addEventListener('pointermove', (e) => { if (shot && (e.buttons || e.pointerType === 'touch')) sample(e); });
  pip.addEventListener('pointerup', stopPip);
  pip.addEventListener('pointercancel', stopPip);
  // Пипетка қосулы тұрғанда басқа жерді басса (не парақ жабылса), ол өшеді.
  document.addEventListener('pointerdown', (e) => { if (shot && !pip.contains(e.target) && !$('cp-pip').contains(e.target)) stopPip(); }, true);
  new MutationObserver(() => { if ($('sh-style').hidden) { stopPip(); cur = null; panel.hidden = true; } }).observe($('sh-style'), { attributes: true, attributeFilter: ['hidden'] });
}
