// Стабилизация: видеоның кадрдан кадрға қалай жылжығанын өлшеп, қол дірілін кері жылжытумен өтейді.
// Модель керек емес. Нәтижесі видеоның өзінде сақталады (src.stab), тарихқа түспейді.
import { ALL_FORMATS, BlobSource, Input, VideoSampleSink } from '../vendor/mediabunny.min.js';
import { S } from './core.js';

// ---------- Қозғалысты өлшеу ----------
// Кадр кішірейтіліп, сұр түске айналады; үш деңгейлі пирамида: алдымен ірі қозғалыс, сосын дәлірек.

const W = 160;

function pyramid(rgba, w, h) {
  const d = new window.Uint8Array(w * h);
  for (let i = 0; i < d.length; i++) d[i] = (rgba[i * 4] * 77 + rgba[i * 4 + 1] * 150 + rgba[i * 4 + 2] * 29) >> 8;
  const out = [{ d, w, h }];
  for (let l = 0; l < 2; l++) {
    const a = out[l], hw = a.w >> 1, hh = a.h >> 1;
    const b = new window.Uint8Array(hw * hh);
    for (let y = 0; y < hh; y++) {
      for (let x = 0; x < hw; x++) {
        const i = y * 2 * a.w + x * 2;
        b[y * hw + x] = (a.d[i] + a.d[i + 1] + a.d[i + a.w] + a.d[i + a.w + 1]) >> 2;
      }
    }
    out.push({ d: b, w: hw, h: hh });
  }
  return out;
}

// Жаңа кадрды (b) dx, dy-қа жылжытқанда ескісінен (a) орташа айырмасы. m: есепке кірмейтін жиек.
function diff(a, b, w, h, dx, dy, m, step) {
  let s = 0, n = 0;
  for (let y = m; y < h - m; y += step) {
    const ra = y * w, rb = (y + dy) * w + dx;
    for (let x = m; x < w - m; x += step) { s += Math.abs(b[rb + x] - a[ra + x]); n++; }
  }
  return n ? s / n : 1e9;
}

// Кадрдың мазмұны алдыңғы кадрдан неше нүктеге жылжыды (ең ұсақ деңгейдің нүктесімен). Сахна ауысса null.
function motion(P, C) {
  let dx = 0, dy = 0, low = 0;
  for (let l = 2; l >= 0; l--) {
    const { d: a, w, h } = P[l], b = C[l].d;
    dx *= 2;
    dy *= 2;
    const r = l === 2 ? 4 : 1, step = l === 0 ? 2 : 1;
    const m = Math.min(Math.floor(Math.min(w, h) / 3), Math.max(Math.abs(dx), Math.abs(dy)) + r + 1);
    let bx = dx, by = dy;
    low = diff(a, b, w, h, dx, dy, m, step);
    for (let y = dy - r; y <= dy + r; y++) {
      for (let x = dx - r; x <= dx + r; x++) {
        if (Math.max(Math.abs(x), Math.abs(y)) >= m) continue;
        const e = diff(a, b, w, h, x, y, m, step);
        if (e < low - 1e-6) { low = e; bx = x; by = y; }
      }
    }
    dx = bx;
    dy = by;
  }
  if (low > 45) return null;
  // Нүктенің бөлшегіне дейін дәлдейміз: ең төменгі жердің екі жағындағы мәндерге парабола.
  const { d: a, w, h } = P[0], b = C[0].d;
  const m = Math.min(Math.floor(Math.min(w, h) / 3), Math.max(Math.abs(dx), Math.abs(dy)) + 2);
  const sub = (lo, hi) => { const den = lo - 2 * low + hi; return den > 1e-6 ? Math.max(-0.5, Math.min(0.5, (lo - hi) / (2 * den))) : 0; };
  return {
    x: dx + sub(diff(a, b, w, h, dx - 1, dy, m, 2), diff(a, b, w, h, dx + 1, dy, m, 2)),
    y: dy + sub(diff(a, b, w, h, dx, dy - 1, m, 2), diff(a, b, w, h, dx, dy + 1, m, 2)),
  };
}

