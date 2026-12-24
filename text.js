// Видео үстіндегі мәтін: қаріптер және салу.
// Алдын ала көру де, дайын видео да осы бір функциямен салынады, сондықтан екеуі бірдей шығады.

// group: қаріп таңдағыштағы блогы. kz: қазақ әріптері толық; it: курсив; deco: сәнді мен қолжазба; ru: қазақ әріптері жоқ.
export const FONT_GROUPS = ['kz', 'it', 'deco', 'ru'];
export const FONTS = [
  { key: 'onest', name: 'Onest', weight: 700, group: 'kz' },
  { key: 'montserrat', name: 'Montserrat', weight: 800, group: 'kz' },
  { key: 'jostkz', name: 'Jost', weight: 700, group: 'kz' },
  { key: 'golos', name: 'Golos', weight: 700, group: 'kz' },
  { key: 'rubik', name: 'Rubik', weight: 700, group: 'kz' },
  { key: 'oswald', name: 'Oswald', weight: 600, group: 'kz' },
  { key: 'robotoslab', name: 'Roboto Slab', weight: 700, group: 'kz' },
  { key: 'lora', name: 'Lora', weight: 600, range: '400 700', group: 'kz' },
  { key: 'playfair', name: 'Playfair', weight: 700, range: '400 900', group: 'kz' },
  { key: 'montserrat-i', name: 'Montserrat', weight: 700, group: 'it' },
  { key: 'rubik-i', name: 'Rubik', weight: 600, group: 'it' },
  { key: 'playfair-i', name: 'Playfair', weight: 700, range: '400 900', group: 'it' },
  { key: 'lora-i', name: 'Lora', weight: 600, range: '400 700', group: 'it' },
  { key: 'yeseva', name: 'Yeseva', weight: 400, group: 'deco' },
  { key: 'comfortaa', name: 'Comfortaa', weight: 700, range: '300 700', group: 'deco' },
  { key: 'lobster', name: 'Lobster', weight: 400, group: 'deco' },
  { key: 'caveat', name: 'Caveat', weight: 700, group: 'deco' },
  { key: 'pacifico', name: 'Pacifico', weight: 400, group: 'deco' },
  { key: 'tenor', name: 'Tenor Sans', weight: 400, group: 'ru' },
  { key: 'bonanova', name: 'Bona Nova', weight: 400, group: 'ru' },
  { key: 'bonanova-i', name: 'Bona Nova', weight: 400, group: 'ru' },
];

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
  { key: 'qol', name: 'Қолжазба', look: { font: 'caveat', color: '#FFD400', style: 'shadow', size: 0.09, edge: true }, lines: { maxChars: 20, maxWords: 4 }, y: 0.74 },
];
export const LOOK_RESET = { upper: false, track: 0, edge: false, bg: null };

export const SIZE_MIN = 0.035;
export const SIZE_MAX = 0.22;

const byKey = new Map(FONTS.map((f) => [f.key, f]));
export const family = (key) => 'Trimo ' + key;
export function cssFont(key, px) {
  const f = byKey.get(key) || FONTS[0];
  return `${f.weight} ${px}px "${family(f.key)}", system-ui, sans-serif`;
}

const loading = new Map();
export function loadFont(key) {
  const f = byKey.get(key);
  if (!f) return Promise.resolve();
  if (!loading.has(key)) {
    const face = new FontFace(family(key), `url(fonts/t/${key}.woff2) format("woff2")`, { weight: f.range || String(f.weight), display: 'swap' });
    const p = face.load().then((loaded) => { document.fonts.add(loaded); }).catch((e) => {
      loading.delete(key);
      throw e;
    });
    loading.set(key, p);
  }
  return loading.get(key);
}
export function loadAllFonts() {
  return Promise.allSettled(FONTS.map((f) => loadFont(f.key)));
}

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

// Бір мәтінді W×H кадрға салады. Қайтаратыны: мәтін алып тұрған төртбұрыш.
export function drawText(g, W, H, item) {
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

  if (item.style === 'box') {
    g.fillStyle = item.bg || (light ? 'rgba(12,10,9,0.84)' : 'rgba(255,255,255,0.94)');
    roundRect(g, cx - bw / 2 - padX, top - px * 0.08, bw + padX * 2, bh + px * 0.16, px * 0.24);
    g.fill();
  }
  lines.forEach((line, i) => {
    const y = top + i * lh + lh * 0.5 + px * 0.34;
    if (item.style === 'outline') {
      g.strokeStyle = light ? '#0C0A09' : '#FFFFFF';
      g.lineWidth = px * 0.17;
      g.strokeText(line, cx, y);
    } else if (item.style === 'shadow') {
      if (item.edge) {
        g.strokeStyle = light ? 'rgba(0,0,0,0.5)' : 'rgba(255,255,255,0.5)';
        g.lineWidth = px * 0.075;
        g.strokeText(line, cx, y);
      }
      g.shadowColor = light ? 'rgba(0,0,0,0.62)' : 'rgba(255,255,255,0.55)';
      g.shadowBlur = px * 0.2;
      g.shadowOffsetY = px * 0.05;
    }
    g.fillStyle = item.color;
    g.fillText(line, cx, y);
    g.shadowColor = 'transparent';
    g.shadowBlur = 0;
    g.shadowOffsetY = 0;
  });
  g.restore();
  return { x: cx - bw / 2 - padX, y: top - px * 0.08, w: bw + padX * 2, h: bh + px * 0.16 };
}

// t уақытында көрінуі тиіс мәтіндердің бәрін салады.
export function drawTexts(g, W, H, texts, t) {
  const boxes = [];
  for (const item of texts) {
    if (t < item.start || t >= item.end) continue;
    boxes.push({ id: item.id, ...drawText(g, W, H, item) });
  }
  return boxes;
}
