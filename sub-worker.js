// Сөзді тану бөлек ағында жүреді, сондықтан редактор қатып қалмайды.
// Модель осы сайттың өзінен жүктеледі, дыбыс еш жерге жіберілмейді.

// Тану кітапханасы ресми CDN-нен алынады: нұсқасы бекітілген, мазмұны бақылау сомасымен тексеріледі.
// Safari оны тікелей import етуге рұқсат бермейді (COEP), сондықтан мәтінін жүктеп, өзіміз қосамыз.
const LIB = 'https://cdn.jsdelivr.net/npm/@huggingface/transformers@4.3.2/dist/transformers.min.js';
const LIB_SHA256 = '8b5a3171f8876bab2b1820a7d65eb87628e3d30bb5ea85b9dd398e76eb34decb';
const LIB_CACHE = 'transformers-cache';

const MODEL = 'whisper-base-kk-w'; // сөздің уақытын да беретін нұсқа
const OLD_MODELS = ['/models/whisper-base-kk/'];
// Үлкен файлдар: тегін хостинг бір қосылымға баяу береді, сондықтан бөліктеп, қатар тартамыз.
const BIG = [
  ['onnx/encoder_model_quantized.onnx', 23143369],
  ['onnx/decoder_model_merged_quantized.onnx', 52751787],
  ['../../vendor/ort/ort-wasm-simd-threaded.wasm', 14264838],
];
const PART = 4 << 20;
const LANES = 6;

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

async function getPart(url, a, b) {
  for (let attempt = 0; ; attempt++) {
    try {
      const res = await fetch(url, { headers: { Range: `bytes=${a}-${b}` }, cache: 'no-store' });
      if (res.status === 200) {
        // Сервер бөліктеп бермейді: қайталамаймыз, файлды кітапхана әдеттегі жолмен алады.
        res.body?.cancel?.().catch(() => {});
        throw Object.assign(new Error('range 200'), { final: true });
      }
      if (res.status !== 206) throw new Error('range ' + res.status);
      const buf = await res.arrayBuffer();
      if (buf.byteLength !== b - a + 1) throw new Error('range size');
      return buf;
    } catch (e) {
      if (e.final || attempt >= 2) throw e;
      await new Promise((r) => setTimeout(r, 600 * (attempt + 1)));
    }
  }
}

// Үлкен файлдарды алдын ала сақтап қояды: кітапхана оларды кейін жадтан бірден табады.
// Бірдеңе дұрыс болмаса, үндемей шығамыз: кітапхана файлды өзі әдеттегі жолмен жүктейді.
let slow = false; // алдын ала сақтау іске аспады: файлды кітапхана өзі жүктейді
async function prefetch() {
  let cache;
  try { cache = await caches.open(LIB_CACHE); } catch { slow = true; return; }
  for (const key of await cache.keys().catch(() => [])) {
    if (OLD_MODELS.some((m) => key.url.includes(m))) cache.delete(key).catch(() => {});
  }
  const total = BIG.reduce((a, f) => a + f[1], 0);
  const mb = (n) => Math.round(n / 1e6);
  let done = 0;
  // net: шынымен интернеттен жүктеліп жатыр ма, әлде телефонда сақтаулы тұрғаны ашылып жатыр ма.
  const report = (net) => postMessage({ type: 'load', p: Math.min(0.99, done / total), net, mb: mb(done), of: mb(total) });
  const have = [];
  for (const [rel] of BIG) have.push(!!(await cache.match(here(`models/${MODEL}/${rel}`)).catch(() => null)));
  postMessage({ type: 'store', had: have.every(Boolean) });
  for (const [i, [rel, size]] of BIG.entries()) {
    const url = here(`models/${MODEL}/${rel}`);
    if (have[i]) { done += size; report(false); continue; }
    const before = done;
    try {
      const n = Math.ceil(size / PART);
      const parts = new Array(n);
      let next = 0;
      await Promise.all(Array.from({ length: Math.min(LANES, n) }, async () => {
        while (next < n) {
          const i = next++;
          const a = i * PART;
          const b = Math.min(size, a + PART) - 1;
          parts[i] = await getPart(url, a, b);
          done += b - a + 1;
          report(true);
        }
      }));
      const type = rel.endsWith('.wasm') ? 'application/wasm' : 'application/octet-stream';
      await cache.put(url, new Response(new Blob(parts, { type }), { headers: { 'Content-Type': type, 'Content-Length': String(size) } }));
    } catch (e) {
      console.warn('prefetch', rel, String(e?.message || e));
      done = before + size;
      slow = true;
    }
  }
}

