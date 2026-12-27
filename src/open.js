// Видеоны ашу мен қосу: файлды оқу, дауысты талдау, қайталауды табу (openFile, addFile).
import { ALL_FORMATS, AudioSampleSink, BlobSource, Input } from '../vendor/mediabunny.min.js';
import { t } from '../i18n.js';
import { analyzeLevels, DB_MIN, HOP } from '../detect.js';
import { analyzeRetakes, SR } from '../retake.js';
import { $, fail, S, show, toast } from './core.js';
import { addSource, newProject } from './clips.js';
import { resegment, startEditor } from './editor.js';
import { seek, v } from './play.js';
import { buildThumbs } from './thumbs.js';
import { commit } from './history.js';

// ---------- 1. Видеоны ашу, дауысты талдау ----------

let nextSrc = 1;

// Бір видеоны оқып, талдап береді: ұзақтығы, дыбыс деңгейі, қайталаулар. Ашуға да, қосуға да ортақ.
async function readSource(file, onProgress) {
  let input;
  try {
    input = new Input({ source: new BlobSource(file), formats: ALL_FORMATS });
    const vt = await input.getPrimaryVideoTrack();
    const at = await input.getPrimaryAudioTrack();
    if (!vt) throw new UserError(t('err.novideo'));
    // Дыбысы жоқ (не дыбысын осы браузер оқи алмайтын) видео да ашылады: пауза ізделмейді, сақтағанда оның тұсы тыныш болады.
    const silent = !at || !(await at.canDecode());
    const duration = await input.computeDuration();
    const { db, pcm } = silent
      ? { db: new Float32Array(Math.max(1, Math.ceil(duration / HOP))).fill(DB_MIN), pcm: new Float32Array(Math.ceil(duration * SR)) }
      : await readEnvelope(at, duration, onProgress);
    const levels = analyzeLevels(db);
    let retakes = [];
    try {
      retakes = analyzeRetakes(pcm, db, HOP, duration, levels).retakes;
    } catch (e) {
      console.error(e);
    }
    return {
      id: nextSrc++, file, name: file.name || t('video'), url: URL.createObjectURL(file),
      duration, width: vt.displayWidth, height: vt.displayHeight, db, pcm, levels, retakes,
      sampleRate: silent ? 48000 : at.sampleRate, channels: silent ? 2 : at.numberOfChannels, silent, lostAudio: silent && !!at,
      canDecode: await vt.canDecode(), thumbs: [], thumbNext: 0,
    };
  } finally {
    input?.dispose?.();
  }
}

export async function openFile(file) {
  $('home-err').hidden = true;
  if (!file) return;
  show('busy');
  setBar('busy', 0);
  try {
    const src = await readSource(file, (p) => setBar('busy', p));
    for (const old of S.srcs) URL.revokeObjectURL(old.url);
    S.name = src.name;
    S.width = src.width;
    S.height = src.height;
    S.canDecodeVideo = src.canDecode;
    newProject(src);
    startEditor();
    if (src.silent) toast(t(src.lostAudio ? 'open.lost' : 'open.silent'));
  } catch (e) {
    console.error(e);
    show('home');
    fail($('home-err'), e instanceof UserError ? e.message : t('err.open'));
  } finally {
    $('file').value = '';
  }
}

// Сақталған жобаны ашады (projects.js): видеоларын қайта оқиды, сосын apply(map) монтаждың күйін орнына қояды.
// files: [{ id (сақталған кездегі нөмірі), blob }]. map: сол нөмір → жаңа нөмір.
export async function openSaved(files, apply) {
  $('home-err').hidden = true;
  show('busy');
  setBar('busy', 0);
  try {
    const map = {}, srcs = [];
    for (let i = 0; i < files.length; i++) {
      const src = await readSource(files[i].blob, (p) => setBar('busy', (i + p) / files.length));
      map[files[i].id] = src.id;
      srcs.push(src);
    }
    for (const old of S.srcs) URL.revokeObjectURL(old.url);
    S.name = srcs[0].name;
    S.width = srcs[0].width;
    S.height = srcs[0].height;
    S.canDecodeVideo = srcs.every((x) => x.canDecode);
    newProject(srcs[0]);
    for (const src of srcs.slice(1)) addSource(src);
    startEditor();
    await apply(map);
    buildThumbs();
    return true;
  } catch (e) {
    console.error(e);
    show('home');
    fail($('home-err'), e instanceof UserError ? e.message : t('err.open'));
    return false;
  }
}

// Редактор ашық тұрғанда тағы бір видео қосады: таймлайнның соңына жалғанады.
export async function addFile(file) {
  if (!file) return;
  v.pause();
  show('busy');
  setBar('busy', 0);
  try {
    const src = await readSource(file, (p) => setBar('busy', p));
    S.canDecodeVideo = S.canDecodeVideo && src.canDecode;
    const at = addSource(src);
    show('editor');
    resegment();
    seek(at + 0.001);
    buildThumbs();
    commit();
    if (src.silent) toast(t(src.lostAudio ? 'open.lost' : 'open.silent'));
  } catch (e) {
    console.error(e);
    show('editor');
    toast(e instanceof UserError ? e.message : t('err.open'));
  } finally {
    $('file2').value = '';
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
