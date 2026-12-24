import {
  Input, Output, ALL_FORMATS, BlobSource, BufferTarget, Mp4OutputFormat,
  VideoSampleSink, AudioSampleSink, CanvasSource, AudioSampleSource, AudioSample,
  QUALITY_HIGH, canEncodeVideo, getFirstEncodableVideoCodec, getFirstEncodableAudioCodec,
} from './vendor/mediabunny.min.js';
import { HOP, DB_MIN, analyzeLevels, findCuts, keptSegments } from './detect.js';
import { SR, analyzeRetakes, phrases } from './retake.js';
import { makeChunks, alignWords, stampWords, makeLines } from './subs.js';
import { t, getLang, setLang, onLang } from './i18n.js';
import { FONTS, COLORS, STYLES, TEMPLATES, LOOK_RESET, SIZE_MIN, SIZE_MAX, family, loadFont, loadAllFonts, drawTexts } from './text.js';

const $ = (id) => document.getElementById(id);
const APP_V = '13';
const PPS = 56;   // таймлайн масштабы: 1 секунд = 56 px
// Таймлайнның қабаттары (жоғарыдан төмен): уақыт белгілері, мәтін жолағы, субтитр жолағы, кадрлар, дауыс толқыны.
const TL = { ruler: 16, lane: 22, thumb: 44, wave: 22 };
const Y_LANE = TL.ruler;
const Y_CLIP = Y_LANE + TL.lane * 2 + 4;
const Y_WAVE = Y_CLIP + TL.thumb;
const TLH = Y_WAVE + TL.wave + 6; // 136 px, styles.css-тегі .tlw биіктігімен бірдей
const FADE = 0.004; // кескен жерде шертпе болмас үшін дыбысты 4 мс-те өшіріп-қосамыз

const S = {
  file: null, url: null, name: '',
  duration: 0, width: 0, height: 0,
  db: null, levels: null,
  cuts: [], pauses: [], retakes: [], useRetakes: true, strength: 0.5,
  outSize: null, abort: null, resultUrl: null,
  texts: [], sel: null, nextId: 1,
  layer: [], marks: [], piece: null, // қолмен жасалған өзгерістер қабаты, бөлу белгілері, таңдалған бөлік
  tab: null,   // ашық құрал: null (құралдар тізімі), 'cut', 'text', 'sub'
  sheet: null, // астыдан шыққан парақ: null, 'style', 'write'
  pcm: null, subBusy: false, subJob: null, subSel: null,
  subs: {
    lines: [], words: null, edited: false,
    style: { font: 'jostkz', size: 0.063, color: '#FFFFFF', style: 'shadow', track: -0.035, edge: true, upper: false, bg: null, tpl: 'top', x: 0.5, y: 0.724 },
  },
};

let v = $('v');    // көрініп, ойнап тұрған ойнатқыш
let vb = $('v2'); // күтіп тұрған екіншісі: келесі кесіндінің соңында дайын тұрады
const tl = $('tl');
const tlIn = $('tl-in');
const canvas = $('tlc');
const ctx = canvas.getContext('2d');

// ---------- көмекші ----------

function show(id) {
  for (const s of document.querySelectorAll('.screen')) s.classList.toggle('is-on', s.id === id);
}
function fmt(t) {
  t = Math.max(0, t);
  const m = Math.floor(t / 60);
  const s = Math.floor(t % 60);
  return m + ':' + String(s).padStart(2, '0');
}
const tr = t; // fmtSec ішінде t уақытты білдіреді, сондықтан аударма функциясының екінші аты керек
function fmtSec(t) {
  return t.toFixed(1).replace('.', getLang() === 'en' ? '.' : ',') + ' ' + tr('sec');
}
function fmtSize(bytes) {
  return (bytes / 1048576).toFixed(1).replace('.', getLang() === 'en' ? '.' : ',') + ' ' + t('mb');
}
function even(n) { return Math.max(2, Math.round(n / 2) * 2); }
function activeCuts() { return S.cuts.filter((c) => c.on); }
function cutAt(t) {
  for (const c of S.cuts) if (c.on && t >= c.start && t < c.end) return c;
  return null;
}
function outTime(t) {
  let cut = 0;
  for (const c of S.cuts) {
    if (!c.on) continue;
    if (t >= c.end) cut += c.end - c.start;
    else if (t > c.start) cut += t - c.start;
  }
  return t - cut;
}
function outDuration() {
  return S.duration - activeCuts().reduce((a, c) => a + c.end - c.start, 0);
}
function fail(el, msg) { el.textContent = msg; el.hidden = false; }

// ---------- 1. Видеоны ашу, дауысты талдау ----------

