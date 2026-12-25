// Кіру нүктесі: батырмалар мен қимылдарды байлайды, тілді қояды, бәрін іске қосады. Қай нәрсе қай файлда екені: CLAUDE.md.
import { getLang, onLang, setLang, t } from './i18n.js';
import { TEMPLATES } from './text.js';
import { $, activeCuts, outDuration, PPS, S, show, T, tl, toast } from './src/core.js';
import { locate } from './src/clips.js';
import { copyPiece, copyText } from './src/copy.js';
import { onPieceEnd, onPieceMove, onPiecePress, pieceDrag } from './src/dragpiece.js';
import { addFile, openFile } from './src/open.js';
import { paint, rebuild, recut, refreshStats, toggleCut } from './src/editor.js';
import { pillCut, pushSeek, resetPill, seek, setPlaying, tick, togglePlay, v, vb } from './src/play.js';
import { layoutTimeline } from './src/timeline.js';
import { stopThumbs } from './src/thumbs.js';
import { deletePiece, onTimelineClick, pieceAt, shiftPiece, splitHere } from './src/pieces.js';
import { selItem } from './src/selbar.js';
import { copyTrack, removeTrack, soundBuf } from './src/sound.js';
import { buildSoundUi, openSounds } from './src/soundui.js';
import {
  addText, applyTpl, buildStyleUi, clamp, closeTool, liftSheet, openStyle, openTool, openWrite, refreshUi,
  removeText, selectText,
} from './src/tools.js';
import { clearSubs, removeLine, runSubs, stepSub, stopSubs } from './src/subtitles.js';
import { buildShadeUi } from './src/shade.js';
import { addPicFile, copyPic, nextShape, removePic, togglePicCut } from './src/pics.js';
import { buildBgUi } from './src/bgui.js';
import { buildOutUi, ensureFollow } from './src/outui.js';
import { buildCoverUi, openCover } from './src/cover.js';
import { buildLookUi, openLook } from './src/lookui.js';
import { buildFxUi } from './src/fxui.js';
import { startTour } from './src/tour.js';
import { drawOverlay, ovBoxes } from './src/overlay.js';
import { nextSafe, safeMode } from './src/safe.js';
import { openExport, runExport } from './src/export.js';
import { commit, commitSoon, hist, stepHist } from './src/history.js';
import './src/shell.js';

// ---------- Оқиғалар ----------

$('file').addEventListener('change', (e) => openFile(e.target.files[0]));
$('file2').addEventListener('change', (e) => addFile(e.target.files[0]).then(ensureFollow));

const home = $('home');
home.addEventListener('dragover', (e) => { e.preventDefault(); home.classList.add('drag'); });
home.addEventListener('dragleave', () => home.classList.remove('drag'));
home.addEventListener('drop', (e) => {
  e.preventDefault();
  home.classList.remove('drag');
  const f = [...(e.dataTransfer?.files || [])].find((x) => x.type.startsWith('video/'));
  if (f) openFile(f);
});

