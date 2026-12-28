// Видео үстіндегі мәтін: қаріптер және салу.
// Алдын ала көру де, дайын видео да осы бір функциямен салынады, сондықтан екеуі бірдей шығады.

import { animOf } from './textanim.js';
import { cssFont } from './textfonts.js';

export { addUserFont, cssFont, family, FONT_GROUPS, FONTS, inGroup, loadFont, loadGroup, removeUserFont } from './textfonts.js';
import { keyed } from './keys.js';

export const COLORS = ['#FFFFFF', '#111111', '#FFD400', '#F0553A', '#B7F34A', '#4CC3FF', '#FF5FA2'];
export const STYLES = [
  { key: 'shadow', name: 'Көлеңке' },
  { key: 'outline', name: 'Жиек' },
  { key: 'box', name: 'Тақта' },
];
// Дайын түрлер: бір басқанда қаріп, түс, өлшем және жолдың ұзындығы бірге қойылады.
// look — мәтіннің түрі, lines — субтитр жолына неше сөз сыятыны, y — субтитрдің биіктігі.
export const TEMPLATES = [
  { key: 'top', name: 'Топ', look: { font: 'jostkz', color: '#FFFFFF', style: 'shadow', size: 0.063, track: -0.035, edge: true }, lines: { maxChars: 22, maxWords: 4 }, y: 0.724 },
  { key: 'juan', name: 'Жуан', look: { font: 'montserrat', color: '#FFFFFF', style: 'outline', size: 0.058, upper: true }, lines: { maxChars: 18, maxWords: 3 }, y: 0.74 },
  { key: 'sary', name: 'Сары', look: { font: 'oswald', color: '#FFD400', style: 'outline', size: 0.085, upper: true, track: 0.01 }, lines: { maxChars: 13, maxWords: 2 }, y: 0.7 },
  { key: 'takta', name: 'Тақта', look: { font: 'golos', color: '#FFFFFF', style: 'box', size: 0.05 }, lines: { maxChars: 22, maxWords: 4 }, y: 0.8 },
  { key: 'jasyl', name: 'Жасыл', look: { font: 'onest', color: '#FFFFFF', style: 'box', size: 0.048, bg: '#42B834' }, lines: { maxChars: 22, maxWords: 4 }, y: 0.8 },
  { key: 'kino', name: 'Кино', look: { font: 'playfair', color: '#FFFFFF', style: 'shadow', size: 0.052 }, lines: { maxChars: 28, maxWords: 5 }, y: 0.86 },
  // Монтаж шаблондарының субтитрі (src/packs.js): анимациясымен бірге.
  { key: 'arsen', name: 'Арсен', look: { font: 'playfair-i', color: '#FFFFFF', style: 'shadow', size: 0.066, edge: true, anim: { in: 'words', out: null, loop: null } }, lines: { maxChars: 18, maxWords: 3 }, y: 0.66 },
  { key: 'altyn', name: 'Алтын', look: { font: 'oswald', color: '#FFC83D', style: 'shadow', size: 0.088, upper: true, track: 0.01, gw: 0.55, gc: '#FF7A1A', anim: { in: 'pop', out: null, loop: null } }, lines: { maxChars: 13, maxWords: 2 }, y: 0.7 },
  { key: 'bordo', name: 'Бордо', look: { font: 'inter', color: '#FFFFFF', style: 'box', size: 0.05, bg: '#8E0B12', anim: { in: 'up', out: null, loop: null } }, lines: { maxChars: 22, maxWords: 4 }, y: 0.78 },
  { key: 'qol', name: 'Қолжазба', look: { font: 'caveat', color: '#FFD400', style: 'shadow', size: 0.09, edge: true }, lines: { maxChars: 20, maxWords: 4 }, y: 0.74 },
];
// ow, oc: обводканың қалыңдығы (0..1) мен түсі; gw, gc: сияние; op: мөлдірлік (1 толық көрінеді).
export const LOOK_RESET = { upper: false, track: 0, edge: false, bg: null, ow: 0, oc: null, gw: 0, gc: null, op: 1, anim: null };

export const SIZE_MIN = 0.035;
export const SIZE_MAX = 0.22;

function isLight(hex) {
  const n = parseInt(hex.slice(1), 16);
  const r = (n >> 16) & 255, g = (n >> 8) & 255, b = n & 255;
  return (0.299 * r + 0.587 * g + 0.114 * b) / 255 > 0.55;
}

function wrap(g, text, maxW) {
  const out = [];
  for (const raw of String(text).split('\n')) {
    const words = raw.split(/\s+/).filter(Boolean);
    if (!words.length) { out.push(''); continue; }
    let line = words[0];
    for (let i = 1; i < words.length; i++) {
      const next = line + ' ' + words[i];
      if (g.measureText(next).width <= maxW) line = next;
      else { out.push(line); line = words[i]; }
    }
    out.push(line);
  }
  return out;
}

function roundRect(g, x, y, w, h, r) {
  g.beginPath();
  g.moveTo(x + r, y);
  g.arcTo(x + w, y, x + w, y + h, r);
  g.arcTo(x + w, y + h, x, y + h, r);
  g.arcTo(x, y + h, x, y, r);
  g.arcTo(x, y, x + w, y, r);
  g.closePath();
}