async function openFile(file) {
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

class UserError extends Error {}

function setBar(which, p) {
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

// ---------- 2. Редактор ----------

function startEditor() {
  $('res').textContent = Math.min(S.width, S.height) ? Math.min(S.width, S.height) + 'p' : '';
  S.layer = [];
  S.marks = [];
  S.piece = null;
  for (const el of [v, vb]) { el.src = S.url; el.load(); }
  primed = false;
  standbyAt = -2;
  S.strength = Number($('strength').value) / 100;
  S.useRetakes = true;
  $('retakes').checked = true;
  $('rt-row').hidden = !S.retakes.length;
  S.texts = [];
  S.sel = null;
  stopSubs();
  S.subs.lines = [];
  S.subs.words = null;
  S.subs.edited = false;
  S.subSel = null;
  $('sb-err').hidden = true;
  $('sb-hint').hidden = false;
  S.tab = null;
  S.sheet = null;
  scrub = 0;
  recut();
  show('editor');
  readColors();
  layoutTimeline();
  tl.scrollLeft = 0;
  lastProg = 0;
  refreshUi();
  setPlaying(false);
  buildThumbs();
  histReset();
}

function recut() {
  S.pauses = findCuts(S.db, S.duration, S.strength, S.levels).map((c) => ({ ...c, kind: 'pause', on: true }));
  rebuild();
}

// Қолмен жасалған өзгерістер қабаты: әр кесіндінің cut мәні true болса сол жер кесіледі,
// false болса автоматты кесінді (пауза, қайталау) сол жерде күшін жояды. Кесінділер қабаттаспайды.
// cut = null берілсе, сол аралық тазаланып, автоматты күйіне қайтады.
function paint(a, b, cut) {
  if (b - a < 1e-4) return;
  const out = [];
  for (const k of S.layer) {
    if (k.end <= a || k.start >= b) { out.push(k); continue; }
    if (k.start < a) out.push({ start: k.start, end: a, cut: k.cut });
    if (k.end > b) out.push({ start: b, end: k.end, cut: k.cut });
  }
  if (cut !== null) out.push({ start: a, end: b, cut });
  out.sort((x, y) => x.start - y.start);
  S.layer = [];
  for (const k of out) {
    const p = S.layer[S.layer.length - 1];
    if (p && p.cut === k.cut && k.start - p.end < 1e-4) p.end = k.end;
    else S.layer.push({ ...k });
  }
}

// Пауза мен қайталауды бір тізімге жинайды. Қосулы қайталаудың ішіне түскен пауза бөлек көрсетілмейді.
// Қолмен өзгертілген жерде автоматты кесінді тесіледі, оның орнына қабаттағы шешім жүреді.
function rebuild() {
  const rt = S.useRetakes ? S.retakes : [];
  const live = rt.filter((r) => r.on);
  const ps = S.pauses.filter((p) => !live.some((r) => p.start < r.end && p.end > r.start));
  const cuts = [];
  for (const c of [...ps, ...rt]) {
    let parts = [[c.start, c.end]];
    for (const k of S.layer) {
      parts = parts.flatMap(([a, b]) => (k.end <= a || k.start >= b
        ? [[a, b]]
        : [[a, Math.min(b, k.start)], [Math.max(a, k.end), b]].filter(([x, y]) => y - x > 0.02)));
    }
    if (parts.length === 1 && parts[0][0] === c.start && parts[0][1] === c.end) cuts.push(c);
    else for (const [a, b] of parts) cuts.push({ start: a, end: b, kind: c.kind, on: c.on, src: c });
  }
  for (const k of S.layer) if (k.cut) cuts.push({ start: k.start, end: k.end, kind: 'manual', on: true });
  S.cuts = cuts.sort((a, b) => a.start - b.start);
  refreshStats();
  // Кесінділер өзгерсе, таңдалған бөліктің шеті де өзгеруі мүмкін.
  if (S.piece) {
    S.piece = pieceAt((S.piece.start + S.piece.end) / 2);
    if (!S.piece && S.tab === 'clip') S.tab = null;
    refreshUi();
  }
}

// Кесіндіні қайтару не қайта кесу. Қолмен кесілген жер қайтарылғанда автоматты күйіне оралады.
function toggleCut(c) {
  if (c.kind === 'manual') paint(c.start, c.end, null);
  else { const p = c.src || c; p.on = !p.on; }
  rebuild();
}

function refreshStats() {
  const on = activeCuts();
  const saved = on.reduce((a, c) => a + c.end - c.start, 0);
  const count = (kind) => on.filter((c) => c.kind === kind).length;
  const parts = [];
  for (const [kind, key] of [['pause', 'stat.pause'], ['retake', 'stat.retake'], ['manual', 'stat.manual']]) {
    const n = count(kind);
    if (n) parts.push(t(key, { n }));
  }
  let stat = on.length ? `${parts.join(', ')} · ${fmtSec(saved)}` : t('stat.none');
  if (!S.cuts.length) stat = S.levels.range < 10 ? t('stat.flat') : t('stat.nopause');
  $('stat').textContent = stat;
  $('t-old').textContent = on.length ? fmt(S.duration) : '';
  $('t-new').textContent = fmt(outDuration());
  $('rt-n').textContent = S.retakes.length ? `(${S.retakes.length})` : '';
}

// ---------- Уақыт: сызық ортада тұрады, таймлайн астынан жылжиды ----------

let scrub = 0;        // сызық астындағы сәт, секунд
let lastProg = -1;    // соңғы рет өзіміз қойған айналдыру орны
let userScrollAt = 0; // адам соңғы рет таймлайнды жылжытқан уақыт
let tlHeld = false;
const now = () => scrub;

function pushSeek() {
  if (v.seeking) return;
  if (Math.abs((v.currentTime || 0) - scrub) > 0.02) {
    try { v.currentTime = scrub; } catch { /* видео әлі дайын емес */ }
  }
}

function seek(t) {
  scrub = clamp(t, 0, S.duration);
  pushSeek();
}

function setPlaying(on) {
  $('play').classList.toggle('is-playing', on);
  $('play').setAttribute('aria-label', t(on ? 'pause' : 'play'));
}

// ---------- Кесілген жерде кідірмей ойнату ----------
// Бір ойнатқышпен кесіндіден аттап өткенде телефон жаңа жерді іздеп, видео бір сәт тоқтап қалады.
// Сондықтан екінші ойнатқыш келесі кесіндінің соңында алдын ала дайын тұрады, жеткенде соған ауысамыз.

let primed = false;
let standbyAt = -2; // күтіп тұрған ойнатқыш қойылған сәт; -1: керек емес, -2: қайта есептеу керек
let swapOk = true;

// Кесіндіден кейін қай сәтке түсеміз. Кесінділер жалғасып тұрса, бәрінен бірден өтеміз.
function landing(c) {
  let to = c.end + 0.001;
  for (let k = cutAt(to); k && k.end + 0.001 > to; k = cutAt(to)) to = k.end + 0.001;
  return to;
}

// Телефон дыбысты видеоны тек саусақ басылған сәтте бастауға рұқсат береді.
// Сол сәтте екінші ойнатқышты да бір рет қозғап аламыз, кейін өзіміз қоса аламыз.
function prime() {
  if (primed) return;
  primed = true;
  const b = vb;
  b.muted = true;
  let p;
  try { p = b.play(); } catch { /* рұқсат жоқ: ескі тәсілмен қаламыз */ }
  const done = () => { if (b !== v) b.pause(); b.muted = false; standbyAt = -2; };
  if (p && p.then) p.then(done, () => { b.muted = false; });
  else done();
}

function prep() {
  let at = -1;
  if (swapOk) {
    const c = activeCuts().find((k) => k.end > scrub + 0.02);
    if (c) at = landing(c);
    if (at >= S.duration - 0.05) at = -1;
  }
  if (at === standbyAt) return;
  standbyAt = at;
  if (at >= 0) { try { vb.currentTime = at; } catch { /* видео әлі дайын емес */ } }
}

function swapTo(to) {
  const a = v, b = vb;
  if (!swapOk || Math.abs(standbyAt - to) > 0.01 || b.seeking || b.readyState < 2 || Math.abs(b.currentTime - to) > 0.06) return false;
  v = b;
  vb = a;
  let p;
  try { p = b.play(); } catch { p = Promise.reject(); }
  a.pause();
  b.classList.add('is-on');
  a.classList.remove('is-on');
  scrub = to;
  standbyAt = -2;
  // Браузер екіншісін қосуға рұқсат бермесе, біріншісіне қайтып, бұдан былай ескі тәсілмен аттаймыз.
  p?.catch?.(() => {
    swapOk = false;
    if (v !== b) return;
    v = a;
    vb = b;
    a.classList.add('is-on');
    b.classList.remove('is-on');
    a.currentTime = to;
    a.play().catch(() => {});
  });
  return true;
}

function togglePlay() {
  if (v.paused) {
    const kept = keptSegments(activeCuts(), S.duration);
    if (!kept.length) return;
    const last = kept[kept.length - 1].end;
    if (scrub >= last - 0.05) scrub = kept[0].start;
    if (Math.abs((v.currentTime || 0) - scrub) > 0.02) v.currentTime = scrub;
    prime();
    v.play().catch(() => {});
  } else {
    v.pause();
  }
}

let pillCut = null;
let pillOn = null;

// Алдын ала көру: түпнұсқа видео ойнайды, кесілген жерге жеткенде аттап өтеді.
function tick() {
  if ($('editor').classList.contains('is-on')) {
    if (!v.paused && !v.seeking) {
      const t = v.currentTime;
      const c = cutAt(t);
      if (c) {
        const to = landing(c);
        if (to >= S.duration - 0.05) { v.pause(); scrub = c.start; v.currentTime = c.start; }
        else if (!swapTo(to)) v.currentTime = to;
      } else {
        scrub = t;
      }
    }
    if (!vb.seeking) prep();
    const want = scrub * PPS;
    if (!tlHeld && performance.now() - userScrollAt > 160 && Math.abs(tl.scrollLeft - want) > 0.6) {
      tl.scrollLeft = want;
      lastProg = tl.scrollLeft;
    }
    $('t-now').textContent = fmt(outTime(scrub));

    const c = S.cuts.find((k) => scrub >= k.start && scrub < k.end) || null;
    if (c !== pillCut || (c && c.on !== pillOn)) {
      pillCut = c;
      pillOn = c ? c.on : null;
      $('cut-tog').hidden = !c;
      if (c) $('cut-tog').textContent = t(c.on ? 'restore' : 'cut');
    }

    if (S.tab === 'sub' && S.subs.lines.length && !selDrag && document.activeElement !== $('wr-input')) {
      const l = curLine();
      if (l && l.id !== S.subSel) {
        S.subSel = l.id;
        placeSel();
        if (S.sheet === 'write') fillWrite();
      }
    }
    draw();
    drawOverlay();
  }
  requestAnimationFrame(tick);
}

// ---------- Таймлайн ----------

const C = {};
const UI_FONT = 'Inter, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
let hatch = null;
let hatch2 = null;
let padW = 0;
function stripes(color) {
  const p = document.createElement('canvas');
  p.width = p.height = 8;
  const g = p.getContext('2d');
  g.strokeStyle = color;
  g.globalAlpha = 0.7;
  g.lineWidth = 1.4;
  g.beginPath();
  g.moveTo(-2, 10); g.lineTo(10, -2);
  g.moveTo(-6, 6); g.lineTo(6, -6);
  g.moveTo(2, 14); g.lineTo(14, 2);
  g.stroke();
  return ctx.createPattern(p, 'repeat');
}

function readColors() {
  const cs = getComputedStyle(document.documentElement);
  for (const k of ['bg', 'surface', 'stage', 'ink', 'ink2', 'line', 'accent', 'accent-soft', 'retake', 'retake-soft', 'bar', 'bar-ink', 'sub', 'sub-ink']) C[k] = cs.getPropertyValue('--' + k).trim();
  hatch = stripes(C.accent);
  hatch2 = stripes(C.retake);
}

function layoutTimeline() {
  padW = tl.clientWidth / 2;
  tlIn.style.width = Math.ceil(S.duration * PPS + tl.clientWidth) + 'px';
  placeSel();
}

// Кадр суреттері: видеодан әр бірнеше секунд сайын бір кішкентай сурет аламыз.
let thumbs = [];
let thumbStep = 2;
let thumbJob = null;
async function buildThumbs() {
  const job = thumbJob = {};
  thumbs = [];
  if (!S.canDecodeVideo) return;
  thumbStep = Math.max((TL.thumb / PPS) * 2, S.duration / 60);
  const n = Math.max(1, Math.ceil(S.duration / thumbStep));
  let input;
  try {
    input = new Input({ source: new BlobSource(S.file), formats: ALL_FORMATS });
    const vt = await input.getPrimaryVideoTrack();
    const sink = new VideoSampleSink(vt);
    for (let i = 0; i < n; i++) {
      while (S.abort && thumbJob === job) await new Promise((r) => setTimeout(r, 400)); // сақтау жүріп жатса, кедергі жасамаймыз
      if (thumbJob !== job) break;
      const sample = await sink.getSample(Math.min(Math.max(0, S.duration - 0.05), i * thumbStep + 0.05));
      if (!sample) continue;
      const c = document.createElement('canvas');
      c.width = c.height = 96;
      sample.drawWithFit(c.getContext('2d'), { fit: 'cover' });
      sample.close();
      if (thumbJob !== job) break;
      thumbs[i] = c;
      await new Promise((r) => setTimeout(r, 0));
    }
  } catch (e) {
    console.error(e);
  } finally {
    input?.dispose?.();
  }
}

function rr(x, y, w, h, r) {
  ctx.beginPath();
  if (ctx.roundRect) ctx.roundRect(x, y, w, h, r); else ctx.rect(x, y, w, h);
}

function draw() {
  if (!S.db) return;
  const w = tl.clientWidth;
  if (!w) return;
  const dpr = Math.min(window.devicePixelRatio || 1, 3);
  if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(TLH * dpr)) {
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(TLH * dpr);
    canvas.style.width = w + 'px';
    canvas.style.height = TLH + 'px';
    layoutTimeline();
  }
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, w, TLH);

  const sx = tl.scrollLeft;
  const t2x = (t) => t * PPS + padW - sx;
  const x0 = Math.max(0, t2x(0));
  const x1 = Math.min(w, t2x(S.duration));
  if (x1 <= x0) return;

  // Уақыт белгілері.
  ctx.fillStyle = C.ink2;
  ctx.font = '500 9.5px ' + UI_FONT;
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'center';
  const s0 = Math.max(0, Math.floor((sx - padW) / PPS));
  const s1 = Math.min(Math.floor(S.duration), Math.ceil((sx - padW + w) / PPS));
  for (let s = s0; s <= s1; s++) {
    const x = t2x(s);
    if (s % 2 === 0) ctx.fillText(fmt(s), x, TL.ruler / 2);
    else { ctx.globalAlpha = 0.5; ctx.beginPath(); ctx.arc(x, TL.ruler / 2, 1.2, 0, Math.PI * 2); ctx.fill(); ctx.globalAlpha = 1; }
  }
  ctx.textAlign = 'left';

  // Мәтін мен субтитр жолақтары.
  ctx.font = '600 10.5px ' + UI_FONT;
  const bh = TL.lane - 3;
  ['text', 'sub'].forEach((kind, li) => {
    const y = Y_LANE + li * TL.lane + 1;
    const list = kind === 'sub' ? S.subs.lines : S.texts;
    ctx.globalAlpha = 0.4;
    ctx.fillStyle = C.line;
    rr(x0, y, x1 - x0, bh, 5);
    ctx.fill();
    ctx.globalAlpha = 1;
    if (!list.length) {
      ctx.fillStyle = C.ink2;
      ctx.globalAlpha = 0.75;
      ctx.fillText(t(kind === 'sub' ? 'subs' : 'text'), x0 + 8, y + bh / 2 + 0.5);
      ctx.globalAlpha = 1;
      return;
    }
    for (const it of list) {
      const a = t2x(it.start), b = t2x(it.end);
      if (b <= 0 || a >= w) continue;
      const on = kind === 'sub' ? it.id === S.subSel && S.tab === 'sub' : it.id === S.sel && S.tab === 'text';
      const bw = Math.max(6, b - a - (kind === 'sub' ? 1.5 : 0));
      ctx.fillStyle = on ? C['accent-soft'] : kind === 'sub' ? C.sub : C.bar;
      rr(a, y, bw, bh, 5);
      ctx.fill();
      ctx.save();
      ctx.beginPath();
      ctx.rect(a + 4, y, Math.max(0, bw - 8), bh);
      ctx.clip();
      ctx.fillStyle = on ? C.ink : kind === 'sub' ? C['sub-ink'] : C['bar-ink'];
      ctx.fillText(it.text.split('\n')[0], Math.max(a, 0) + 7, y + bh / 2 + 0.5);
      ctx.restore();
    }
  });

  // Видео жолағы: үстінде кадрлар, астында дауыс толқыны.
  const clipH = TL.thumb + TL.wave;
  ctx.save();
  rr(x0, Y_CLIP, x1 - x0, clipH, 8);
  ctx.clip();
  ctx.fillStyle = C.stage;
  ctx.fillRect(x0, Y_CLIP, x1 - x0, TL.thumb);
  if (thumbs.length) {
    const k0 = Math.max(0, Math.floor((sx - padW) / TL.thumb));
    for (let k = k0; ; k++) {
      const xa = k * TL.thumb + padW - sx;
      if (xa >= x1) break;
      const th = thumbs[Math.floor(((k + 0.5) * TL.thumb) / PPS / thumbStep)];
      if (th) ctx.drawImage(th, xa, Y_CLIP, TL.thumb, TL.thumb);
    }
  }
  ctx.fillStyle = C.surface;
  ctx.fillRect(x0, Y_WAVE, x1 - x0, TL.wave);

  const step = 3;
  const lv = S.levels;
  const span = Math.max(12, lv.range);
  const mid = Y_WAVE + TL.wave / 2;
  const g0 = Math.floor((x0 + sx - padW) / step) * step;
  ctx.fillStyle = C.ink;
  for (let gx = g0; gx - sx + padW < x1; gx += step) {
    const x = gx - sx + padW;
    const ta = gx / PPS, tb = (gx + step) / PPS;
    const i0 = Math.max(0, Math.floor(ta / HOP));
    const i1 = Math.min(S.db.length, Math.ceil(tb / HOP));
    let m = DB_MIN;
    for (let i = i0; i < i1; i++) if (S.db[i] > m) m = S.db[i];
    const norm = Math.min(1, Math.max(0, (m - lv.floor) / span));
    const h = 2 + norm * (TL.wave - 6);
    ctx.globalAlpha = 0.8;
    ctx.fillRect(x, mid - h / 2, 2, h);
  }
  ctx.globalAlpha = 1;

  // Кесілетін жерлер.
  for (const c of S.cuts) {
    const a = Math.max(x0, t2x(c.start));
    const b = Math.min(x1, t2x(c.end));
    if (b <= 0 || a >= w || b <= a) continue;
    const rt = c.kind === 'retake';
    if (c.on) {
      ctx.globalAlpha = 0.66;
      ctx.fillStyle = C.bg;
      ctx.fillRect(a, Y_CLIP, b - a, clipH);
      ctx.globalAlpha = 1;
      ctx.fillStyle = rt ? hatch2 : hatch;
      ctx.fillRect(a, Y_CLIP, b - a, clipH);
    } else {
      ctx.strokeStyle = rt ? C.retake : C.accent;
      ctx.lineWidth = 1.5;
      ctx.setLineDash([4, 3]);
      ctx.strokeRect(a + 0.75, Y_CLIP + 0.75, Math.max(1, b - a - 1.5), clipH - 1.5);
      ctx.setLineDash([]);
    }
  }
  // Бөлу белгілері: кадр таспасындағы жіңішке саңылау.
  ctx.fillStyle = C.bg;
  for (const m of S.marks) {
    const x = t2x(m);
    if (x > x0 && x < x1) ctx.fillRect(x - 1, Y_CLIP, 2, clipH);
  }
  ctx.restore();
}

