// Қайталанған сөзді табу: адам сөйлемді бастап, шатасып, қайта бастаса,
// алдыңғы сәтсіз бөлігін белгілейді. Мәтінге айналдырмайды, тек дыбыс ұқсастығын салыстырады,
// сондықтан кез келген тілде, серверсіз жұмыс істейді.

export const SR = 16000;       // талдауға арналған жиілік
const FRAME = 400;             // 25 мс
const STEP = 160;              // 10 мс
const NFFT = 512;
const NMEL = 26;
const NCEP = 12;
export const FRAME_SEC = STEP / SR;

// Екі дубльді бірдей деп санау шегі. Кіші болса қатаң, үлкен болса жиі табады.
export const MATCH_LIMIT = 2.7;
const SHORT_FACTOR = 0.8;

function hz2mel(f) { return 2595 * Math.log10(1 + f / 700); }
function mel2hz(m) { return 700 * (10 ** (m / 2595) - 1); }

function fftInPlace(re, im) {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) { let t = re[i]; re[i] = re[j]; re[j] = t; t = im[i]; im[i] = im[j]; im[j] = t; }
  }
  for (let len = 2; len <= n; len <<= 1) {
    const ang = (-2 * Math.PI) / len;
    const wr = Math.cos(ang), wi = Math.sin(ang);
    for (let i = 0; i < n; i += len) {
      let cr = 1, ci = 0;
      for (let k = 0; k < len / 2; k++) {
        const a = i + k, b = a + len / 2;
        const xr = re[b] * cr - im[b] * ci;
        const xi = re[b] * ci + im[b] * cr;
        re[b] = re[a] - xr; im[b] = im[a] - xi;
        re[a] += xr; im[a] += xi;
        const t = cr * wr - ci * wi; ci = cr * wi + ci * wr; cr = t;
      }
    }
  }
}

// Дауыстың «дыбыстық іздері»: әр 10 мс-ке 12 сан (MFCC).
export function features(pcm) {
  const n = Math.max(0, Math.floor((pcm.length - FRAME) / STEP) + 1);
  const feat = new Float32Array(n * NCEP);
  const win = new Float32Array(FRAME);
  for (let i = 0; i < FRAME; i++) win[i] = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / (FRAME - 1));

  const bins = NFFT / 2 + 1;
  const lo = hz2mel(100), hi = hz2mel(6800);
  const centers = new Float32Array(NMEL + 2);
  for (let m = 0; m < NMEL + 2; m++) centers[m] = (mel2hz(lo + ((hi - lo) * m) / (NMEL + 1)) / SR) * NFFT;
  const dct = new Float32Array(NCEP * NMEL);
  for (let c = 0; c < NCEP; c++) for (let m = 0; m < NMEL; m++) dct[c * NMEL + m] = Math.cos((Math.PI * (c + 1) * (m + 0.5)) / NMEL);

  const re = new Float32Array(NFFT), im = new Float32Array(NFFT);
  const pow = new Float32Array(bins), mel = new Float32Array(NMEL);
  for (let f = 0; f < n; f++) {
    const o = f * STEP;
    re.fill(0); im.fill(0);
    for (let i = 0; i < FRAME; i++) {
      const prev = o + i > 0 ? pcm[o + i - 1] : 0;
      re[i] = (pcm[o + i] - 0.97 * prev) * win[i];
    }
    fftInPlace(re, im);
    for (let k = 0; k < bins; k++) pow[k] = re[k] * re[k] + im[k] * im[k];
    for (let m = 0; m < NMEL; m++) {
      const a = centers[m], b = centers[m + 1], c = centers[m + 2];
      let s = 0;
      for (let k = Math.ceil(a); k <= Math.floor(c) && k < bins; k++) {
        s += pow[k] * (k <= b ? (k - a) / (b - a || 1) : (c - k) / (c - b || 1));
      }
      mel[m] = Math.log(s + 1e-9);
    }
    for (let c = 0; c < NCEP; c++) {
      let s = 0;
      for (let m = 0; m < NMEL; m++) s += dct[c * NMEL + m] * mel[m];
      feat[f * NCEP + c] = s;
    }
  }
  return { feat, n };
}