$('back').addEventListener('click', () => { v.pause(); stopThumbs(); show('home'); });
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
  if (!tl.clientWidth || (T.lastProg >= 0 && Math.abs(x - T.lastProg) < 1)) return; // таймлайн жасырулы (толық экран) не өзіміз жылжыттық
  T.userScrollAt = performance.now();
  if (!v.paused) v.pause();
  T.scrub = clamp(x / PPS, 0, S.duration);
  pushSeek();
}, { passive: true });
const holdTl = (on) => () => { T.held = on; if (on) { T.lastProg = -1; if (!v.paused) v.pause(); } else T.userScrollAt = performance.now(); };
tl.addEventListener('touchstart', holdTl(true), { passive: true });
tl.addEventListener('touchend', holdTl(false), { passive: true });
tl.addEventListener('touchcancel', holdTl(false), { passive: true });
tl.addEventListener('wheel', () => { T.lastProg = -1; }, { passive: true });
// Тінтуірмен де сүйреп жылжытуға болады.
let mouseDrag = null;
tl.addEventListener('pointerdown', (e) => {
  if (e.pointerType !== 'mouse' || e.target.closest('#tl-sel, #tl-clip')) return;
  mouseDrag = { x: e.clientX, sl: tl.scrollLeft, moved: false };
});
window.addEventListener('pointermove', (e) => {
  if (!mouseDrag || pieceDrag) return;
  if (!mouseDrag.moved && Math.abs(e.clientX - mouseDrag.x) < 4) return;
  mouseDrag.moved = true;
  T.lastProg = -1;
  tl.scrollLeft = mouseDrag.sl - (e.clientX - mouseDrag.x);
});
window.addEventListener('pointerup', () => {
  if (mouseDrag?.moved) tl.addEventListener('click', (e) => e.stopImmediatePropagation(), { capture: true, once: true });
  mouseDrag = null;
});
// Бөлікті басып тұрып сүйреу.
tl.addEventListener('pointerdown', onPiecePress);
tl.addEventListener('touchmove', onPieceMove, { passive: false });
tl.addEventListener('contextmenu', (e) => e.preventDefault());
window.addEventListener('pointermove', onPieceMove);
for (const ev of ['pointerup', 'touchend', 'touchcancel']) window.addEventListener(ev, () => { const was = pieceDrag; onPieceEnd(); if (was) commit(); });
window.addEventListener('pointercancel', (e) => { if (!pieceDrag || e.pointerType === 'mouse') { const was = pieceDrag; onPieceEnd(); if (was) commit(); } });
window.addEventListener('resize', () => { layoutTimeline(); liftSheet(); });
window.visualViewport?.addEventListener('resize', liftSheet);
window.visualViewport?.addEventListener('scroll', liftSheet);