// ---------- Бөлу: видеоны сызық тұрған жерден бөледі, бөлікті таңдап өшіруге болады ----------

// Бөліктердің шеттері: бөлу белгілері мен қосулы кесінділердің басы-соңы.
function bounds() {
  const b = new Set([0, S.duration]);
  for (const m of S.marks) b.add(m);
  for (const c of activeCuts()) { b.add(Math.max(0, c.start)); b.add(Math.min(S.duration, c.end)); }
  return [...b].sort((x, y) => x - y);
}

function pieceAt(time) {
  if (!(time >= 0 && time < S.duration) || cutAt(time)) return null;
  const b = bounds();
  for (let i = 0; i < b.length - 1; i++) if (time >= b[i] && time < b[i + 1]) return { start: b[i], end: b[i + 1] };
  return null;
}

function showPiece(p) {
  S.piece = p;
  S.tab = p ? 'clip' : null;
  S.sheet = null;
  refreshUi();
}

function splitHere() {
  v.pause();
  const time = scrub;
  const p = pieceAt(time);
  // Шетке тым жақын жерден бөлмейміз: одан көзге көрінбейтін қиқым шығады.
  if (p && time - p.start > 0.15 && p.end - time > 0.15) S.marks.push(time);
  // Сызық кесілген жерде тұрса, бөлетін ештеңе жоқ: одан кейінгі бөлікті таңдап береміз.
  const c = cutAt(time);
  showPiece(pieceAt(Math.min(S.duration - 0.01, c ? landing(c) : time + 0.01)));
}

function deletePiece() {
  const p = S.piece;
  if (!p) return;
  paint(p.start, p.end, true);
  S.marks = S.marks.filter((m) => m <= p.start || m >= p.end);
  S.piece = null;
  S.tab = null;
  rebuild();
  refreshUi();
}

// Бөліктің шеті кесілген жермен шектессе, сол кесіндінің арғы шетін береді: бөлікті соған дейін ұзартуға болады.
function cutEdge(x, dir) {
  const on = activeCuts();
  for (let i = 0; i < 60; i++) {
    const c = on.find((k) => (dir < 0
      ? Math.abs(k.end - x) < 0.004 && k.start < x - 0.004
      : Math.abs(k.start - x) < 0.004 && k.end > x + 0.004));
    if (!c) break;
    x = dir < 0 ? c.start : c.end;
  }
  return x;
}

// Таңдалған бөліктің жақтауы: екі шетіндегі тұтқадан тартса, бөлік қысқарады не ұзарады.
const clipEl = $('tl-clip');
clipEl.style.top = Y_CLIP + 'px';
clipEl.style.height = (TL.thumb + TL.wave) + 'px';
let clipDrag = null;
let clipEndAt = 0;

function placeClip() {
  const p = S.tab === 'clip' ? S.piece : null;
  clipEl.hidden = !p;
  if (!p) return;
  clipEl.style.left = (padW + p.start * PPS) + 'px';
  clipEl.style.width = Math.max(4, (p.end - p.start) * PPS) + 'px';
}

clipEl.addEventListener('pointerdown', (e) => {
  const side = e.target.dataset.h;
  const p = S.piece;
  if (!side || !p) return;
  e.preventDefault();
  v.pause();
  tlHeld = true;
  lastProg = -1;
  const MIN = 0.2;
  clipDrag = {
    side, x: e.clientX, a: p.start, b: p.end, layer: JSON.stringify(S.layer),
    lo: side === 'l' ? cutEdge(p.start, -1) : p.start + MIN,
    hi: side === 'l' ? p.end - MIN : cutEdge(p.end, 1),
  };
  try { e.target.setPointerCapture(e.pointerId); } catch { /* міндетті емес */ }
});
clipEl.addEventListener('pointermove', (e) => {
  const d = clipDrag;
  if (!d) return;
  const dt = (e.clientX - d.x) / PPS;
  S.layer = JSON.parse(d.layer);
  let a = d.a, b = d.b;
  if (d.side === 'l') {
    a = clamp(d.a + dt, d.lo, d.hi);
    if (a > d.a + 0.01) paint(d.a, a, true);        // қысқарту: артық жер кесіледі
    else if (a < d.a - 0.01) paint(a, d.a, false);  // ұзарту: кесілген жер қайтарылады
    else a = d.a;
  } else {
    b = clamp(d.b + dt, d.lo, d.hi);
    if (b < d.b - 0.01) paint(b, d.b, true);
    else if (b > d.b + 0.01) paint(d.b, b, false);
    else b = d.b;
  }
  S.piece = { start: a, end: b };
  rebuild();
  S.piece = { start: a, end: b };
  refreshUi();
  // Тартып жатқан шеттің кадры көрініп тұрады.
  scrub = d.side === 'l' ? a : Math.max(a, b - 0.04);
  pushSeek();
});
const endClipDrag = () => {
  const d = clipDrag;
  if (!d) return;
  clipDrag = null;
  clipEndAt = performance.now();
  tlHeld = false;
  const p = S.piece;
  if (p) {
    // Көрші бөлікке тірелсе, екеуі қосылып кетпесін: арасына бөлу белгісі қойылады.
    for (const x of [p.start, p.end]) {
      if (x > 0.01 && x < S.duration - 0.01 && !bounds().some((q) => Math.abs(q - x) < 0.004)) S.marks.push(x);
    }
    S.marks = S.marks.filter((m) => !cutAt(m));
    rebuild();
  }
};
clipEl.addEventListener('pointerup', endClipDrag);
clipEl.addEventListener('pointercancel', endClipDrag);

