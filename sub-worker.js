// Сөзді тану бөлек ағында жүреді, сондықтан редактор қатып қалмайды.
// Модель осы сайттың өзінен жүктеледі, дыбыс еш жерге жіберілмейді.

// Тану кітапханасы ресми CDN-нен алынады: нұсқасы бекітілген, мазмұны бақылау сомасымен тексеріледі.
// Safari оны тікелей import етуге рұқсат бермейді (COEP), сондықтан мәтінін жүктеп, өзіміз қосамыз.
const LIB = 'https://cdn.jsdelivr.net/npm/@huggingface/transformers@4.3.2/dist/transformers.min.js';
const LIB_SHA256 = '8b5a3171f8876bab2b1820a7d65eb87628e3d30bb5ea85b9dd398e76eb34decb';
const LIB_CACHE = 'transformers-cache';

const MODEL = 'whisper-base-kk';
const MODEL_BYTES = 80e6; // жүктеу жолағы үшін шамамен көлемі

const here = (path) => new URL(path, self.location.href).href;
const forceOne = new URL(self.location.href).searchParams.get('t') === '1';
const THREADS = self.crossOriginIsolated && !forceOne ? Math.max(1, Math.min(4, navigator.hardwareConcurrency || 1)) : 1;

// Қай кезеңде тоқтағанын білу үшін: қате шықса, осы сөз экранға жазылады.
let stage = 'start';

async function sha256(buf) {
  const hash = await crypto.subtle.digest('SHA-256', buf);
  return [...new Uint8Array(hash)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

async function libSource() {
  let cache = null;
  try { cache = await caches.open(LIB_CACHE); } catch { /* жеке режимде сақтау жабық болуы мүмкін */ }
  const hit = cache && await cache.match(LIB).catch(() => null);
  if (hit) {
    const buf = await hit.arrayBuffer();
    if (await sha256(buf) === LIB_SHA256) return buf;
    await cache.delete(LIB).catch(() => {});
  }
  const res = await fetch(LIB, { mode: 'cors', credentials: 'omit' });
  if (!res.ok) throw new Error('lib http ' + res.status);
  const buf = await res.arrayBuffer();
  if (await sha256(buf) !== LIB_SHA256) throw new Error('lib checksum');
  if (cache) cache.put(LIB, new Response(buf, { headers: { 'Content-Type': 'text/javascript' } })).catch(() => {});
  return buf;
}

let libP = null;
function lib() {
  libP = libP || (async () => {
    stage = 'lib-fetch';
    const buf = await libSource();
    stage = 'lib-import';
    const url = URL.createObjectURL(new Blob([buf], { type: 'text/javascript' }));
    try {
      const mod = await import(url);
      const { env } = mod;
      env.allowRemoteModels = false;
      env.allowLocalModels = true;
      env.localModelPath = 'models/'; // салыстырмалы жол болуы шарт, әйтпесе кітапхана оны сыртқы сайт деп ойлайды
      env.backends.onnx.wasm.wasmPaths = {
        mjs: here('vendor/ort/ort-wasm-simd-threaded.mjs'),
        wasm: here('vendor/ort/ort-wasm-simd-threaded.wasm'),
      };
      env.backends.onnx.wasm.numThreads = THREADS;
      return mod;
    } finally {
      URL.revokeObjectURL(url);
    }
  })();
  libP.catch(() => { libP = null; });
  return libP;
}

let asr = null;

async function load() {
  if (asr) return asr;
  const { pipeline } = await lib();
  stage = 'model';
  const seen = new Map();
  asr = await pipeline('automatic-speech-recognition', MODEL, {
    dtype: 'q8',
    device: 'wasm',
    progress_callback: (p) => {
      if (p.status !== 'progress' || !p.file) return;
      seen.set(p.file, p.loaded || 0);
      let sum = 0;
      for (const n of seen.values()) sum += n;
      postMessage({ type: 'load', p: Math.min(1, sum / MODEL_BYTES) });
    },
  });
  return asr;
}

self.onmessage = async (e) => {
  const m = e.data;
  if (m.type !== 'run') return;
  try {
    const model = await load();
    postMessage({ type: 'ready' });
    stage = 'run';
    for (let i = 0; i < m.chunks.length; i++) {
      const c = m.chunks[i];
      const a = Math.max(0, Math.floor(c.start * m.sr));
      const b = Math.min(m.pcm.length, Math.ceil(c.end * m.sr));
      let text = '';
      if (b - a > m.sr * 0.2) {
        const out = await model(m.pcm.subarray(a, b), { language: 'kazakh', task: 'transcribe', max_new_tokens: 200 });
        text = out.text || '';
      }
      postMessage({ type: 'chunk', i, text });
    }
    postMessage({ type: 'done' });
  } catch (err) {
    asr = null;
    postMessage({ type: 'error', message: String(err?.message || err), stage, threads: THREADS });
  }
};