// Әр санды сөйлеу бөліктері бойынша теңестіреді (микрофон мен бөлме әсерін азайтады).
export function normalize(feat, n, phraseList) {
  const mean = new Float64Array(NCEP), sd = new Float64Array(NCEP);
  let cnt = 0;
  const each = (fn) => {
    for (const p of phraseList) {
      const a = Math.max(0, Math.floor(p.start / FRAME_SEC));
      const b = Math.min(n, Math.ceil(p.end / FRAME_SEC));
      for (let f = a; f < b; f++) fn(f);
    }
  };
  each((f) => { for (let c = 0; c < NCEP; c++) mean[c] += feat[f * NCEP + c]; cnt++; });
  if (!cnt) return;
  for (let c = 0; c < NCEP; c++) mean[c] /= cnt;
  each((f) => { for (let c = 0; c < NCEP; c++) { const d = feat[f * NCEP + c] - mean[c]; sd[c] += d * d; } });
  for (let c = 0; c < NCEP; c++) sd[c] = Math.sqrt(sd[c] / cnt) || 1;
  for (let f = 0; f < n; f++) for (let c = 0; c < NCEP; c++) feat[f * NCEP + c] = (feat[f * NCEP + c] - mean[c]) / sd[c];
}

function dist(feat, i, j) {
  let s = 0;
  const a = i * NCEP, b = j * NCEP;
  for (let c = 0; c < NCEP; c++) { const d = feat[a + c] - feat[b + c]; s += d * d; }
  return Math.sqrt(s);
}

// q0..q0+qLen сұранысын (келесі фразаның басы) a0..a1 аралығынан (алдыңғы фраза) іздейді.
// Қарқын екі есеге дейін өзгеше болса да сәйкестендіреді.
export function searchRepeat(feat, q0, qLen, a0, a1) {
  const w = a1 - a0;
  if (w < 8 || qLen < 8) return null;
  const INF = 1e30;
  let c2 = new Float32Array(w), c1 = new Float32Array(w), c0 = new Float32Array(w);
  let n2 = new Uint16Array(w), n1 = new Uint16Array(w), n0 = new Uint16Array(w);
  let s2 = new Int32Array(w), s1 = new Int32Array(w), s0 = new Int32Array(w);
  c2.fill(INF); c1.fill(INF);
  const minRows = 50;
  let tail = null;
  for (let i = 0; i < qLen; i++) {
    for (let j = 0; j < w; j++) {
      const d = dist(feat, q0 + i, a0 + j);
      if (i === 0) { c0[j] = d; n0[j] = 1; s0[j] = j; continue; }
      let best = INF, bn = 0, bs = 0;
      if (j >= 1 && c1[j - 1] < INF) { best = c1[j - 1] + d; bn = n1[j - 1] + 1; bs = s1[j - 1]; }
      if (j >= 2 && c1[j - 2] < INF) {
        const v = c1[j - 2] + dist(feat, q0 + i, a0 + j - 1) + d;
        if (v / (n1[j - 2] + 2) < best / (bn || 1)) { best = v; bn = n1[j - 2] + 2; bs = s1[j - 2]; }
      }
      if (j >= 1) {
        const dPrev = dist(feat, q0 + i - 1, a0 + j);
        if (i >= 2 && c2[j - 1] < INF) {
          const v = c2[j - 1] + dPrev + d;
          if (v / (n2[j - 1] + 2) < best / (bn || 1)) { best = v; bn = n2[j - 1] + 2; bs = s2[j - 1]; }
        } else if (i === 1) {
          const v = dPrev + d;
          if (v / 2 < best / (bn || 1)) { best = v; bn = 2; bs = j; }
        }
      }
      c0[j] = best; n0[j] = bn; s0[j] = bs;
    }
    // Қысқа қайталау: сұраныс бітпей тұрып алдыңғы фразаның соңына жетсе де есепке аламыз.
    if (i >= minRows - 1 && i < qLen - 1) {
      for (let j = Math.max(0, w - 12); j < w; j++) {
        if (c0[j] >= INF) continue;
        const avg = c0[j] / n0[j];
        if (!tail || avg < tail.cost) tail = { cost: avg, s: a0 + s0[j], e: a0 + j, rows: i + 1 };
      }
    }
    let t = c2; c2 = c1; c1 = c0; c0 = t; c0.fill(INF);
    t = n2; n2 = n1; n1 = n0; n0 = t;
    t = s2; s2 = s1; s1 = s0; s0 = t;
  }
  let best = null;
  for (let j = 0; j < w; j++) {
    if (c1[j] >= INF) continue;
    const avg = c1[j] / n1[j];
    if (!best || avg < best.cost) best = { cost: avg, s: a0 + s1[j], e: a0 + j, rows: qLen };
  }
  return { full: best, tail };
}