// Таймлайнның кез келген жерін басса, сызық сол сәтке барады.
function onTimelineClick(e) {
  if (e.target.closest('#tl-sel, #tl-clip') || performance.now() - clipEndAt < 350) return;
  const r = tl.getBoundingClientRect();
  const y = e.clientY - r.top;
  const t = (e.clientX - r.left + tl.scrollLeft - padW) / PPS;
  if (!(t > -0.3 && t < S.duration + 0.3)) return;
  const at = clamp(t, 0, Math.max(0, S.duration - 0.02));
  const slack = 7 / PPS;
  v.pause();
  if (y >= Y_LANE && y < Y_CLIP - 2) {
    const kind = y < Y_LANE + TL.lane ? 'text' : 'sub';
    const list = kind === 'sub' ? S.subs.lines : S.texts;
    const it = [...list].reverse().find((k) => t >= k.start - slack && t <= k.end + slack);
    if (it) {
      seek(clamp(at, it.start + 0.01, Math.max(it.start + 0.01, it.end - 0.02)));
      S.piece = null;
      if (kind === 'sub') { S.subSel = it.id; S.tab = 'sub'; }
      else { S.sel = it.id; S.tab = 'text'; }
      refreshUi();
      return;
    }
  }
  seek(at);
  if (y >= Y_CLIP) {
    // Кесілмеген жерді басса, сол бөлік таңдалады. Кесілген жерде оң жақта «Қайтару» шығады.
    const p = pieceAt(at);
    if (p) showPiece(p);
    else if (S.tab === 'clip') showPiece(null);
  }
}

// Таңдалған мәтіннің (не субтитр жолының) таймлайндағы жақтауы.
const selEl = $('tl-sel');
let selDrag = null;

function selItem() {
  if (S.tab === 'text') return selText();
  if (S.tab === 'sub') return S.subs.lines.find((l) => l.id === S.subSel) || null;
  return null;
}

function placeSel() {
  const it = selItem();
  selEl.hidden = !it;
  if (!it) return;
  selEl.style.left = (padW + it.start * PPS) + 'px';
  selEl.style.width = Math.max(8, (it.end - it.start) * PPS) + 'px';
  selEl.style.top = (Y_LANE + (S.tab === 'text' ? 0 : 1) * TL.lane) + 'px';
}

selEl.addEventListener('pointerdown', (e) => {
  const it = selItem();
  if (!it) return;
  e.preventDefault();
  v.pause();
  let lo = 0, hi = S.duration;
  if (S.tab === 'sub') {
    const L = S.subs.lines;
    const i = L.indexOf(it);
    if (i > 0) lo = Math.min(it.start, L[i - 1].end);
    if (i < L.length - 1) hi = Math.max(it.end, L[i + 1].start);
  }
  selDrag = { it, mode: e.target.dataset.h || 'm', x: e.clientX, s: it.start, e: it.end, lo, hi };
  try { selEl.setPointerCapture(e.pointerId); } catch { /* міндетті емес */ }
});
selEl.addEventListener('pointermove', (e) => {
  const d = selDrag;
  if (!d) return;
  const dt = (e.clientX - d.x) / PPS;
  const MIN = 0.2;
  if (d.mode === 'l') d.it.start = clamp(d.s + dt, d.lo, d.e - MIN);
  else if (d.mode === 'r') d.it.end = clamp(d.e + dt, d.s + MIN, d.hi);
  else {
    const k = clamp(dt, d.lo - d.s, d.hi - d.e);
    d.it.start = d.s + k;
    d.it.end = d.e + k;
  }
  if (S.tab === 'sub') S.subs.edited = true;
  placeSel();
});
const endSelDrag = () => { selDrag = null; };
selEl.addEventListener('pointerup', endSelDrag);
selEl.addEventListener('pointercancel', endSelDrag);

// ---------- Құралдар ----------

const ov = $('ov');
const og = ov.getContext('2d');
let ovBoxes = [];
let ovRect = { ox: 0, oy: 0, k: 1 };
let drag = null;
let pinch = null;
const touches = new Map();
let tapDown = false;
let snapX = false;
let fontsAsked = false;
let styleTab = 'tpl';
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));

function selText() { return S.texts.find((x) => x.id === S.sel) || null; }
function styleTarget() { return S.tab === 'sub' ? (S.subs.lines.length ? S.subs.style : null) : S.tab === 'text' ? selText() : null; }

// Экрандағы бәрін қазіргі күйге келтіреді: қай құрал ашық, қай парақ ашық, не таңдалған.
function refreshUi() {
  if (S.sheet === 'style' && !styleTarget()) S.sheet = null;
  if (S.sheet === 'write' && !selItem()) S.sheet = null;
  $('dock').hidden = !!S.tab;
  $('p-cut').hidden = S.tab !== 'cut';
  $('p-clip').hidden = S.tab !== 'clip';
  $('p-text').hidden = S.tab !== 'text' && S.tab !== 'sub';
  $('sh-style').hidden = S.sheet !== 'style';
  $('sh-write').hidden = S.sheet !== 'write';
  fillSubPanel();
  if (S.tab === 'clip' && S.piece) {
    const len = S.piece.end - S.piece.start;
    $('cl-len').textContent = t('clip.len', { t: fmtSec(len) });
    $('cl-del').disabled = outDuration() - len < 0.1; // соңғы қалған бөлікті өшіртпейміз
  }
  if (S.sheet === 'style') fillStyle();
  if (S.sheet === 'write') fillWrite();
  placeSel();
  placeClip();
}

function openTool(tab) {
  S.tab = tab;
  S.sheet = null;
  S.piece = null;
  refreshUi();
}

function closeTool() {
  document.activeElement?.blur?.();
  S.tab = null;
  S.sheet = null;
  S.piece = null;
  refreshUi();
}

function selectText(id) {
  S.sel = id;
  S.tab = 'text';
  refreshUi();
}

function addText() {
  v.pause();
  const prev = selText() || S.texts[S.texts.length - 1];
  const start = clamp(scrub, 0, Math.max(0, S.duration - 0.3));
  const end = Math.min(S.duration, start + 3);
  const busy = S.texts.filter((x) => x.start < end && x.end > start).length;
  const look = prev
    ? { font: prev.font, size: prev.size, color: prev.color, style: prev.style, upper: prev.upper, track: prev.track, edge: prev.edge, bg: prev.bg, tpl: prev.tpl }
    : { font: 'montserrat', size: 0.085, color: '#FFFFFF', style: 'shadow', ...LOOK_RESET, tpl: null };
  const item = { id: S.nextId++, text: t('tx.new'), ...look, x: 0.5, y: clamp(0.3 + busy * 0.12, 0.12, 0.88), start, end };
  S.texts.push(item);
  loadFont(item.font).catch(() => {});
  S.sel = item.id;
  S.tab = 'text';
  openWrite(true);
}

function removeText() {
  S.texts = S.texts.filter((x) => x.id !== S.sel);
  S.sel = null;
  S.sheet = null;
  refreshUi();
}

// Түр парағы: шаблон, қаріп, түс, өлшем. Мәтінге де, субтитрге де ортақ.
function buildStyleUi() {
  const pick = (fn) => () => {
    const it = styleTarget();
    if (!it) return;
    fn(it);
    fillStyle();
  };
  for (const tp of TEMPLATES) {
    const b = document.createElement('button');
    b.type = 'button';
    b.dataset.key = tp.key;
    const s = document.createElement('span');
    s.dataset.i18n = 'tpl.' + tp.key;
    if (tp.look.upper) s.dataset.up = '';
    const f = FONTS.find((x) => x.key === tp.look.font);
    s.style.fontFamily = `"${family(tp.look.font)}", var(--sans)`;
    s.style.fontWeight = f.weight;
    s.style.color = tp.look.color;
    if (tp.look.style === 'box') s.style.background = tp.look.bg || '#000';
    b.appendChild(s);
    b.addEventListener('click', pick((it) => applyTpl(it, tp)));
    $('st-tpls').appendChild(b);
  }
  for (const f of FONTS) {
    const b = document.createElement('button');
    b.type = 'button';
    b.dataset.key = f.key;
    b.textContent = f.name;
    b.style.fontFamily = `"${family(f.key)}", var(--sans)`;
    b.style.fontWeight = f.weight;
    b.addEventListener('click', pick((it) => { it.font = f.key; it.tpl = null; loadFont(f.key).catch(() => {}); }));
    $('st-fonts').appendChild(b);
  }
  for (const st of STYLES) {
    const b = document.createElement('button');
    b.type = 'button';
    b.dataset.key = st.key;
    b.dataset.i18n = 'style.' + st.key;
    b.addEventListener('click', pick((it) => { it.style = st.key; it.bg = null; it.tpl = null; }));
    $('st-styles').appendChild(b);
  }
  COLORS.forEach((c, i) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.dataset.key = c;
    b.style.setProperty('--c', c);
    b.dataset.i18nAria = 'color.' + i;
    b.addEventListener('click', pick((it) => { it.color = c; it.tpl = null; }));
    $('st-colors').appendChild(b);
  });
  $('st-size').addEventListener('input', (e) => {
    const it = styleTarget();
    if (it) it.size = SIZE_MIN + (Number(e.target.value) / 100) * (SIZE_MAX - SIZE_MIN);
  });
  for (const b of $('st-tabs').children) {
    b.addEventListener('click', () => { styleTab = b.dataset.tab; fillStyle(); });
  }
}

function applyTpl(it, tp) {
  Object.assign(it, LOOK_RESET, tp.look);
  it.tpl = tp.key;
  loadFont(it.font).catch(() => {});
  if (S.tab !== 'sub') return;
  it.x = 0.5;
  it.y = tp.y;
  // Жолға неше сөз сыятыны шаблонға байланысты. Қолмен түзетілген жолдарды бұзбаймыз.
  if (S.subs.words && !S.subs.edited) setLines(tp.lines);
}

function setLines(opts) {
  S.subs.lines = makeLines(S.subs.words, opts).map((l) => ({ ...l, id: S.nextId++ }));
  S.subSel = null;
  fillSubPanel();
  placeSel();
}

function fillStyle() {
  const it = styleTarget();
  if (!it) return;
  for (const b of $('st-tabs').children) b.setAttribute('aria-selected', String(b.dataset.tab === styleTab));
  for (const el of $('sh-style').querySelectorAll('.sh-b')) el.hidden = el.dataset.tab !== styleTab;
  for (const b of $('st-tpls').children) b.setAttribute('aria-pressed', String(b.dataset.key === it.tpl));
  for (const b of $('st-fonts').children) b.setAttribute('aria-pressed', String(b.dataset.key === it.font));
  for (const b of $('st-styles').children) b.setAttribute('aria-pressed', String(b.dataset.key === it.style));
  for (const b of $('st-colors').children) b.setAttribute('aria-pressed', String(b.dataset.key === it.color));
  $('st-size').value = String(Math.round(((it.size - SIZE_MIN) / (SIZE_MAX - SIZE_MIN)) * 100));
}

