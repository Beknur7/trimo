// Артқа қайтару мен қайта жасау: күйдің көшірмелері.
import { loadFont } from '../text.js';
import { $, S } from './core.js';
import { compose } from './clips.js';
import { applyFmt } from './frame.js';
import { resegment } from './editor.js';
import { v } from './play.js';
import { clipDrag } from './pieces.js';
import { selDrag } from './selbar.js';

// ---------- Артқа қайтару ----------
// Әр әрекеттен кейін монтаждың күйі сақталады: кесінділер, бөлу белгілері, мәтіндер, субтитр.
// Қай жерде не өзгергенін бөлек қадағаламаймыз: саусақ көтерілген сайын күйді алдыңғысымен салыстырамыз.

export const hist = { list: [], at: -1 };

function takeSnap() {
  const { lines, words, edited, timed, style } = S.subs;
  return {
    key: JSON.stringify({
      segs: S.segs.map((g) => [g.src, g.in, g.out]),
      layer: S.layer, marks: S.marks, pauses: S.pauses, retakes: S.retakes, useRetakes: S.useRetakes, strength: S.strength,
      texts: S.texts, subs: { lines, words, edited, timed, style }, shade: S.shade, look: S.look, sound: S.sound, pics: S.pics, bands: S.bands, fx: S.fx, speed: S.speed, fmt: S.fmt, pack: S.pack, trans: S.trans,
    }),
    sel: S.sel, subSel: S.subSel,
  };
}

function histUi() {
  $('undo').disabled = hist.at <= 0;
  $('redo').disabled = hist.at >= hist.list.length - 1;
}

export function histReset() {
  hist.list = [takeSnap()];
  hist.at = 0;
  histUi();
}

export function commit() {
  if (hist.at < 0 || !$('editor').classList.contains('is-on') || clipDrag || selDrag) return;
  const now = takeSnap();
  if (hist.list[hist.at].key === now.key) { hist.list[hist.at] = now; return; }
  hist.list.length = hist.at + 1;
  hist.list.push(now);
  if (hist.list.length > 80) hist.list.shift();
  hist.at = hist.list.length - 1;
  histUi();
  watcher?.();
}

function applySnap(snap) {
  const d = JSON.parse(snap.key);
  // Видеоның өзі тарихта сақталмайды, тек реті: қосылған видео жадта қала береді.
  S.segs = d.segs.map(([src, a, b]) => ({ src, in: a, out: b, t0: 0 }));
  compose();
  S.layer = d.layer;
  S.marks = d.marks;
  S.pauses = d.pauses;
  S.retakes = d.retakes;
  S.useRetakes = d.useRetakes;
  S.strength = d.strength;
  $('strength').value = Math.round(d.strength * 100);
  $('retakes').checked = d.useRetakes;
  S.texts = d.texts;
  S.shade = d.shade;
  S.look = d.look;
  S.sound = d.sound;
  S.pics = d.pics;
  S.fx = d.fx;
  S.bands = d.bands || [];
  S.pack = d.pack || null;
  // Ескі жобада өту бүкіл видеоға ортақ еді (fx.trans): видеолардың жігіне көшіреміз.
  S.trans = d.trans || (d.fx.trans ? S.segs.slice(1).filter((g, i) => g.src !== S.segs[i].src || g.in < S.segs[i].out - 1e-3).map((g) => ({ at: g.t0, key: d.fx.trans, dur: d.fx.tdur || 0.6 })) : []);
  S.join = null;
  if (S.tab === 'band' && !S.bands.some((b) => b.id === S.bandSel)) S.tab = null;
  S.speed = d.speed;
  S.fmt = d.fmt || null;
  applyFmt();
  if (!S.pics.some((x) => x.id === S.picSel)) S.picSel = null;
  if (!S.sound.tracks.some((x) => x.id === S.trackSel)) S.trackSel = null;
  Object.assign(S.subs, d.subs);
  S.sel = S.texts.some((x) => x.id === snap.sel) ? snap.sel : null;
  S.subSel = S.subs.lines.some((x) => x.id === snap.subSel) ? snap.subSel : null;
  S.piece = null;
  S.sheet = null;
  document.activeElement?.blur?.();
  if (S.tab === 'clip') S.tab = null;
  if (S.tab === 'sub' && !S.subs.lines.length && !S.subBusy) S.tab = 'text';
  for (const x of S.texts) loadFont(x.font).catch(() => {});
  resegment();
}

export function stepHist(dir) {
  commit(); // әлі сақталмаған өзгеріс болса, алдымен соны жазамыз
  const to = hist.at + dir;
  if (to < 0 || to >= hist.list.length) return;
  v.pause();
  hist.at = to;
  applySnap(hist.list[to]);
  histUi();
  watcher?.();
}

// ---------- Жобаны сақтау (projects.js) ----------

let watcher = null; // күй өзгерген сайын шақырылады
export const onCommit = (fn) => { watcher = fn; };
export const snapKey = () => takeSnap().key;
// Сақталған күйді орнына қояды. map: сақталған кездегі видео нөмірі → қазір ашылғандағы нөмірі.
export function loadSnap(key, map) {
  const d = JSON.parse(key);
  d.segs = d.segs.filter((g) => map[g[0]]).map(([src, a, b]) => [map[src], a, b]);
  applySnap({ key: JSON.stringify(d), sel: null, subSel: null });
  histReset();
}

// Өзгеріс тынған соң тарихқа жазады.
let commitT = 0;
export const commitSoon = (ms) => () => { clearTimeout(commitT); commitT = setTimeout(commit, ms); };