async function load() {
  if (asr) return asr;
  const { pipeline } = await lib();
  stage = 'model';
  await prefetch();
  const seen = {};
  asr = await pipeline('automatic-speech-recognition', MODEL, {
    dtype: 'q8', device: 'wasm',
    progress_callback: !slow ? undefined : (x) => {
      if (x.status !== 'progress' || !/\.onnx$/.test(x.file || '')) return;
      seen[x.file] = x.loaded;
      const got = Object.values(seen).reduce((a, n) => a + n, 0);
      postMessage({ type: 'load', p: Math.min(0.99, got / 76e6), net: true, mb: Math.round(got / 1e6), of: 76 });
    },
  });
  postMessage({ type: 'load', p: 1 });
  return asr;
}

// Әр қадамда модель таңдаған токеннің ықтималдығын жазып отырады: сөздің сенімділігі содан шығады.
let Probe = null;
function probeFor(mod) {
  Probe = Probe || class extends mod.LogitsProcessor {
    constructor() { super(); this.p = []; }
    _call(ids, logits) {
      const row = logits.data;
      let m = -Infinity, sum = 0;
      for (let i = 0; i < row.length; i++) if (row[i] > m) m = row[i];
      for (let i = 0; i < row.length; i++) sum += Math.exp(row[i] - m);
      this.p.push(1 / sum); // ең ықтимал токеннің үлесі: модель соны таңдайды
      return logits;
    }
  };
  const probe = new Probe();
  const list = new mod.LogitsProcessorList();
  list.push(probe);
  return { probe, list };
}
// Сөздің сенімділігі: оны құраған токендердің ең әлсізі. Сөздерге бөлу кітапхананікімен бірдей шықса ғана қойылады.
function addTrust(model, words, seq, skip, eos, steps) {
  const off = seq.length - steps.length;
  const groups = [];
  for (let i = skip; i < seq.length; i++) {
    const id = Number(seq[i]);
    if (id >= eos) continue;
    const p = steps[i - off] ?? 1;
    if (!groups.length || model.tokenizer.decode([id]).startsWith(' ')) groups.push(p);
    else groups[groups.length - 1] = Math.min(groups[groups.length - 1], p);
  }
  if (groups.length === words.length) words.forEach((w, i) => { w.p = Math.round(groups[i] * 1000) / 1000; });
}

// Бір бөлікті таниды. Мүмкін болса, әр сөздің уақытын да алады: сонда субтитр сөзбен дәл келеді.
let stamps = true;
let trustOk = true;
async function recognise(model, audio) {
  if (stamps) {
    try {
      const fe = model.processor.feature_extractor.config;
      const { input_features } = await model.processor(audio);
      const trust = trustOk ? await lib().then(probeFor).catch(() => null) : null;
      const d = await model.model.generate({
        ...(trust ? { logits_processor: trust.list } : {}),
        inputs: input_features, language: 'kazakh', task: 'transcribe', max_new_tokens: 200,
        return_token_timestamps: true, num_frames: Math.floor(audio.length / fe.hop_length),
      });
      const seq = d.sequences.tolist()[0];
      const eos = Number(model.model.generation_config.eos_token_id);
      const skip = Math.max(0, seq.findIndex((t) => Number(t) < eos));
      const [text, extra] = model.tokenizer._decode_asr([{
        tokens: seq.slice(skip),
        token_timestamps: d.token_timestamps.tolist()[0].slice(skip),
        stride: [audio.length / 16000, 0, 0],
      }], { time_precision: 0.02, return_timestamps: 'word', force_full_sequences: false });
      const words = (extra?.chunks || []).map((c) => ({ text: c.text, start: c.timestamp[0], end: c.timestamp[1] }));
      if (trust) addTrust(model, words, seq, skip, eos, trust.probe.p);
      return { text: text || '', words };
    } catch (e) {
      // Сенімділік есебі кедергі болса, алдымен онсыз қайталаймыз: сөз уақыты бірге жоғалмасын.
      if (trustOk) {
        trustOk = false;
        postMessage({ type: 'note', message: 'trust: ' + String(e?.message || e) });
        return recognise(model, audio);
      }
      // Уақыт алу іске аспаса, тек мәтінмен жалғастырамыз: уақытты қосымша өзі шамалайды.
      stamps = false;
      postMessage({ type: 'note', message: 'stamps: ' + String(e?.message || e) });
    }
  }
  const out = await model(audio, { language: 'kazakh', task: 'transcribe', max_new_tokens: 200 });
  return { text: out.text || '', words: null };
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
      let out = { text: '', words: null };
      if (b - a > m.sr * 0.2) out = await recognise(model, m.pcm.subarray(a, b));
      postMessage({ type: 'chunk', i, text: out.text, words: out.words });
    }
    postMessage({ type: 'done' });
  } catch (err) {
    asr = null;
    postMessage({ type: 'error', message: String(err?.message || err), stage, threads: THREADS });
  }
};