function openStyle() {
  if (!styleTarget()) return;
  if (!fontsAsked) {
    fontsAsked = true;
    loadAllFonts();
  }
  S.sheet = 'style';
  refreshUi();
}

// Жазу парағы: мәтінді не субтитр жолын түзету.
function fillWrite() {
  const it = selItem();
  if (!it) return;
  const sub = S.tab === 'sub';
  $('wr-prev').hidden = !sub;
  $('wr-next').hidden = !sub;
  const input = $('wr-input');
  if (input.value !== it.text) input.value = it.text;
}

function openWrite(selectAll) {
  if (!selItem()) return;
  v.pause();
  S.sheet = 'write';
  refreshUi();
  const input = $('wr-input');
  input.focus();
  if (selectAll === true) input.select();
}

// Пернетақта шыққанда жазу парағы оның артында қалмасын.
function liftSheet() {
  const vv = window.visualViewport;
  if (!vv) return;
  const hid = Math.max(0, window.innerHeight - vv.height - vv.offsetTop);
  $('sh-write').style.transform = hid > 40 ? `translateY(${-Math.round(hid)}px)` : '';
}

// ---------- Субтитр ----------

let subWorker = null;

function subItems() {
  const st = S.subs.style;
  return S.subs.lines.filter((l) => l.text.trim()).map((l) => ({ ...st, id: 'sub' + l.id, text: l.text, start: l.start, end: l.end }));
}
function allItems() {
  return S.subs.lines.length ? [...subItems(), ...S.texts] : S.texts;
}
function curLine() {
  const L = S.subs.lines;
  if (!L.length) return null;
  const t = scrub;
  return L.find((l) => t >= l.start && t < l.end) || L.find((l) => l.start > t) || L[L.length - 1];
}

// Мәтін мен субтитр бір құралда тұрады. S.tab қайсысы таңдалғанын айтады: 'text' не 'sub'.
// Субтитр әлі жасалмаған болса, «Бастау» жолы, танып жатқанда барысы, қалған кезде батырмалар көрінеді.
function fillSubPanel() {
  if (S.tab !== 'text' && S.tab !== 'sub') return;
  const has = S.subs.lines.length > 0;
  const run = S.subBusy && S.tab === 'sub';
  const empty = !run && S.tab === 'sub' && !has;
  $('sb-run').hidden = !run;
  $('sb-empty').hidden = !empty;
  $('tx-blks').hidden = run || empty;
  if (S.tab === 'sub' && has && !S.subs.lines.some((l) => l.id === S.subSel)) S.subSel = curLine().id;
  const need = !!selItem();
  for (const b of $('p-text').querySelectorAll('[data-need]')) b.disabled = !need;
  $('tx-del-t').textContent = t(S.tab === 'sub' ? 'tx.delall' : 'tx.del');
}

function stepSub(d) {
  const L = S.subs.lines;
  const i = L.findIndex((l) => l.id === S.subSel);
  const next = L[clamp(i + d, 0, L.length - 1)];
  if (!next) return;
  v.pause();
  S.subSel = next.id;
  seek(next.start + 0.01);
  fillWrite();
  placeSel();
}

function setSubBar(what, p) {
  const pct = Math.round(clamp(p, 0, 1) * 100);
  $('sb-what').textContent = what;
  $('sb-bar').style.width = pct + '%';
  $('sb-n').textContent = pct + '%';
}

function stopSubs() {
  if (subWorker && S.subBusy) { subWorker.terminate(); subWorker = null; }
  S.subBusy = false;
  S.subJob = null;
}

function subFail(msg, detail) {
  stopSubs();
  fillSubPanel();
  $('sb-hint').hidden = true;
  fail($('sb-err'), msg);
  if (!detail) return;
  // Техникалық себебі: скриншот жіберсе, не болғаны бірден көрінеді.
  const d = document.createElement('small');
  d.className = 'err-d';
  d.textContent = detail;
  $('sb-err').append(d);
}

function subWhy(m) {
  const msg = m.stage === 'lib-fetch' || m.stage === 'model'
    ? t('sb.err.load')
    : t('sb.err.device');
  return [msg, [m.stage, m.threads + ' ' + t('cores'), String(m.message || '').slice(0, 160)].filter(Boolean).join(' · ')];
}

function runSubs(oneThread = false) {
  if (S.subBusy || !S.pcm || !S.levels) return;
  $('sb-err').hidden = true;
  $('sb-hint').hidden = false;
  const chunks = makeChunks(phrases(S.db, HOP, S.duration, S.levels), S.duration);
  if (!chunks.length) { subFail(t('sb.err.nospeech')); return; }
  S.subBusy = true;
  const job = S.subJob = {};
  fillSubPanel();
  setSubBar(t('sb.prep'), 0);
  $('sb-why').hidden = true;
  // Браузерден модельді өшірмей сақтауды сұраймыз. Бермесе де жұмыс істейді.
  try { navigator.storage?.persist?.().catch(() => {}); } catch { /* ескі браузер */ }
  const outs = new Array(chunks.length).fill(null);
  try {
    subWorker = subWorker || new Worker(oneThread === true ? 'sub-worker.js?t=1' : 'sub-worker.js', { type: 'module' });
  } catch {
    subFail(t('sb.err.browser'));
    return;
  }
  subWorker.onmessage = (e) => {
    if (S.subJob !== job) return;
    const m = e.data;
    if (m.type === 'load') setSubBar(m.net ? t('sb.net', { mb: m.mb, of: m.of }) : t('sb.open'), m.p);
    else if (m.type === 'store') {
      // Бұрын жүктелген еді, бірақ қазір жоқ: браузер сақтамаған. Себебін айтамыз.
      let before = false;
      try { before = localStorage.getItem('trimo-model') === '1'; } catch { /* сақтау жабық */ }
      $('sb-why').hidden = m.had || !before;
    } else if (m.type === 'ready') {
      try { localStorage.setItem('trimo-model', '1'); } catch { /* сақтау жабық */ }
      $('sb-why').hidden = true;
      setSubBar(t('sb.run'), 0);
    }
    else if (m.type === 'note') console.warn(m.message);
    else if (m.type === 'chunk') {
      outs[m.i] = m;
      setSubBar(t('sb.run'), (m.i + 1) / chunks.length);
    } else if (m.type === 'error') {
      console.error(m.message);
      if (m.threads > 1 && oneThread !== true) {
        // Бірнеше ядромен іске қосылмаса, бір ядромен қайта көреміз: баяу, бірақ сенімді.
        stopSubs();
        runSubs(true);
        return;
      }
      subFail(...subWhy(m));
    } else if (m.type === 'done') {
      // Модель сөздің уақытын берсе, соны аламыз; бермесе, әріп санына қарап шамалаймыз.
      const words = chunks.flatMap((c, i) => {
        const o = outs[i];
        if (!o) return [];
        return o.words && o.words.length ? stampWords(o.words, c) : alignWords(o.text, c);
      });
      S.subBusy = false;
      S.subJob = null;
      S.subs.words = words;
      S.subs.edited = false;
      S.subs.timed = outs.some((o) => o && o.words && o.words.length);
      const tp = TEMPLATES.find((t) => t.key === S.subs.style.tpl);
      const lines = makeLines(words, tp ? tp.lines : undefined).map((l) => ({ ...l, id: S.nextId++ }));
      if (!lines.length) { subFail(t('sb.err.empty')); return; }
      S.subs.lines = lines;
      commitSoon(50)();
      S.subSel = null;
      loadFont(S.subs.style.font).catch(() => {});
      refreshUi();
    }
  };
  subWorker.onerror = (e) => {
    if (S.subJob !== job) return;
    console.error(e.message || e);
    subFail(t('sb.err.device'), 'worker · ' + String(e.message || 'load').slice(0, 160));
  };
  subWorker.postMessage({ type: 'run', pcm: S.pcm, sr: SR, chunks: chunks.map((c) => ({ start: c.start, end: c.end })) });
}

function clearSubs() {
  S.subs.lines = [];
  S.subs.words = null;
  S.subs.edited = false;
  S.subSel = null;
  S.sheet = null;
  refreshUi();
}

// ---------- Видео үстіндегі қабат: мәтінді көрсетеді, саусақпен жылжытуға, үлкейтуге береді ----------

function selBox() {
  if (S.tab === 'sub') return ovBoxes.find((x) => typeof x.id === 'string') || null;
  if (S.tab === 'text') return ovBoxes.find((x) => x.id === S.sel) || null;
  return null;
}

function drawOverlay() {
  const st = $('stage');
  const w = st.clientWidth, h = st.clientHeight;
  const dpr = Math.min(window.devicePixelRatio || 1, 3);
  if (ov.width !== Math.round(w * dpr) || ov.height !== Math.round(h * dpr)) {
    ov.width = Math.round(w * dpr);
    ov.height = Math.round(h * dpr);
  }
  og.setTransform(1, 0, 0, 1, 0, 0);
  og.clearRect(0, 0, ov.width, ov.height);
  if (!S.width || !w || !h) { ovBoxes = []; return; }
  const k = Math.min(w / S.width, h / S.height);
  const ox = (w - S.width * k) / 2, oy = (h - S.height * k) / 2;
  ovRect = { ox, oy, k };
  const items = allItems();
  if (!items.length) { ovBoxes = []; return; }
  og.setTransform(dpr * k, 0, 0, dpr * k, ox * dpr, oy * dpr);
  og.save();
  og.beginPath();
  og.rect(0, 0, S.width, S.height);
  og.clip();
  ovBoxes = drawTexts(og, S.width, S.height, items, scrub);
  og.restore();
  if (drag && snapX) {
    og.fillStyle = '#F0553A';
    og.fillRect(S.width / 2 - 1 / k, 0, 2 / k, S.height);
  }
  const b = selBox();
  if (b) {
    const pad = 5 / k;
    og.strokeStyle = 'rgba(0,0,0,0.5)';
    og.lineWidth = 3 / k;
    og.strokeRect(b.x - pad, b.y - pad, b.w + pad * 2, b.h + pad * 2);
    og.strokeStyle = '#FFFFFF';
    og.lineWidth = 1.5 / k;
    og.strokeRect(b.x - pad, b.y - pad, b.w + pad * 2, b.h + pad * 2);
    // Бұрыштағы нүкте: тартса, мәтін үлкейеді не кішірейеді.
    og.beginPath();
    og.arc(b.x + b.w + pad, b.y + b.h + pad, 7 / k, 0, Math.PI * 2);
    og.fillStyle = '#FFFFFF';
    og.fill();
    og.strokeStyle = 'rgba(0,0,0,0.55)';
    og.lineWidth = 1.5 / k;
    og.stroke();
  }
}

