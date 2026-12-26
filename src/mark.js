// Trimo белгісі (водяной знак): жоғарғы сол бұрыштағы кішкентай логотип пен видеоның соңындағы 1,5 секундтық кадр.
// Әдепкіде қосулы. Қосқышы үш жерде: төмендегі «Белгі» батырмасының парағы #sh-mark (видеодағы белгінің өзін басса да ашылады) және сақтау беті.
// Таңдау телефонда сақталады (монтаж емес, тарихқа да, жобаға да кірмейді).
// Салу алдын ала көру мен сақтауға ортақ. Автомат сынақта әдепкіде өшірулі: ескі сынақтар кадрдың бұрышындағы түсті оқиды.
import { t } from '../i18n.js';
import { $, S } from './core.js';
import { refreshUi } from './tools.js';

const KEY = 'trimo-mark';
export const END = 1.5; // соңғы кадрдың ұзақтығы, сек
const INK = '#F0553A', TILE = '#FFF1E6';

function read() {
  let v = null;
  try { v = localStorage.getItem(KEY); } catch { /* жеке режим */ }
  return v === null ? !navigator.webdriver : v === '1';
}
let on = read();

export const markOn = () => on;
export const markTail = () => (on ? END : 0);

// Логотип: 96 бірліктік шаршы (index.html-дегі белгімен бірдей), сол жоғарғы бұрышы (x, y), қабырғасы s.
function logo(g, x, y, s) {
  g.save();
  g.translate(x, y);
  g.scale(s / 96, s / 96);
  g.fillStyle = TILE;
  g.beginPath();
  if (g.roundRect) g.roundRect(0, 0, 96, 96, 22); else g.rect(0, 0, 96, 96);
  g.fill();
  g.shadowColor = 'transparent';
  g.strokeStyle = INK;
  g.lineWidth = 13;
  g.beginPath();
  g.moveTo(44, 18); g.lineTo(44, 60); g.quadraticCurveTo(44, 76, 60, 76); g.lineTo(68, 76);
  g.moveTo(24, 38); g.lineTo(72, 38);
  g.stroke();
  g.fillStyle = TILE;
  g.beginPath();
  g.moveTo(58, 28); g.lineTo(76, 28); g.lineTo(76, 50);
  g.fill();
  g.restore();
}

const font = (px, wt = 600) => `${wt} ${Math.round(px)}px Onest, system-ui, sans-serif`;

// Бұрыштағы белгі. Тік видеода Reels-тің қауіпсіз аймағының ішінде тұрады (safe.js өлшемдері): үстін Instagram жаппайды.
export function drawMark(g, w, h) {
  if (!on) return;
  const tall = w / h < 0.6, u = Math.min(w, h);
  const s = u * 0.058, x = tall ? w * 0.072 : u * 0.05, y = tall ? h * 0.118 : u * 0.05;
  g.save();
  g.globalAlpha = 0.9;
  g.shadowColor = 'rgba(0,0,0,0.45)';
  g.shadowBlur = u * 0.014;
  logo(g, x, y, s);
  g.font = font(s * 0.8);
  g.textAlign = 'left';
  g.textBaseline = 'middle';
  g.fillStyle = '#fff';
  g.fillText('trimo', x + s * 1.28, y + s * 0.52);
  g.restore();
}

// Соңғы кадр: қара фонда логотип пен «trimo». p: кадрдың басынан өткен үлесі, 0..1 (басында жайлап шығады).
export function endCard(g, w, h, p) {
  const u = Math.min(w, h), a = Math.min(1, (p * END) / 0.35), k = 0.94 + 0.06 * a * (2 - a);
  g.save();
  g.globalAlpha = 1;
  g.fillStyle = '#0B0B0C';
  g.fillRect(0, 0, w, h);
  g.globalAlpha = a;
  g.translate(w / 2, h * 0.47);
  g.scale(k, k);
  const s = u * 0.17, gap = s * 0.3;
  g.font = font(s * 0.82, 700);
  g.textBaseline = 'middle';
  g.textAlign = 'left';
  const tw = g.measureText('trimo').width, x0 = -(s + gap + tw) / 2;
  logo(g, x0, -s / 2, s);
  g.fillStyle = '#fff';
  g.fillText('trimo', x0 + s + gap, s * 0.03);
  g.font = font(u * 0.05, 500);
  g.textAlign = 'center';
  g.fillStyle = 'rgba(255,255,255,0.6)';
  g.fillText(t('mark.made'), 0, s * 1.1);
  g.restore();
}

// Сақтау: соңғы кадрды видеоның соңына қосады. add(уақыт, ұзақтық) бір кадрды жазады; at: видеоның біткен сәті.
export async function paintEnd(g, w, h, add, at, fps) {
  if (!on) return;
  const n = Math.round(END * fps);
  for (let i = 0; i < n; i++) { endCard(g, w, h, i / n); await add(at + i / fps, 1 / fps); }
}

// Нүкте бұрыштағы белгіге тиді ме (кадр өлшемімен): overlay.js видеоны басқанда сұрайды.
export function markHit(x, y, w, h) {
  if (!on) return false;
  const tall = w / h < 0.6, u = Math.min(w, h);
  const s = u * 0.058, x0 = tall ? w * 0.072 : u * 0.05, y0 = tall ? h * 0.118 : u * 0.05, pad = s * 0.5;
  return x >= x0 - pad && x <= x0 + s * 3.7 + pad && y >= y0 - pad && y <= y0 + s + pad;
}

export function openMark() {
  S.sheet = 'mark';
  S.tab = null;
  S.piece = null;
  refreshUi();
}

export function fillMark() {
  $('mk-on').checked = on;
  $('ex-mark').checked = on;
}

export function buildMarkUi(redraw) {
  for (const box of [$('ex-mark'), $('mk-on')]) {
    box.checked = on;
    box.addEventListener('change', () => {
      on = box.checked;
      try { localStorage.setItem(KEY, on ? '1' : '0'); } catch { /* сақталмаса да осы сеанста істейді */ }
      fillMark();
      redraw();
    });
  }
  $('tab-mark').addEventListener('click', openMark);
  $('mk-ok').addEventListener('click', () => { S.sheet = null; refreshUi(); });
}