// Сөйлеу фразалары: 0,22 секундтан ұзын үнсіздікпен бөлінген бөліктер.
export function phrases(db, hop, duration, levels) {
  const thr = levels.floor + Math.max(4, 0.38 * levels.range);
  const gap = Math.round(0.22 / hop);
  const out = [];
  let start = -1, quietRun = 0;
  for (let i = 0; i <= db.length; i++) {
    const loud = i < db.length && db[i] >= thr;
    if (loud) {
      if (start < 0) start = i;
      quietRun = 0;
    } else if (start >= 0) {
      quietRun++;
      if (quietRun >= gap || i === db.length) {
        const end = i - quietRun + 1;
        if ((end - start) * hop >= 0.12) out.push({ start: start * hop, end: Math.min(duration, end * hop) });
        start = -1; quietRun = 0;
      }
    }
  }
  return out;
}

// Нәтиже: кесілетін аралықтар [{start, end, cost}].
export function findRetakes(feat, n, list, limit = MATCH_LIMIT) {
  const out = [];
  const fr = (t) => Math.round(t / FRAME_SEC);
  const tryPair = (A, B) => {
    const lenB = fr(B.end) - fr(B.start);
    if (lenB < 60 || A.end - A.start < 0.4) return null;
    const qLen = Math.min(120, lenB);
    const q0 = fr(B.start);
    const a1 = Math.min(n, fr(A.end));
    const a0 = Math.max(fr(A.start), a1 - 1200);
    if (q0 + qLen > n) return null;
    const found = searchRepeat(feat, q0, qLen, a0, a1);
    if (!found) return null;
    // Толық сәйкестік сенімдірек. Қысқасына шекті қатаңырақ қоямыз.
    let m = null;
    if (found.full && found.full.cost <= limit && found.full.e - found.full.s >= qLen * 0.5) m = found.full;
    else if (found.tail && found.tail.cost <= limit * SHORT_FACTOR && found.tail.e - found.tail.s >= found.tail.rows * 0.5) m = found.tail;
    if (!m) return null;
    let start = m.s * FRAME_SEC;
    if (start - A.start < 0.25) start = A.start;
    const end = B.start - 0.05;
    if (end - start < 0.3 || end - start > 25) return null;
    return { start, end, cost: m.cost };
  };
  for (let i = 0; i + 1 < list.length; i++) {
    let hit = tryPair(list[i], list[i + 1]);
    // Арасында қысқа «ээ» сияқты бөлік тұрса, одан аттап салыстырамыз.
    if (!hit && i + 2 < list.length && list[i + 1].end - list[i + 1].start < 0.9) {
      hit = tryPair(list[i], list[i + 2]);
      if (hit) i++;
    }
    if (hit) out.push(hit);
  }
  return out;
}

// 16 кГц моно дыбыстан бірден бәрін есептейді.
export function analyzeRetakes(pcm, db, hop, duration, levels) {
  const list = phrases(db, hop, duration, levels);
  if (list.length < 2) return { retakes: [], phraseList: list };
  const { feat, n } = features(pcm);
  normalize(feat, n, list);
  return { retakes: findRetakes(feat, n, list), phraseList: list, feat, n };
}