$('undo').addEventListener('click', () => stepHist(-1));
$('redo').addEventListener('click', () => stepHist(1));
// Саусақ көтерілгенде, мән таңдалғанда, жазу тоқтағанда күй тарихқа жазылады.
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
$('tab-sub').addEventListener('click', () => { v.pause(); openTool('sub'); });
$('tab-split').addEventListener('click', splitHere);
$('cl-split').addEventListener('click', splitHere);
$('cl-del').addEventListener('click', deletePiece);
$('cl-copy').addEventListener('click', () => { copyPiece(); commit(); });
$('tx-copy').addEventListener('click', () => { copyText(); commit(); });
$('cl-left').addEventListener('click', () => { shiftPiece(-1); commit(); });
$('cl-right').addEventListener('click', () => { shiftPiece(1); commit(); });
for (const b of document.querySelectorAll('[data-back]')) b.addEventListener('click', closeTool);
$('tx-add').addEventListener('click', addText);
$('tx-write').addEventListener('click', () => openWrite());
$('tx-style').addEventListener('click', openStyle);
// «Авто субтитр»: субтитр бар болса, қазіргі жолы таңдалады; жоқ болса, жасауды ұсынады.
$('tx-auto').addEventListener('click', () => { v.pause(); S.tab = 'sub'; S.sheet = null; refreshUi(); });
$('tx-del').addEventListener('click', () => { if (S.tab === 'sub') removeLine(); else removeText(); });
$('sb-clear').addEventListener('click', () => { clearSubs(); S.tab = 'text'; refreshUi(); });
// Қабат: видеоның үстіне түсетін нәрселер.
buildShadeUi();
$('tab-layer').addEventListener('click', () => openTool('layer'));
$('ly-shade').addEventListener('click', () => { S.sheet = 'shade'; refreshUi(); });
buildBgUi();
buildOutUi();
buildCoverUi();
$('ly-bg').addEventListener('click', () => { S.sheet = 'bg'; refreshUi(); });
$('bg-ok').addEventListener('click', () => { S.sheet = null; refreshUi(); });
$('pc-cut').addEventListener('click', async () => { const job = togglePicCut(); refreshUi(); await job; refreshUi(); commit(); });
$('sd-ok').addEventListener('click', () => { S.sheet = null; refreshUi(); });
$('pic-file').addEventListener('change', async (e) => {
  const f = e.target.files[0];
  e.target.value = '';
  v.pause();
  if (await addPicFile(f)) { refreshUi(); commit(); }
});
$('pc-shape').addEventListener('click', () => { nextShape(); commit(); });
$('pc-copy').addEventListener('click', () => { copyPic(); refreshUi(); commit(); });
$('pc-del').addEventListener('click', () => { removePic(); refreshUi(); commit(); });
// Фильтр: түс пресеттері мен баптау.
buildLookUi();
$('tab-look').addEventListener('click', () => { closeTool(); S.sheet = 'look'; openLook(); refreshUi(); });
$('lk-ok').addEventListener('click', () => { S.sheet = null; refreshUi(); });
// Эффект: видеоға қозғалыс пен көңіл-күй, видеолар арасындағы өту, маска.
buildFxUi();
$('tab-fx').addEventListener('click', () => { closeTool(); S.sheet = 'fx'; refreshUi(); });
$('fx-ok').addEventListener('click', () => { S.sheet = null; refreshUi(); });
// Дыбыс: музыка, эффект, өз файлың, дауыс өңдеу; таңдалған дыбыс жолының құралдары.
buildSoundUi();
$('tab-sound').addEventListener('click', () => openTool('sound'));
$('so-music').addEventListener('click', () => openSounds('music'));
$('so-sfx').addEventListener('click', () => openSounds('sfx'));
$('so-voice').addEventListener('click', () => { S.sheet = 'mix'; refreshUi(); });
for (const id of ['sn-ok', 'mx-ok', 'vl-ok', 'out-ok']) $(id).addEventListener('click', () => { S.sheet = null; refreshUi(); });
$('tk-vol').addEventListener('click', () => { S.sheet = 'vol'; refreshUi(); });
$('tk-copy').addEventListener('click', () => { copyTrack(); refreshUi(); commit(); });
$('tk-del').addEventListener('click', () => { removeTrack(); refreshUi(); commit(); });
// Толық экран: тек видео мен ойнату жолағы қалады.
$('full').addEventListener('click', () => {
  if ($('editor').classList.toggle('is-full')) closeTool();
  layoutTimeline(); tl.scrollLeft = T.scrub * PPS; T.lastProg = tl.scrollLeft; // жасырылған таймлайнның айналдыруы 0-ге түседі: орнына қоямыз
});
// Обложка: таймлайнның басындағы батырма. Таймлайнның өз қимылдарына жетпеуі керек.
$('tl-cover').addEventListener('pointerdown', (e) => e.stopPropagation());
$('tl-cover').addEventListener('click', (e) => { e.stopPropagation(); openCover(); });
$('cv-ok').addEventListener('click', () => { $('cv-title').blur(); S.sheet = null; refreshUi(); });
// Жоғарғы батырма: формат пен сапа парағы.
$('res').addEventListener('click', () => { v.pause(); S.sheet = S.sheet === 'out' ? null : 'out'; refreshUi(); });
// Reels аймағы: Instagram жауып қалатын жерлер. Кезекпен: сызықты рамка, сары рамка, өшіру.
$('safe').addEventListener('click', () => {
  if (!nextSafe()) toast(t('safe.wide'));
  $('safe').setAttribute('aria-pressed', safeMode() ? 'true' : 'false');
  drawOverlay();
});
$('help').addEventListener('click', () => { v.pause(); closeTool(); startTour(); });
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
  resetPill(); // «Қайтару» жазуы жаңа тілде қайта қойылсын
  if (S.db) refreshStats();
});
setLang(getLang());

// ---------- Іске қосу ----------

requestAnimationFrame(tick);

// Сынақ үшін: жергілікті мекенжайда ғана ашық.
if (['localhost', '127.0.0.1'].includes(location.hostname)) window.__trimo = { S, openFile, activeCuts, outDuration, addText, setTab: openTool, openTool, closeTool, selectText, runSubs, openStyle, openWrite, applyTpl, seek, time: () => T.scrub, video: () => v, splitHere, deletePiece, pieceAt, setLang, t, paint, hist, stepHist, commit, swap: (on) => { T.swapOk = on; T.standbyAt = -2; }, getBoxes: () => ovBoxes, thumbs: () => S.srcs.flatMap((x) => x.thumbs).filter(Boolean).length, addFile, shiftPiece, locate, TEMPLATES, soundBuf };
