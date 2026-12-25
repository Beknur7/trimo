// Адамды ұстау: көлденең видео тік етілгенде кадр адамның соңынан жүреді.
// Видео бір рет қаралып, әр жарты секундтағы адамның көлденең орны жазылады (src.follow, 0 сол жақ, 1 оң жақ).
// Тарихқа түспейді: видеоның өзіне тән дерек.
import { ALL_FORMATS, BlobSource, Input, VideoSampleSink } from '../vendor/mediabunny.min.js';
import { S } from './core.js';
import { loadCutout, personMask } from './cutout.js';

const STEP = 0.5; // секунд
const T = 256;    // шаршы бөліктің қабырғасы

// Модель шаршы суретке үйренген: көлденең кадрды тұтас берсе, адам қысылып, жиі табылмайды.
// Сондықтан кадр қабаттасқан шаршы бөліктерге бөлінеді (16:9 үшін үшеу), әр бағандағы адамның үлесі біріктіріледі.
const tile = Object.assign(document.createElement('canvas'), { width: T, height: T });
function centre(cv) {
  const W = cv.width, n = W <= T ? 1 : Math.ceil((W / T - 1) / 0.4) + 1;
  const col = new Float32Array(W);
  const g = tile.getContext('2d', { willReadFrequently: true });
  for (let k = 0; k < n; k++) {
    const x0 = n === 1 ? 0 : Math.round(((W - T) * k) / (n - 1)), tw = Math.min(T, W);
    g.drawImage(cv, x0, 0, tw, T, 0, 0, T, T);
    const m = personMask(tile);
    if (!m) continue;
    for (let x = 0; x < m.w; x++) {
      let c = 0;
      for (let y = 0; y < m.h; y++) { const v = m.data[y * m.w + x]; if (v > 128) c += v; }
      const gx = Math.min(W - 1, x0 + Math.floor((x * tw) / m.w));
      if (c > col[gx]) col[gx] = c;
    }
  }
  let sx = 0, sum = 0;
  for (let x = 0; x < W; x++) { sx += x * col[x]; sum += col[x]; }
  // Адам тым аз көрінсе (кадрдың 1 пайызынан кем), өлшем жоқ.
  return sum < 255 * T * W * 0.01 ? Number.NaN : (sx / sum + 0.5) / W;
}

function gauss(a, sigma) {
  const r = Math.ceil(sigma * 3), out = new Float32Array(a.length);
  for (let i = 0; i < a.length; i++) {
    let s = 0, ws = 0;
    for (let d = -r; d <= r; d++) {
      const j = Math.min(a.length - 1, Math.max(0, i + d));
      const w = Math.exp((-d * d) / (2 * sigma * sigma));
      s += a[j] * w;
      ws += w;
    }
    out[i] = s / ws;
  }
  return out;
}

// Шикі өлшемнен камераның жолын жасайды: бос жерлер көршісімен толады, ұсақ қозғалыс еленбейді
// (адам орнында сөйлеп тұрса кадр мүлдем қозғалмайды), үлкен қозғалыста камера адамды қайта ортаға әкеледі.
export function path(raw) {
  const a = Float32Array.from(raw);
  let last = Number.NaN;
  for (let i = 0; i < a.length; i++) { if (Number.isNaN(a[i])) a[i] = last; else last = a[i]; }
  last = Number.NaN;
  for (let i = a.length - 1; i >= 0; i--) { if (Number.isNaN(a[i])) a[i] = last; else last = a[i]; }
  if (Number.isNaN(a[0])) return a.fill(0.5);
  const s = gauss(a, 0.6 / STEP);
  // Адам ортадан DEAD-тен артық алыстағанда ғана камера қозғалады, сосын оны қайта ортаға әкелгенше тоқтамайды.
  const DEAD = 0.04;
  let p = s[0], moving = false;
  for (let i = 0; i < s.length; i++) {
    const d = s[i] - p;
    if (Math.abs(d) > DEAD) moving = true;
    if (moving) {
      p += d * 0.7;
      if (Math.abs(s[i] - p) < 0.008) moving = false;
    }
    s[i] = p;
  }
  return gauss(s, 0.5 / STEP);
}

// Қайта шақырса дайынын қайтарады.
export function track(src, onProgress = () => {}) {
  if (src.follow) return Promise.resolve(src.follow);
  // Тік кадрдан тар не соған тең видеоны жылжытатын жер жоқ.
  if (src.width / src.height <= 0.57) return Promise.resolve((src.follow = new Float32Array([0.5])));
  src.followJob ||= (async () => {
    await loadCutout();
    const input = new Input({ source: new BlobSource(src.file), formats: ALL_FORMATS });
    try {
      const vt = await input.getPrimaryVideoTrack();
      const n = Math.max(1, Math.ceil(src.duration / STEP));
      const raw = new Float32Array(n).fill(Number.NaN);
      const cv = Object.assign(document.createElement('canvas'), { width: Math.max(8, Math.round((T * src.width) / src.height)), height: T });
      const g = cv.getContext('2d', { willReadFrequently: true });
      let i = 0, lastUi = 0;
      for await (const sample of new VideoSampleSink(vt).samplesAtTimestamps(Array.from({ length: n }, (_, k) => k * STEP))) {
        if (sample) {
          sample.draw(g, 0, 0, cv.width, cv.height);
          sample.close();
          raw[i] = centre(cv);
        }
        i++;
        if (performance.now() - lastUi > 150) {
          lastUi = performance.now();
          onProgress(i / n);
          await new Promise((r) => setTimeout(r, 0));
        }
      }
      src.followRaw = raw; // сынаққа: тегістелмеген өлшем
      src.follow = path(raw);
      return src.follow;
    } finally {
      input.dispose?.();
      src.followJob = null;
    }
  })();
  return src.followJob;
}

// Жобадағы барлық видео (біреуі бұзылса қате лақтырады).
export async function trackAll(onProgress = () => {}) {
  const list = [...S.srcs];
  for (let i = 0; i < list.length; i++) await track(list[i], (p) => onProgress((i + p) / list.length));
  onProgress(1);
}

// Видеоның time секундында адам қай жерде (0..1). Әлі талданбаса, ортасы.
export function centreAt(src, time) {
  const f = src.follow;
  if (!f) return 0.5;
  const x = Math.min(f.length - 1, Math.max(0, time / STEP));
  const i = Math.floor(x), j = Math.min(f.length - 1, i + 1);
  return f[i] + (f[j] - f[i]) * (x - i);
}
