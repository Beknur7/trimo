// Редактордың өзегі: бастау, кесінділерді есептеу (paint, rebuild), санақ, батырмалардың күйі.
import { t } from '../i18n.js';
import { $, activeCuts, fmt, fmtSec, outDuration, S, show, T, tl } from './core.js';
import { fxOff } from './fx.js';
import { fillRes } from './frame.js';
import { resetCover } from './cover.js';
import { lookOff } from './look.js';
import { soundOff } from './voice.js';
import { maybeTour } from './tour.js';
import { autoPauses } from './clips.js';
import { pushSeek, resetPlayers, setPlaying } from './play.js';
import { buildThumbs } from './thumbs.js';
import { layoutTimeline, readColors } from './timeline.js';
import { pieceAt } from './pieces.js';
import { refreshUi } from './tools.js';
import { stopSubs } from './subtitles.js';
import { histReset } from './history.js';

// ---------- 2. Редактор ----------

export function startEditor() {
  S.fmt = null;
  fillRes();
  resetCover();
  S.layer = [];
  S.marks = [];
  S.piece = null;
  T.primed = false;
  T.scrub = 0;
  resetPlayers();
  S.strength = Number($('strength').value) / 100;
  S.useRetakes = true;
  $('retakes').checked = true;
  $('rt-row').hidden = !S.retakes.length;
  S.texts = [];
  S.sel = null;
  S.shade = { key: null, power: 0.7 };
  S.look = lookOff();
  S.sound = soundOff();
  S.trackSel = null;
  S.fx = fxOff();
  S.bands = [];
  S.bandSel = null;
  S.pack = null;
  S.trans = [];
  S.join = null;
  S.speed = 1;
  S.pics = [];
  S.picSel = null;
  $('editor').classList.remove('is-full');
  stopSubs();
  S.subs.lines = [];
  S.subs.words = null;
  S.subs.edited = false;
  S.subSel = null;
  $('sb-err').hidden = true;
  $('sb-hint').hidden = false;
  S.tab = null;
  S.sheet = null;
  T.scrub = 0;
  recut();
  show('editor');
  readColors();
  layoutTimeline();
  tl.scrollLeft = 0;
  T.lastProg = 0;
  refreshUi();
  setPlaying(false);
  buildThumbs();
  histReset();
  maybeTour();
}

// Таймлайнның құрамы өзгергеннен кейін (видео қосылды, бөлік көшті, артқа қайтарылды) бәрін соған келтіреді.
export function resegment() {
  S.piece = null;
  T.scrub = Math.min(T.scrub, S.duration);
  T.standbyAt = -2;
  T.lastProg = -1;
  layoutTimeline();
  rebuild();
  pushSeek();
  refreshUi();
}

export function recut() {
  S.pauses = autoPauses();
  rebuild();
}

// Қолмен жасалған өзгерістер қабаты: әр кесіндінің cut мәні true болса сол жер кесіледі,
// false болса автоматты кесінді (пауза, қайталау) сол жерде күшін жояды. Кесінділер қабаттаспайды.
// cut = null берілсе, сол аралық тазаланып, автоматты күйіне қайтады.
export function paint(a, b, cut) {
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
export function rebuild() {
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
  if (S.piece && S.tab === 'gap') {
    S.piece = null; // таңдалған қызыл жер өзгерді: таңдау алынады
    S.tab = null;
    refreshUi();
  } else if (S.piece) {
    S.piece = pieceAt((S.piece.start + S.piece.end) / 2);
    if (!S.piece && S.tab === 'clip') S.tab = null;
    refreshUi();
  }
}

// Кесіндіні қайтару не қайта кесу. Қолмен кесілген жер қайтарылғанда автоматты күйіне оралады.
export function toggleCut(c) {
  if (c.kind === 'manual') paint(c.start, c.end, null);
  else { const p = c.src || c; p.on = !p.on; }
  rebuild();
}

export function refreshStats() {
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
