// Градиент: субтитр анық оқылуы үшін видеоның үстіне түсетін қараңғы (не түсті) қабат.
import { t } from '../i18n.js';
import { bandAt, cur, put } from './bands.js';
import { $, S } from './core.js';
import { refreshUi } from './tools.js';

// ---------- Градиент ----------
// kind: 'down' төменнен, 'up' жоғарыдан, 'both' екі жақтан, 'full' тұтас, 'edge' шеттерінен.
// c: түсі (екеу болса, біріншісі шетте, екіншісі ішке қарай). reach: кадрдың қанша бөлігін жабады.

export const SHADES = [
  { key: 'down', kind: 'down', c: ['#000000'], reach: 0.5 },
  { key: 'tall', kind: 'down', c: ['#000000'], reach: 0.82 },
  { key: 'up', kind: 'up', c: ['#000000'], reach: 0.45 },
  { key: 'both', kind: 'both', c: ['#000000'], reach: 0.4 },
  { key: 'full', kind: 'full', c: ['#000000'], reach: 1 },
  { key: 'edge', kind: 'edge', c: ['#000000'], reach: 1 },
  { key: 'warm', kind: 'down', c: ['#2A1206'], reach: 0.6 },
  { key: 'navy', kind: 'down', c: ['#06122E'], reach: 0.6 },
  { key: 'wine', kind: 'down', c: ['#3A0610'], reach: 0.6 },
  { key: 'forest', kind: 'down', c: ['#062416'], reach: 0.6 },
  { key: 'violet', kind: 'down', c: ['#1E0A3C'], reach: 0.6 },
  { key: 'coral', kind: 'down', c: ['#F0553A'], reach: 0.55 },
  { key: 'sunset', kind: 'down', c: ['#C2185B', '#FF7A3D'], reach: 0.6 },
  { key: 'ocean', kind: 'down', c: ['#0B3D91', '#00B4A0'], reach: 0.6 },
  { key: 'light', kind: 'down', c: ['#FFFFFF'], reach: 0.5 },
];
export const SHADE_OFF = { key: null, power: 0.7 };

const rgba = (hex, a) => {
  const n = Number.parseInt(hex.slice(1), 16);
  return `rgba(${n >> 16}, ${(n >> 8) & 255}, ${n & 255}, ${a.toFixed(3)})`;
};
// Шеттен ішке қарай жұмсақ өшетін баспалдақтар: [орны, күшінің үлесі].
const STOPS = [[0, 1], [0.3, 0.72], [0.62, 0.3], [1, 0]];

function band(g, W, H, sh, p, top) {
  const h = H * sh.reach;
  const gr = top ? g.createLinearGradient(0, 0, 0, h) : g.createLinearGradient(0, H, 0, H - h);
  const [a, b = a] = sh.c;
  STOPS.forEach(([at, k], i) => gr.addColorStop(at, rgba(i ? b : a, p * k)));
  g.fillStyle = gr;
  g.fillRect(0, top ? 0 : H - h, W, h);
}

// tl сәтінде тұрған градиент: таймлайндағы жолақ, жоқ болса бүкіл видеоға қойылғаны.
export const shadeAt = (tl) => bandAt('shade', tl) || S.shade;

// Кадрға градиентті салады. Алдын ала көруде де, сақтауда да осы функция, сондықтан екеуі бірдей шығады.
export function drawShade(g, W, H, shade = S.shade) {
  const sh = SHADES.find((x) => x.key === shade.key);
  const p = shade.power;
  if (!sh || !(p > 0)) return;
  if (sh.kind === 'full') {
    g.fillStyle = rgba(sh.c[0], p * 0.75);
    g.fillRect(0, 0, W, H);
  } else if (sh.kind === 'edge') {
    const r = Math.hypot(W, H) / 2;
    const gr = g.createRadialGradient(W / 2, H / 2, r * 0.3, W / 2, H / 2, r);
    STOPS.forEach(([at, k]) => gr.addColorStop(1 - at, rgba(sh.c[0], p * k)));
    g.fillStyle = gr;
    g.fillRect(0, 0, W, H);
  } else {
    if (sh.kind !== 'up') band(g, W, H, sh, p, false);
    if (sh.kind !== 'down') band(g, W, H, sh, p, true);
  }
}

// ---------- Градиент парағы ----------

// Таңдау парағындағы кішкентай үлгі: шартты кадрдың үстіне сол градиент салынады.
function sample(sh) {
  const c = document.createElement('canvas');
  c.width = 72;
  c.height = 104;
  const g = c.getContext('2d');
  const bg = g.createLinearGradient(0, 0, 72, 104);
  bg.addColorStop(0, '#9aa3ad');
  bg.addColorStop(1, '#6d7480');
  g.fillStyle = bg;
  g.fillRect(0, 0, 72, 104);
  if (sh) drawShade(g, 72, 104, { key: sh.key, power: 0.9 });
  else {
    g.strokeStyle = 'rgba(255, 255, 255, .85)';
    g.lineWidth = 3;
    g.beginPath();
    g.arc(36, 52, 15, 0, Math.PI * 2);
    g.moveTo(25.5, 62.5);
    g.lineTo(46.5, 41.5);
    g.stroke();
  }
  return c;
}

export function fillShade() {
  const sh = cur('shade');
  for (const b of $('sd-list').children) b.setAttribute('aria-pressed', String((b.dataset.key || null) === sh.key));
  $('sd-power').value = Math.round(sh.power * 100);
  $('sd-power').disabled = !sh.key;
  $('sd-range').classList.toggle('is-off', !sh.key);
}

export function buildShadeUi() {
  [null, ...SHADES].forEach((sh, i) => {
    const b = document.createElement('button');
    b.type = 'button';
    if (sh) b.dataset.key = sh.key;
    b.setAttribute('aria-label', sh ? `${t('shade')} ${i}` : t('sd.none'));
    b.appendChild(sample(sh));
    b.addEventListener('click', () => {
      put('shade', { key: sh ? sh.key : null });
      refreshUi();
    });
    $('sd-list').appendChild(b);
  });
  $('sd-power').addEventListener('input', (e) => { put('shade', { power: Number(e.target.value) / 100 }); });
}