// Анимацияның «әріптеп/сөздеп шығу» күйі: әр жолдың қазір көрінетін басы. Жолдар толық мәтінмен бөлінген, сондықтан мәтін секірмейді.
function partial(lines, cut, unit) {
  const split = (l) => (unit === 'word' ? l.split(' ') : [...l]);
  let left = Math.ceil(lines.reduce((n, l) => n + split(l).length, 0) * cut);
  return lines.map((l) => { const u = split(l), k = Math.max(0, Math.min(u.length, left)); left -= u.length; return u.slice(0, k).join(unit === 'word' ? ' ' : ''); });
}

// Бір мәтінді W×H кадрға салады. fx: анимацияның осы сәттегі күйі (textanim.js-тегі animOf), жоқ болса мәтін қозғалмай тұрады.
// Қайтаратыны: мәтін алып тұрған төртбұрыш (анимациясыз орны: саусақпен ұстайтын жер қозғалмайды).
export function drawText(g, W, H, item, fx) {
  const base = Math.min(W, H);
  const px = Math.max(8, item.size * base);
  g.save();
  g.font = cssFont(item.font, px);
  g.textAlign = 'center';
  g.textBaseline = 'alphabetic';
  g.lineJoin = 'round';
  // Әріп арасын тарылту: браузер қолдамаса, жай ғана елемейді.
  if ('letterSpacing' in g) g.letterSpacing = ((item.track || 0) * px).toFixed(2) + 'px';
  const text = item.upper ? String(item.text || '').toLocaleUpperCase('kk') : item.text;
  const lines = wrap(g, text || ' ', W * 0.92);
  const lh = px * 1.22;
  const widths = lines.map((l) => g.measureText(l).width);
  const bw = Math.max(px * 0.5, ...widths);
  const bh = lines.length * lh;
  const cx = item.x * W;
  const top = item.y * H - bh / 2;
  const light = isLight(item.color);
  const padX = px * 0.32;
  const box = { x: cx - bw / 2 - padX, y: top - px * 0.08, w: bw + padX * 2, h: bh + px * 0.16 };
  const alpha = (item.op ?? 1) * (fx ? fx.alpha : 1);
  if (alpha < 1) g.globalAlpha *= alpha;
  if (fx) {
    // Жылжу, өлшем, бұрылу мәтіннің ортасынан есептеледі.
    g.translate(cx + fx.dx * px, top + bh / 2 + fx.dy * px);
    g.rotate(fx.rot);
    g.scale(fx.scale, fx.scale);
    g.translate(-cx, -(top + bh / 2));
  }
  const part = fx && fx.cut < 1 ? partial(lines, fx.cut, fx.unit) : null;
  if (part) g.textAlign = 'left';

  if (item.style === 'box') {
    g.fillStyle = item.bg || (light ? 'rgba(12,10,9,0.84)' : 'rgba(255,255,255,0.94)');
    roundRect(g, cx - bw / 2 - padX, top - px * 0.08, bw + padX * 2, bh + px * 0.16, px * 0.24);
    g.fill();
  }
  lines.forEach((full, i) => {
    const y = top + i * lh + lh * 0.5 + px * 0.34;
    const line = part ? part[i] : full;
    const x = part ? cx - widths[i] / 2 : cx;
    if (!line) return;
    if (item.gw > 0) {
      // Сияние: мәтіннің айналасындағы жарық. Күшті болуы үшін екі рет салынады.
      g.shadowColor = item.gc || item.color;
      g.shadowBlur = px * 0.7 * item.gw;
      g.fillStyle = item.gc || item.color;
      g.fillText(line, x, y);
      g.fillText(line, x, y);
      g.shadowColor = 'transparent';
      g.shadowBlur = 0;
    }
    if (item.ow > 0) {
      g.strokeStyle = item.oc || (light ? '#0C0A09' : '#FFFFFF');
      g.lineWidth = px * 0.34 * item.ow;
      g.strokeText(line, x, y);
    }
    if (item.style === 'outline' && !(item.ow > 0)) {
      g.strokeStyle = light ? '#0C0A09' : '#FFFFFF';
      g.lineWidth = px * 0.17;
      g.strokeText(line, x, y);
    } else if (item.style === 'shadow') {
      if (item.edge) {
        g.strokeStyle = light ? 'rgba(0,0,0,0.5)' : 'rgba(255,255,255,0.5)';
        g.lineWidth = px * 0.075;
        g.strokeText(line, x, y);
      }
      g.shadowColor = light ? 'rgba(0,0,0,0.62)' : 'rgba(255,255,255,0.55)';
      g.shadowBlur = px * 0.2;
      g.shadowOffsetY = px * 0.05;
    }
    g.fillStyle = item.color;
    g.fillText(line, x, y);
    g.shadowColor = 'transparent';
    g.shadowBlur = 0;
    g.shadowOffsetY = 0;
  });
  g.restore();
  return box;
}

// t уақытында көрінуі тиіс мәтіндердің бәрін салады. still: анимациясыз салынатын мәтіннің id-і
// (редакторда таңдалған мәтін тоқтап тұрғанда көрінбей қалмасын: кіру анимациясының басында ол әлі мөлдір).
export function drawTexts(g, W, H, texts, t, still) {
  const boxes = [];
  for (const item of texts) {
    if (t < item.start || t >= item.end) continue;
    boxes.push({ id: item.id, ...drawText(g, W, H, keyed(item, t), item.id === still ? null : animOf(item, t)) }); // кілт кадры болса сол сәттегі орны мен өлшемі
  }
  return boxes;
}
