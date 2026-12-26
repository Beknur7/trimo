// Дыбыс қоры мен дыбыс жолдары: музыка, дыбыс эффектісі, телефоннан жүктелген файл. Экранға тимейді.
import { t } from '../i18n.js';
import { outTime, S, T } from './core.js';

// ---------- Қор ----------
// Файлдары audio/music мен audio/sfx ішінде, бәрі CC0 (audio/CREDITS.md). len: ұзақтығы, секунд.

export const MUSIC = ['goodvibe', 'uplift', 'lofi', 'cinelofi', 'guitar', 'piano', 'synth', 'ambient'].map((key) => ({ key, kind: 'music', len: 90 }));
export const SFX = [
  ['whoosh', 0.43], ['swoosh', 2.08], ['swish', 0.51], ['whip', 0.27], ['pop', 0.25], ['plop', 0.24], ['punch', 0.28], ['hit', 0.45],
  ['boom', 2.15], ['ding', 0.75], ['bell', 0.32], ['click', 0.12], ['camera', 0.29], ['sparkle', 1.85], ['glitch', 2], ['cash', 1.82],
  ['scratch', 1.44], ['wrong', 0.6], ['tada', 1.71], ['rimshot', 1.51],
].map(([key, len]) => ({ key, kind: 'sfx', len }));

const buffers = new Map(); // кілт → ашылған дыбыс (AudioBuffer)
const waiting = new Map();
let decoder = null;
let userN = 0;
export let soundRev = 0; // жаңа дыбыс ашылған сайын өседі: ойнатқыш жолдарды қайта қояды

export const soundBuf = (key) => buffers.get(key) || null;

function decode(bytes) {
  const Ctx = window.OfflineAudioContext || window.webkitOfflineAudioContext;
  if (!Ctx) return Promise.reject(new Error('no audio'));
  decoder ||= new Ctx(2, 1, 44100);
  return new Promise((ok, bad) => {
    const p = decoder.decodeAudioData(bytes, ok, bad);
    if (p && p.catch) p.catch(bad);
  });
}
function keep(key, buf) {
  buffers.set(key, buf);
  soundRev++;
  return buf;
}

// Қордағы дыбысты жүктеп ашады. Бір рет ашылғаны жадта қалады.
export function loadSound(key) {
  if (buffers.has(key)) return Promise.resolve(buffers.get(key));
  const it = [...MUSIC, ...SFX].find((x) => x.key === key);
  if (!it) return Promise.reject(new Error('sound ' + key));
  if (!waiting.has(key)) {
    waiting.set(key, window.fetch(`audio/${it.kind}/${it.key}.mp3`)
      .then((r) => { if (!r.ok) throw new Error('sound ' + r.status); return r.arrayBuffer(); })
      .then(decode)
      .then((buf) => keep(key, buf))
      .finally(() => waiting.delete(key)));
  }
  return waiting.get(key);
}

// Телефондағы файлды ашады, оған берілген кілтті қайтарады.
export async function loadFileSound(file) {
  const buf = await decode(await file.arrayBuffer());
  const key = 'u' + (++userN);
  keep(key, buf);
  files[key] = file;
  return key;
}
// Телефоннан ашылған дыбыстардың файлдары: жобамен бірге сақталады (projects.js), сосын сол кілтімен орнына келеді.
const files = {};
export const userFile = (key) => files[key] || null;
export async function restoreFileSound(key, file) {
  keep(key, await decode(await file.arrayBuffer()));
  files[key] = file;
  userN = Math.max(userN, Number(key.slice(1)) || 0);
}

// ---------- Дыбыс жолдары ----------
// Жол: { id, kind, key, name, start, end (таймлайн уақыты), off (дыбыстың қай секундынан басталады), len, vol (0..200) }.

export const selTrack = () => S.sound.tracks.find((x) => x.id === S.trackSel) || null;
export const trackName = (tr) => tr.name || t((tr.kind === 'music' ? 'mu.' : 'fx.') + tr.key);

function showTrack(tr) {
  S.sound.tracks.push(tr);
  S.trackSel = tr.id;
  S.tab = 'track';
  S.sheet = null;
  S.piece = null;
}

// Дыбысты сызық тұрған жерге қояды. Музыка видеоның соңында тұрса, басынан бастап қойылады.
export function placeTrack(kind, key, name = '') {
  const buf = buffers.get(key);
  if (!buf) return;
  let start = Math.min(T.scrub, Math.max(0, S.duration - 0.3));
  if (kind === 'music' && S.duration - start < 1.5) start = 0;
  showTrack({ id: S.nextId++, kind, key, name, start, end: Math.min(S.duration, start + buf.duration), off: 0, len: buf.duration, vol: kind === 'music' ? 50 : 100 });
}

export function removeTrack() {
  S.sound.tracks = S.sound.tracks.filter((x) => x.id !== S.trackSel);
  S.trackSel = null;
  S.tab = null;
  S.sheet = null;
}

// Көшірме өзінен кейін қойылады; сыймаса, сол жерде қалады.
export function copyTrack() {
  const tr = selTrack();
  if (!tr) return;
  const d = tr.end - tr.start;
  const start = tr.end + d <= S.duration ? tr.end : tr.start;
  showTrack({ ...tr, id: S.nextId++, start, end: start + d });
}

// Жолдарды ctx уақытына қояды: ctx-тің at сәті дайын видеоның from секундына сәйкес келеді (until: қай секундқа дейін керек).
// Дыбыс кесілген жерлерде үзілмейді: жолдың басы мен соңы дайын видеоның уақытына аударылады, арасы тұтас ойнайды.
export function scheduleTracks(ctx, dest, from, at, until = Number.POSITIVE_INFINITY) {
  const live = [];
  for (const tr of S.sound.tracks) {
    const buf = buffers.get(tr.key);
    const a = outTime(tr.start), b = outTime(tr.end);
    if (!buf || b - a < 0.05 || b <= from + 0.01 || a >= until) continue;
    const skip = Math.max(0, from - a);
    const t0 = at + Math.max(0, a - from);
    const dur = b - a - skip;
    const vol = tr.vol / 100;
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const g = ctx.createGain();
    // Басы мен соңы жұмсарады: шертпе шықпайды, музыка кенет үзілмейді.
    if (skip > 0) g.gain.setValueAtTime(vol, t0);
    else { g.gain.setValueAtTime(0, t0); g.gain.linearRampToValueAtTime(vol, t0 + 0.015); }
    const fade = Math.min(tr.kind === 'music' ? 0.6 : 0.03, (b - a) / 2);
    g.gain.setValueAtTime(vol, Math.max(t0 + 0.016, t0 + dur - fade));
    g.gain.linearRampToValueAtTime(0, t0 + dur);
    src.connect(g);
    g.connect(dest);
    src.start(t0, tr.off + skip, dur);
    live.push(src);
  }
  return live;
}