function ovPoint(e) {
  const r = ov.getBoundingClientRect();
  return { x: (e.clientX - r.left - ovRect.ox) / ovRect.k, y: (e.clientY - r.top - ovRect.oy) / ovRect.k };
}

function touchDist() {
  const [a, b] = [...touches.values()];
  return Math.hypot(a.x - b.x, a.y - b.y);
}

ov.addEventListener('pointerdown', (e) => {
  drawOverlay(); // соңғы орындарын жаңартамыз
  touches.set(e.pointerId, { x: e.clientX, y: e.clientY });
  // Екі саусақ: таңдалған мәтінді шымшып үлкейту.
  if (touches.size === 2) {
    const item = styleTarget();
    drag = null;
    tapDown = false;
    if (item) pinch = { item, d: Math.max(1, touchDist()), size: item.size };
    return;
  }
  const p = ovPoint(e);
  const k = ovRect.k;
  try { ov.setPointerCapture(e.pointerId); } catch { /* міндетті емес */ }
  const sb = selBox();
  const target = styleTarget();
  if (sb && target) {
    const pad = 5 / k;
    if (Math.hypot(p.x - (sb.x + sb.w + pad), p.y - (sb.y + sb.h + pad)) < 22 / k) {
      v.pause();
      const cx = target.x * S.width, cy = target.y * S.height;
      drag = { mode: 'size', item: target, size: target.size, cx, cy, d0: Math.max(1, Math.hypot(p.x - cx, p.y - cy)), moved: true };
      return;
    }
  }
  const slack = 10 / k;
  const hit = [...ovBoxes].reverse().find((b) => p.x >= b.x - slack && p.x <= b.x + b.w + slack && p.y >= b.y - slack && p.y <= b.y + b.h + slack);
  const isSub = hit && typeof hit.id === 'string';
  const item = isSub ? S.subs.style : hit && S.texts.find((x) => x.id === hit.id);
  if (!item) { tapDown = true; return; }
  v.pause();
  const wasSel = isSub ? S.tab === 'sub' : S.tab === 'text' && S.sel === item.id;
  drag = { mode: 'move', id: hit.id, item, dx: p.x - item.x * S.width, dy: p.y - item.y * S.height, sx: e.clientX, sy: e.clientY, moved: false, wasSel };
  if (isSub) { if (S.tab !== 'sub') openTool('sub'); }
  else if (!wasSel) selectText(item.id);
});
ov.addEventListener('pointermove', (e) => {
  if (touches.has(e.pointerId)) touches.set(e.pointerId, { x: e.clientX, y: e.clientY });
  if (pinch && touches.size === 2) {
    pinch.item.size = clamp(pinch.size * (touchDist() / pinch.d), SIZE_MIN, SIZE_MAX);
    return;
  }
  if (!drag) return;
  const p = ovPoint(e);
  const item = drag.item;
  if (drag.mode === 'size') {
    const d = Math.hypot(p.x - drag.cx, p.y - drag.cy);
    item.size = clamp(drag.size * (d / drag.d0), SIZE_MIN, SIZE_MAX);
    return;
  }
  if (!drag.moved && Math.hypot(e.clientX - drag.sx, e.clientY - drag.sy) < 4) return;
  drag.moved = true;
  // Мәтін кадрдан шығып кетпесін.
  const box = ovBoxes.find((b) => b.id === drag.id);
  const hw = box ? Math.min(0.5, box.w / 2 / S.width) : 0.04;
  const hh = box ? Math.min(0.5, box.h / 2 / S.height) : 0.04;
  let x = clamp((p.x - drag.dx) / S.width, hw, 1 - hw);
  snapX = Math.abs(x - 0.5) < 0.025;
  if (snapX) x = 0.5;
  item.x = x;
  item.y = clamp((p.y - drag.dy) / S.height, hh, 1 - hh);
});
function endTouch(e, cancelled) {
  touches.delete(e.pointerId);
  if (pinch) {
    if (touches.size < 2) pinch = null;
    if (S.sheet === 'style') fillStyle();
    return;
  }
  if (drag) {
    const d = drag;
    drag = null;
    snapX = false;
    if (d.mode === 'size') { if (S.sheet === 'style') fillStyle(); }
    // Таңдалып тұрған мәтінді тағы бір басса, жазуға ашылады.
    else if (!cancelled && !d.moved && d.wasSel) openWrite();
  } else if (tapDown && !cancelled) {
    togglePlay();
  }
  tapDown = false;
}
ov.addEventListener('pointerup', (e) => endTouch(e, false));
ov.addEventListener('pointercancel', (e) => endTouch(e, true));

// ---------- 3. Сақтау ----------

function openExport() {
  v.pause();
  const kept = keptSegments(activeCuts(), S.duration);
  $('ex-warn').hidden = true;
  $('ex-setup').hidden = false;
  $('ex-run').hidden = true;
  $('ex-done').hidden = true;
  $('ex-sum').textContent = activeCuts().length
    ? t('ex.sum.cut', { a: fmt(S.duration), b: fmt(outDuration()) })
    : t('ex.sum.same', { a: fmt(S.duration) });

  const short = Math.min(S.width, S.height);
  const sizes = [];
  const add = (label, target) => {
    const k = Math.min(1, target / short);
    sizes.push({ label, w: even(S.width * k), h: even(S.height * k) });
  };
  if (short > 720) add('720p', 720);
  if (short > 1080) add('1080p', 1080);
  else sizes.push({ label: short === 1080 ? '1080p' : t('ex.orig'), w: even(S.width), h: even(S.height) });
  S.outSize = sizes[sizes.length - 1];

  const box = $('ex-q');
  box.textContent = '';
  for (const s of sizes) {
    const b = document.createElement('button');
    b.type = 'button';
    b.textContent = `${s.label} · ${s.w}×${s.h}`;
    b.setAttribute('aria-pressed', String(s === S.outSize));
    b.addEventListener('click', () => {
      S.outSize = s;
      for (const o of box.children) o.setAttribute('aria-pressed', String(o === b));
    });
    box.appendChild(b);
  }

  const go = $('ex-go');
  go.removeAttribute('aria-disabled');
  if (!('VideoEncoder' in window)) {
    fail($('ex-warn'), t('ex.err.browser'));
    go.setAttribute('aria-disabled', 'true');
  } else if (!S.canDecodeVideo) {
    fail($('ex-warn'), t('ex.err.format'));
    go.setAttribute('aria-disabled', 'true');
  } else if (!kept.length) {
    fail($('ex-warn'), t('ex.err.allcut'));
    go.setAttribute('aria-disabled', 'true');
  }
  show('export');
}

async function runExport() {
  const kept = keptSegments(activeCuts(), S.duration);
  $('ex-setup').hidden = true;
  $('ex-run').hidden = false;
  setBar('ex', 0);
  S.abort = new AbortController();
  let lock = null;
  try { lock = await navigator.wakeLock?.request('screen'); } catch { /* міндетті емес */ }
  const t0 = performance.now();
  try {
    const texts = [...subItems(), ...S.texts.filter((x) => x.text.trim())];
    await Promise.allSettled(texts.map((x) => loadFont(x.font)));
    const { blob, audioCodec } = await exportVideo(S.file, kept, S.outSize, S.abort.signal, (p) => setBar('ex', p), texts);
    if (S.resultUrl) URL.revokeObjectURL(S.resultUrl);
    S.resultUrl = URL.createObjectURL(blob);
    const base = S.name.replace(/\.[^.]+$/, '') || 'video';
    const fileName = `trimo-${base}.mp4`;
    $('ex-v').src = S.resultUrl;
    $('ex-dl').href = S.resultUrl;
    $('ex-dl').download = fileName;
    const secs = Math.round((performance.now() - t0) / 1000);
    let info = t('ex.info', { dur: fmt(outDuration()), size: fmtSize(blob.size), secs });
    if (!audioCodec) info += t('ex.nosound');
    else if (audioCodec !== 'aac') info += t('ex.opus');
    $('ex-info').textContent = info;

    const share = $('ex-share');
    const f = new File([blob], fileName, { type: 'video/mp4' });
    share.hidden = !(navigator.canShare && navigator.canShare({ files: [f] }));
    share.onclick = () => navigator.share({ files: [f] }).catch(() => {});
    S.result = { blob, fileName, audioCodec, secs };

    $('ex-run').hidden = true;
    $('ex-done').hidden = false;
  } catch (e) {
    $('ex-run').hidden = true;
    $('ex-setup').hidden = false;
    if (e?.name !== 'AbortError') {
      console.error(e);
      fail($('ex-warn'), e instanceof UserError ? e.message : t('ex.err.fail'));
    }
  } finally {
    S.abort = null;
    lock?.release?.().catch(() => {});
  }
}

function abortError() {
  return new DOMException(t('stopped'), 'AbortError');
}