// Видеоны бір рет толық қарап шығып, әр кадрдағы жиналған жылжуды жазады: src.stab = { t, x, y }
// (t: видеоның өз секунды; x, y: кадр ені мен биіктігінің үлесімен). Қайта шақырса дайынын қайтарады.
export function analyze(src, onProgress = () => {}) {
  if (src.stab) return Promise.resolve(src.stab);
  src.stabJob ||= (async () => {
    const input = new Input({ source: new BlobSource(src.file), formats: ALL_FORMATS });
    try {
      const vt = await input.getPrimaryVideoTrack();
      const H = Math.max(8, Math.round((W * src.height) / src.width / 4) * 4);
      const cv = Object.assign(document.createElement('canvas'), { width: W, height: H });
      const g = cv.getContext('2d', { willReadFrequently: true });
      const t = [], x = [], y = [];
      let prev = null, cx = 0, cy = 0, n = 0;
      for await (const sample of new VideoSampleSink(vt).samples()) {
        sample.drawWithFit(g, { fit: 'fill' });
        const ts = sample.timestamp;
        sample.close();
        const cur = pyramid(g.getImageData(0, 0, W, H).data, W, H);
        const d = prev && motion(prev, cur);
        if (d) { cx += d.x / W; cy += d.y / H; }
        t.push(ts);
        x.push(cx);
        y.push(cy);
        prev = cur;
        if (++n % 6 === 0) {
          onProgress(Math.min(1, ts / Math.max(0.1, src.duration)));
          await new Promise((r) => setTimeout(r, 0));
        }
      }
      src.stab = { t: Float64Array.from(t), x: Float64Array.from(x), y: Float64Array.from(y) };
      return src.stab;
    } finally {
      input.dispose?.();
      src.stabJob = null;
    }
  })();
  return src.stabJob;
}

// Талданбаған видеоны фонда талдайды (артқа қайтарғаннан не жаңа видео қосылғаннан кейін). Сәтсіз болса қайталамайды.
export function stabWarm(src) {
  if (src.stab || src.stabJob || src.stabFail) return;
  analyze(src).catch(() => { src.stabFail = true; });
}

// Жобадағы барлық видеоны талдайды (біреуі бұзылса қате лақтырады).
export async function stabAll(onProgress = () => {}) {
  const list = [...S.srcs];
  for (let i = 0; i < list.length; i++) await analyze(list[i], (p) => onProgress((i + p) / list.length));
  onProgress(1);
}

// ---------- Түзету ----------
// Жиналған жылжу тегістеледі (Гаусс); тегіс жол мен нақты жолдың айырмасы кадрды кері жылжытады.
// pow (0..1): қаншалықты тегіс. Кадр сәл жақындайды (zoom), әйтпесе жылжытқанда шетінен қара көрінер еді.

// Түзету шектен аспайды: шектің 70 пайызына дейін толық, одан әрі жұмсақ тоқтайды.
function clamp(d, lim) {
  const a = Math.abs(d), free = lim * 0.7;
  return a <= free ? d : Math.sign(d) * (free + (lim - free) * Math.tanh((a - free) / (lim - free)));
}

function fixOf(src, pow) {
  if (src.stabFix && src.stabFix.pow === pow) return src.stabFix;
  const { t, x, y } = src.stab;
  const n = t.length;
  const zoom = 1.07 + 0.09 * pow;
  const lim = ((1 - 1 / zoom) / 2) * 0.95;
  const dt = n > 1 ? Math.max(1 / 240, (t[n - 1] - t[0]) / (n - 1)) : 1 / 30;
  const sigma = (0.2 + 0.8 * pow) / dt; // кадр санымен
  const r = Math.ceil(sigma * 3);
  const ker = new Float64Array(r + 1);
  for (let j = 0; j <= r; j++) ker[j] = Math.exp(-(j * j) / (2 * sigma * sigma));
  const fx = new Float64Array(n), fy = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    let sx = 0, sy = 0, sw = 0;
    for (let j = Math.max(0, i - r); j <= Math.min(n - 1, i + r); j++) {
      const k = ker[Math.abs(j - i)];
      sx += x[j] * k;
      sy += y[j] * k;
      sw += k;
    }
    fx[i] = clamp(sx / sw - x[i], lim);
    fy[i] = clamp(sy / sw - y[i], lim);
  }
  src.stabFix = { pow, zoom, fx, fy };
  return src.stabFix;
}

// Видеоның time секундында көрініп тұрған кадрдың түзетуі: { x, y } мазмұнды қанша жылжыту керек (кадр үлесімен), zoom.
// Кадрлар арасында араластырылмайды: түзету дәл сол кадрдікі болмаса, діріл қайта пайда болады. Талданбаған болса null.
export function stabAt(src, time, pow) {
  if (!src.stab || src.stab.t.length < 2) return null;
  const f = fixOf(src, pow);
  const t = src.stab.t;
  let lo = 0, hi = t.length;
  while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (t[mid] <= time + 0.002) lo = mid; else hi = mid; }
  return { x: f.fx[lo], y: f.fy[lo], zoom: f.zoom };
}
