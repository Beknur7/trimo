// Видеоны ашу: файлды оқу, дауысты талдау, пауза мен қайталауды табу.
import { ALL_FORMATS, AudioSampleSink, BlobSource, Input } from '../vendor/mediabunny.min.js';
import { t } from '../i18n.js';
import { analyzeLevels, DB_MIN, HOP } from '../detect.js';
import { analyzeRetakes, SR } from '../retake.js';
import { $, fail, S, show } from './core.js';
import { startEditor } from './editor.js';

// ---------- 1. Видеоны ашу, дауысты талдау ----------

export async function openFile(file) {
  $('home-err').hidden = true;
  if (!file) return;
  show('busy');
  setBar('busy', 0);
  let input;
  try {
    input = new Input({ source: new BlobSource(file), formats: ALL_FORMATS });
    const vt = await input.getPrimaryVideoTrack();
    const at = await input.getPrimaryAudioTrack();
    if (!vt) throw new UserError(t('err.novideo'));
    if (!at) throw new UserError(t('err.noaudio'));
    if (!(await at.canDecode())) throw new UserError(t('err.audiofmt'));

    const duration = await input.computeDuration();
    const { db, pcm } = await readEnvelope(at, duration, (p) => setBar('busy', p));

    if (S.url) URL.revokeObjectURL(S.url);
    S.file = file;
    S.name = file.name || t('video');
    S.url = URL.createObjectURL(file);
    S.duration = duration;
    S.width = vt.displayWidth;
    S.height = vt.displayHeight;
    S.db = db;
    S.pcm = pcm;
    S.levels = analyzeLevels(db);
    S.retakes = [];
    try {
      S.retakes = analyzeRetakes(pcm, db, HOP, duration, S.levels).retakes.map((r) => ({ ...r, kind: 'retake', on: true }));
    } catch (e) {
      console.error(e);
    }
    S.canDecodeVideo = await vt.canDecode();
    startEditor();
  } catch (e) {
    console.error(e);
    show('home');
    fail($('home-err'), e instanceof UserError ? e.message : t('err.open'));
  } finally {
    input?.dispose?.();
    $('file').value = '';
  }
}

export class UserError extends Error {}

export function setBar(which, p) {
  const pct = Math.round(Math.min(1, Math.max(0, p)) * 100);
  $(which === 'busy' ? 'busy-bar' : 'ex-bar').style.width = pct + '%';
  $(which === 'busy' ? 'busy-n' : 'ex-n').textContent = pct + '%';
}

// Бір өткенде екі нәрсе жинайды: әр 10 мс терезенің деңгейі (дБ) және
// қайталауды іздеуге арналған 16 кГц моно дыбыс.
async function readEnvelope(audioTrack, duration, onProgress) {
  const n = Math.max(1, Math.ceil(duration / HOP));
  const sum = new Float64Array(n);
  const cnt = new Uint32Array(n);
  const pcm = new Float32Array(Math.ceil(duration * SR) + SR);
  const sink = new AudioSampleSink(audioTrack);
  let buf = new Float32Array(0);
  let mono = new Float32Array(0);
  let pos = -1, acc = 0, accN = 0, phase = 0;
  let lastUi = 0;
  for await (const sample of sink.samples()) {
    const frames = sample.numberOfFrames;
    const ch = sample.numberOfChannels;
    const sr = sample.sampleRate;
    const hopFrames = sr * HOP;
    const base = sample.timestamp * sr;
    if (buf.length < frames) { buf = new Float32Array(frames); mono = new Float32Array(frames); }
    mono.fill(0, 0, frames);
    for (let c = 0; c < ch; c++) {
      sample.copyTo(buf, { planeIndex: c, format: 'f32-planar' });
      for (let i = 0; i < frames; i++) {
        const x = buf[i];
        mono[i] += x / ch;
        const k = Math.floor((base + i) / hopFrames);
        if (k < 0 || k >= n) continue;
        sum[k] += x * x;
        if (c === 0) cnt[k]++;
      }
    }
    if (pos < 0) pos = Math.max(0, Math.round(sample.timestamp * SR));
    for (let i = 0; i < frames; i++) {
      acc += mono[i]; accN++; phase += SR;
      if (phase >= sr) {
        if (pos < pcm.length) pcm[pos++] = acc / accN;
        acc = 0; accN = 0; phase -= sr;
      }
    }
    const ts = sample.timestamp;
    sample.close();
    const now = performance.now();
    if (now - lastUi > 120) {
      lastUi = now;
      onProgress(ts / duration);
      await new Promise((r) => setTimeout(r));
    }
  }
  onProgress(1);
  const db = new Float32Array(n);
  const ch = audioTrack.numberOfChannels || 1;
  for (let i = 0; i < n; i++) {
    const mean = cnt[i] ? sum[i] / (cnt[i] * ch) : 0;
    db[i] = Math.max(DB_MIN, 10 * Math.log10(mean + 1e-10));
  }
  return { db, pcm: pcm.subarray(0, Math.max(0, pos)) };
}