// Қалған бөліктерді бір өткенде оқып, жаңа MP4-ке жазады.
async function exportVideo(file, kept, size, signal, onProgress, texts = []) {
  const input = new Input({ source: new BlobSource(file), formats: ALL_FORMATS });
  const output = new Output({ format: new Mp4OutputFormat({ fastStart: 'in-memory' }), target: new BufferTarget() });
  let started = false;
  try {
    const vt = await input.getPrimaryVideoTrack();
    const at = await input.getPrimaryAudioTrack();
    const total = kept.reduce((a, s) => a + s.end - s.start, 0);

    // Әр бөліктің жаңа видеодағы басталу уақыты.
    let acc = 0;
    const segs = kept.map((s) => { const o = { ...s, out: acc }; acc += s.end - s.start; return o; });

    const cv = 'OffscreenCanvas' in window ? new OffscreenCanvas(size.w, size.h) : Object.assign(document.createElement('canvas'), { width: size.w, height: size.h });
    const g = cv.getContext('2d', { alpha: false });

    let vCodec = 'avc';
    if (!(await canEncodeVideo('avc', { width: size.w, height: size.h, quality: QUALITY_HIGH }))) {
      vCodec = await getFirstEncodableVideoCodec(output.format.getSupportedVideoCodecs(), { width: size.w, height: size.h });
      if (!vCodec) throw new UserError(t('ex.err.size'));
    }
    const videoSource = new CanvasSource(cv, { codec: vCodec, quality: QUALITY_HIGH, keyFrameInterval: 2 });
    output.addVideoTrack(videoSource);

    let audioSource = null;
    let aCodec = null;
    if (at) {
      aCodec = await getFirstEncodableAudioCodec(['aac', 'opus'], { numberOfChannels: at.numberOfChannels, sampleRate: at.sampleRate, quality: QUALITY_HIGH });
      if (aCodec) {
        audioSource = new AudioSampleSource({ codec: aCodec, quality: QUALITY_HIGH });
        output.addAudioTrack(audioSource);
      }
    }

    await output.start();
    started = true;

    const videoJob = (async () => {
      const sink = new VideoSampleSink(vt);
      let si = 0;
      let lastUi = 0;
      for await (const sample of sink.samples()) {
        if (signal.aborted) { sample.close(); throw abortError(); }
        const ts = sample.timestamp;
        while (si < segs.length && ts >= segs[si].end) si++;
        if (si >= segs.length) { sample.close(); break; }
        const seg = segs[si];
        if (ts >= seg.start) {
          g.fillStyle = '#000';
          g.fillRect(0, 0, size.w, size.h);
          sample.drawWithFit(g, { fit: 'contain' });
          if (texts.length) drawTexts(g, size.w, size.h, texts, ts);
          const dur = Math.max(0.001, Math.min(sample.duration || 1 / 30, seg.end - ts));
          const outTs = seg.out + (ts - seg.start);
          sample.close();
          await videoSource.add(outTs, dur);
          const now = performance.now();
          if (now - lastUi > 150) { lastUi = now; onProgress(Math.min(0.99, outTs / total)); }
        } else {
          sample.close();
        }
      }
      videoSource.close();
    })();

    const audioJob = (async () => {
      if (!audioSource) return;
      const sink = new AudioSampleSink(at);
      let outFrames = 0;
      let si = 0;
      for await (const sample of sink.samples()) {
        if (signal.aborted) { sample.close(); throw abortError(); }
        const sr = sample.sampleRate;
        const ch = sample.numberOfChannels;
        const n = sample.numberOfFrames;
        const t0 = sample.timestamp;
        const t1 = t0 + n / sr;
        while (si < segs.length && t0 >= segs[si].end) si++;
        if (si >= segs.length) { sample.close(); break; }
        // Бір дыбыс бөлшегі екі бөлікке түсуі мүмкін, сондықтан бәрін қарап шығамыз.
        for (let k = si; k < segs.length && segs[k].start < t1; k++) {
          const seg = segs[k];
          const f0 = Math.max(0, Math.round((seg.start - t0) * sr));
          const f1 = Math.min(n, Math.round((seg.end - t0) * sr));
          const len = f1 - f0;
          if (len <= 0) continue;
          const data = new Float32Array(len * ch);
          for (let c = 0; c < ch; c++) {
            sample.copyTo(data.subarray(c * len, (c + 1) * len), { planeIndex: c, format: 'f32-planar', frameOffset: f0, frameCount: len });
          }
          // Кескен жердің екі шетінде дыбысты жұмсартамыз.
          const fadeIn = seg.start > 0.001;
          const fadeOut = seg.end < S.duration - 0.001;
          for (let i = 0; i < len; i++) {
            const t = t0 + (f0 + i) / sr;
            let gain = 1;
            if (fadeIn && t - seg.start < FADE) gain = Math.max(0, (t - seg.start) / FADE);
            if (fadeOut && seg.end - t < FADE) gain = Math.min(gain, Math.max(0, (seg.end - t) / FADE));
            if (gain < 1) for (let c = 0; c < ch; c++) data[c * len + i] *= gain;
          }
          const out = new AudioSample({ data, format: 'f32-planar', numberOfChannels: ch, sampleRate: sr, timestamp: outFrames / sr });
          outFrames += len;
          await audioSource.add(out);
          out.close();
        }
        sample.close();
      }
      audioSource.close();
    })();

    const results = await Promise.allSettled([videoJob, audioJob]);
    const bad = results.find((r) => r.status === 'rejected');
    if (bad) throw bad.reason;

    await output.finalize();
    onProgress(1);
    return { blob: new Blob([output.target.buffer], { type: 'video/mp4' }), audioCodec: aCodec };
  } catch (e) {
    if (started) await output.cancel().catch(() => {});
    throw e;
  } finally {
    input.dispose?.();
  }
}

// ---------- Артқа қайтару ----------
// Әр әрекеттен кейін монтаждың күйі сақталады: кесінділер, бөлу белгілері, мәтіндер, субтитр.
// Қай жерде не өзгергенін бөлек қадағаламаймыз: саусақ көтерілген сайын күйді алдыңғысымен салыстырамыз.

const hist = { list: [], at: -1 };

function takeSnap() {
  const { lines, words, edited, timed, style } = S.subs;
  return {
    key: JSON.stringify({
      layer: S.layer, marks: S.marks, pauses: S.pauses, retakes: S.retakes, useRetakes: S.useRetakes, strength: S.strength,
      texts: S.texts, subs: { lines, words, edited, timed, style },
    }),
    sel: S.sel, subSel: S.subSel,
  };
}

function histUi() {
  $('undo').disabled = hist.at <= 0;
  $('redo').disabled = hist.at >= hist.list.length - 1;
}

function histReset() {
  hist.list = [takeSnap()];
  hist.at = 0;
  histUi();
}

function commit() {
  if (hist.at < 0 || !$('editor').classList.contains('is-on') || clipDrag || selDrag) return;
  const now = takeSnap();
  if (hist.list[hist.at].key === now.key) { hist.list[hist.at] = now; return; }
  hist.list.length = hist.at + 1;
  hist.list.push(now);
  if (hist.list.length > 80) hist.list.shift();
  hist.at = hist.list.length - 1;
  histUi();
}

function applySnap(snap) {
  const d = JSON.parse(snap.key);
  S.layer = d.layer;
  S.marks = d.marks;
  S.pauses = d.pauses;
  S.retakes = d.retakes;
  S.useRetakes = d.useRetakes;
  S.strength = d.strength;
  $('strength').value = Math.round(d.strength * 100);
  $('retakes').checked = d.useRetakes;
  S.texts = d.texts;
  Object.assign(S.subs, d.subs);
  S.sel = S.texts.some((x) => x.id === snap.sel) ? snap.sel : null;
  S.subSel = S.subs.lines.some((x) => x.id === snap.subSel) ? snap.subSel : null;
  S.piece = null;
  S.sheet = null;
  document.activeElement?.blur?.();
  if (S.tab === 'clip') S.tab = null;
  if (S.tab === 'sub' && !S.subs.lines.length && !S.subBusy) S.tab = 'text';
  for (const x of S.texts) loadFont(x.font).catch(() => {});
  rebuild();
  refreshUi();
}

function stepHist(dir) {
  commit(); // әлі сақталмаған өзгеріс болса, алдымен соны жазамыз
  const to = hist.at + dir;
  if (to < 0 || to >= hist.list.length) return;
  v.pause();
  hist.at = to;
  applySnap(hist.list[to]);
  histUi();
}

// ---------- Оқиғалар ----------

$('file').addEventListener('change', (e) => openFile(e.target.files[0]));

const home = $('home');
home.addEventListener('dragover', (e) => { e.preventDefault(); home.classList.add('drag'); });
home.addEventListener('dragleave', () => home.classList.remove('drag'));
home.addEventListener('drop', (e) => {
  e.preventDefault();
  home.classList.remove('drag');
  const f = [...(e.dataTransfer?.files || [])].find((x) => x.type.startsWith('video/'));
  if (f) openFile(f);
});

$('back').addEventListener('click', () => { v.pause(); thumbJob = null; show('home'); });
$('play').addEventListener('click', togglePlay);
// Екі ойнатқыштың қайсысы көрініп тұрса, соның оқиғасын ғана тыңдаймыз.
for (const el of [v, vb]) {
  el.addEventListener('play', () => { if (el === v) setPlaying(true); });
  el.addEventListener('pause', () => { if (el === v) setPlaying(false); });
  el.addEventListener('ended', () => { if (el === v) setPlaying(false); });
  el.addEventListener('seeked', () => { if (el === v && v.paused) pushSeek(); });
  el.addEventListener('loadeddata', () => { if (el === v && v.paused) pushSeek(); });
}

// Таймлайнды саусақпен жылжытқанда сызық астындағы кадр көрінеді.
tl.addEventListener('click', onTimelineClick);
tl.addEventListener('scroll', () => {
  const x = tl.scrollLeft;
  if (lastProg >= 0 && Math.abs(x - lastProg) < 1) return; // өзіміз жылжыттық
  userScrollAt = performance.now();
  if (!v.paused) v.pause();
  scrub = clamp(x / PPS, 0, S.duration);
  pushSeek();
}, { passive: true });
const holdTl = (on) => () => { tlHeld = on; if (on) { lastProg = -1; if (!v.paused) v.pause(); } else userScrollAt = performance.now(); };
tl.addEventListener('touchstart', holdTl(true), { passive: true });
tl.addEventListener('touchend', holdTl(false), { passive: true });
tl.addEventListener('touchcancel', holdTl(false), { passive: true });
tl.addEventListener('wheel', () => { lastProg = -1; }, { passive: true });
// Тінтуірмен де сүйреп жылжытуға болады.
let mouseDrag = null;
tl.addEventListener('pointerdown', (e) => {
  if (e.pointerType !== 'mouse' || e.target.closest('#tl-sel, #tl-clip')) return;
  mouseDrag = { x: e.clientX, sl: tl.scrollLeft, moved: false };
});
window.addEventListener('pointermove', (e) => {
  if (!mouseDrag) return;
  if (!mouseDrag.moved && Math.abs(e.clientX - mouseDrag.x) < 4) return;
  mouseDrag.moved = true;
  lastProg = -1;
  tl.scrollLeft = mouseDrag.sl - (e.clientX - mouseDrag.x);
});
window.addEventListener('pointerup', () => {
  if (mouseDrag?.moved) tl.addEventListener('click', (e) => e.stopImmediatePropagation(), { capture: true, once: true });
  mouseDrag = null;
});
window.addEventListener('resize', () => { layoutTimeline(); liftSheet(); });
window.visualViewport?.addEventListener('resize', liftSheet);
window.visualViewport?.addEventListener('scroll', liftSheet);

