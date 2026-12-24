// Сөзді тану бөлек ағында жүреді, сондықтан редактор қатып қалмайды.
// Модель осы сайттың өзінен жүктеледі, дыбыс еш жерге жіберілмейді.
// Тану кітапханасы ресми CDN-нен алынады (нұсқасы бекітілген). Модель мен дыбыс бәрібір осы құрылғыда қалады.
import { pipeline, env } from 'https://cdn.jsdelivr.net/npm/@huggingface/transformers@4.3.2/dist/transformers.min.js';

const MODEL = 'whisper-base-kk';
const MODEL_BYTES = 80e6; // жүктеу жолағы үшін шамамен көлемі

env.allowRemoteModels = false;
env.allowLocalModels = true;
env.localModelPath = 'models/';
env.backends.onnx.wasm.wasmPaths = {
  mjs: new URL('./vendor/ort/ort-wasm-simd-threaded.mjs', import.meta.url).href,
  wasm: new URL('./vendor/ort/ort-wasm-simd-threaded.wasm', import.meta.url).href,
};
const forceOne = new URL(self.location.href).searchParams.get('t') === '1';
const THREADS = self.crossOriginIsolated && !forceOne ? Math.max(1, Math.min(4, navigator.hardwareConcurrency || 1)) : 1;
env.backends.onnx.wasm.numThreads = THREADS;

let asr = null;

async function load() {
  if (asr) return asr;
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
    postMessage({ type: 'error', message: String(err?.message || err), threads: THREADS });
  }
};