$('undo').addEventListener('click', () => stepHist(-1));
$('redo').addEventListener('click', () => stepHist(1));
// Саусақ көтерілгенде, мән таңдалғанда, жазу тоқтағанда күй тарихқа жазылады.
let commitT = 0;
const commitSoon = (ms) => () => { clearTimeout(commitT); commitT = setTimeout(commit, ms); };
window.addEventListener('pointerup', commitSoon(0));
window.addEventListener('change', commitSoon(0));
window.addEventListener('input', commitSoon(700));

$('cut-tog').addEventListener('click', () => {
  if (!pillCut) return;
  toggleCut(pillCut);
});
$('strength').addEventListener('input', (e) => {
  S.strength = Number(e.target.value) / 100;
  recut();
});
$('retakes').addEventListener('change', (e) => {
  S.useRetakes = e.target.checked;
  rebuild();
});

buildStyleUi();
$('tab-cut').addEventListener('click', () => openTool('cut'));
$('tab-text').addEventListener('click', () => openTool('text'));
$('tab-split').addEventListener('click', splitHere);
$('cl-split').addEventListener('click', splitHere);
$('cl-del').addEventListener('click', deletePiece);
for (const b of document.querySelectorAll('[data-back]')) b.addEventListener('click', closeTool);
$('tx-add').addEventListener('click', addText);
$('tx-write').addEventListener('click', () => openWrite());
$('tx-style').addEventListener('click', openStyle);
// «Авто субтитр»: субтитр бар болса, қазіргі жолы таңдалады; жоқ болса, жасауды ұсынады.
$('tx-auto').addEventListener('click', () => { v.pause(); S.tab = 'sub'; S.sheet = null; refreshUi(); });
$('tx-del').addEventListener('click', () => {
  if (S.tab === 'sub') { clearSubs(); S.tab = 'text'; refreshUi(); } else removeText();
});
$('sb-go').addEventListener('click', () => runSubs());
$('sb-stop').addEventListener('click', () => { stopSubs(); S.tab = 'text'; refreshUi(); });
$('st-ok').addEventListener('click', () => { S.sheet = null; refreshUi(); });
$('wr-ok').addEventListener('click', () => { $('wr-input').blur(); S.sheet = null; refreshUi(); });
$('wr-prev').addEventListener('click', () => stepSub(-1));
$('wr-next').addEventListener('click', () => stepSub(1));
$('wr-input').addEventListener('input', (e) => {
  const it = selItem();
  if (!it) return;
  it.text = e.target.value;
  if (S.tab === 'sub') S.subs.edited = true;
});
$('save').addEventListener('click', openExport);
$('ex-back').addEventListener('click', () => {
  S.abort?.abort();
  $('ex-v').pause();
  show('editor');
  layoutTimeline();
});
$('ex-go').addEventListener('click', runExport);
$('ex-stop').addEventListener('click', () => S.abort?.abort());
document.addEventListener('keydown', (e) => {
  if ((e.ctrlKey || e.metaKey) && e.code === 'KeyZ' && $('editor').classList.contains('is-on') && !['INPUT', 'TEXTAREA'].includes(e.target.tagName)) {
    e.preventDefault();
    stepHist(e.shiftKey ? 1 : -1);
    return;
  }
  if (e.code === 'Space' && $('editor').classList.contains('is-on') && !['INPUT', 'BUTTON', 'TEXTAREA'].includes(e.target.tagName)) {
    e.preventDefault();
    togglePlay();
  }
});

// ---------- Тіл ----------

for (const b of $('lang').children) b.addEventListener('click', () => setLang(b.dataset.lang));
onLang((l) => {
  for (const b of $('lang').children) b.setAttribute('aria-pressed', String(b.dataset.lang === l));
  setPlaying(!v.paused);
  pillCut = null; // «Қайтару» жазуы жаңа тілде қайта қойылсын
  if (S.db) refreshStats();
});
setLang(getLang());

// ---------- Ашылу анимациясы ----------
// Логотип сызылып шығады, жанынан «trimo» ашылады, сосын екеуі жоғарғы бұрыштағы орнына барады.

// Анимацияның өзі styles.css ішінде, скриптке тәуелсіз жүреді. Мұнда тек біткен соң қабатты алып тастаймыз.
let splashEnded;
const splashDone = new Promise((r) => { splashEnded = r; });

function runSplash() {
  const sp = $('splash');
  const root = document.documentElement;
  let over = false;
  const end = () => {
    if (over) return;
    over = true;
    root.classList.add('no-splash');
    sp.remove();
    splashEnded();
  };
  if (root.classList.contains('no-splash')) { end(); return; }
  // Күткісі келмеген адам бір басып өткізіп жібереді.
  sp.addEventListener('pointerdown', end, { once: true });
  $('sp-bg').addEventListener('animationend', end);
  const arm = () => setTimeout(end, 2600);
  if (!root.classList.contains('wait')) arm();
  else document.addEventListener('visibilitychange', function seen() {
    if (document.hidden) return;
    document.removeEventListener('visibilitychange', seen);
    arm();
  });
}
runSplash();

// Тексеру беті: мекенжайдың соңына ?d қосса, телефонның күйі басты бетте жазылып шығады.
if (/[?&]d\b/.test(location.search)) {
  setTimeout(async () => {
    const sp = window.__sp || {};
    const flag = (k) => { try { return sessionStorage.getItem(k) || '-'; } catch { return 'x'; } };
    let keys = [];
    try { keys = await caches.keys(); } catch { /* кэш жабық */ }
    const el = $('dbg');
    el.textContent = [
      'trimo ' + APP_V,
      'html: ' + (document.documentElement.className || '-'),
      'reduce: ' + matchMedia('(prefers-reduced-motion: reduce)').matches + ' · hidden: ' + sp.hidden,
      'anim: ' + ((sp.log || []).join(' ') || 'none'),
      'before reload: ' + flag('trimo-log'),
      'skip: ' + flag('trimo-skip') + ' · coi: ' + flag('trimo-coi') + ' · iso: ' + self.crossOriginIsolated,
      'sw: ' + !!navigator.serviceWorker?.controller + ' · ' + keys.join(','),
      'app: ' + isStandalone + ' · ' + window.innerWidth + 'x' + window.innerHeight,
      'err: ' + ((sp.err || []).join(' | ') || 'none'),
      navigator.userAgent.replace(/Mozilla\/5\.0 |\(KHTML, like Gecko\) /g, ''),
    ].join('\n');
    el.hidden = false;
  }, 3200);
}

requestAnimationFrame(tick);

// ---------- Қосымша етіп орнату ----------

const isStandalone = matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
const ua = navigator.userAgent;
const isIOS = /iPhone|iPad|iPod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const isAndroid = /Android/.test(ua);
let installPrompt = null;

window.addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault();
  installPrompt = e;
});
window.addEventListener('appinstalled', () => { $('install').hidden = true; });

function showInstallHelp() {
  const kind = isIOS ? 'ios' : isAndroid ? 'android' : 'pc';
  const steps = t('how.' + kind);
  const note = t('how.' + kind + '.note');
  const ol = $('how-steps');
  ol.textContent = '';
  for (const s of steps) {
    const li = document.createElement('li');
    li.textContent = s;
    ol.appendChild(li);
  }
  $('how-note').textContent = note;
  $('how-copy').textContent = t('how.copy');
  $('how').showModal();
}

$('install').hidden = isStandalone;
$('install').addEventListener('click', async () => {
  if (installPrompt) {
    installPrompt.prompt();
    await installPrompt.userChoice.catch(() => {});
    installPrompt = null;
    return;
  }
  showInstallHelp();
});
$('how-ok').addEventListener('click', () => $('how').close());
$('how-copy').addEventListener('click', async () => {
  try {
    await navigator.clipboard.writeText(location.origin + location.pathname);
    $('how-copy').textContent = t('how.copied');
  } catch {
    $('how-copy').textContent = location.origin + location.pathname;
  }
});

// Интернетсіз де ашылуы үшін. Жергілікті сынақта қоспаймыз.
if ('serviceWorker' in navigator && location.protocol === 'https:') {
  navigator.serviceWorker.register('sw.js').catch(() => {});
  // Сөзді тез тану үшін бет бір рет қайта жүктелуі керек. Мұны тек басты бетте,
  // адам әлі ештеңе баспаған кезде ғана жасаймыз.
  // Ашылу анимациясы біткенше күтеміз: ортасынан үзіліп, қайта басталмасын.
  let touched = false;
  splashDone.then(() => window.addEventListener('pointerdown', () => { touched = true; }, { once: true, capture: true }));
  const speedUp = () => splashDone.then(() => {
    if (self.crossOriginIsolated || !navigator.serviceWorker.controller || touched) return;
    if (!$('home').classList.contains('is-on') || sessionStorage.getItem('trimo-coi')) return;
    sessionStorage.setItem('trimo-coi', '1');
    sessionStorage.setItem('trimo-skip', '1'); // осы қайта жүктеуде анимация екінші рет ойнамасын
    sessionStorage.setItem('trimo-log', (window.__sp?.log || []).join(' ').slice(0, 400)); // тексеру беті үшін
    location.reload();
  });
  navigator.serviceWorker.addEventListener('controllerchange', speedUp);
  speedUp();
}

// Сынақ үшін: жергілікті мекенжайда ғана ашық.
if (['localhost', '127.0.0.1'].includes(location.hostname)) window.__trimo = { S, openFile, activeCuts, outDuration, addText, setTab: openTool, openTool, closeTool, selectText, runSubs, openStyle, openWrite, applyTpl, seek, time: () => scrub, video: () => v, splitHere, deletePiece, pieceAt, setLang, t, paint, hist, stepHist, commit, swap: (on) => { swapOk = on; standbyAt = -2; }, getBoxes: () => ovBoxes, thumbs: () => thumbs.filter(Boolean).length, TEMPLATES };
