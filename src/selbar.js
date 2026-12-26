// Таймлайндағы ақ жақтау: таңдалған мәтінді, субтитр жолын, фотоны не дыбыс жолын жылжыту, шетінен тартып ұзарту.
import { selBand } from './bands.js';
import { $, laneList, PPS, S, tabLane, TEXT_ROWS, textRows, TL } from './core.js';
import { selPic } from './pics.js';
import { v } from './play.js';
import { selTrack } from './sound.js';
import { padW } from './timeline.js';
import { clamp, selText } from './tools.js';

// ---------- Таңдалған жолақ ----------

const selEl = $('tl-sel');
export let selDrag = null;

export function selItem() {
  if (S.tab === 'text') return selText();
  if (S.tab === 'sub') return S.subs.lines.find((l) => l.id === S.subSel) || null;
  if (S.tab === 'track') return selTrack();
  if (S.tab === 'pic') return selPic();
  if (S.tab === 'band') return selBand();
  return null;
}

// Мәтіннің өз қатарындағы (қабат жолағының өз түріндегі) көршілері: одан әрі жылжымайды, сондықтан бірінің үстіне бірі шықпайды.
function rowGap(it) {
  let lo = 0, hi = S.duration;
  for (const k of (S.tab === 'band' ? S.bands : S.texts)) {
    if (k === it || k.row !== it.row || k.kind !== it.kind) continue;
    if (k.end <= it.start + 1e-6) lo = Math.max(lo, k.end);
    else if (k.start >= it.end - 1e-6) hi = Math.min(hi, k.start);
  }
  return [lo, hi];
}

export function placeSel() {
  const it = selItem();
  selEl.hidden = !it;
  if (!it) return;
  selEl.style.left = (padW + it.start * PPS) + 'px';
  selEl.style.width = Math.max(8, (it.end - it.start) * PPS) + 'px';
  const row = S.tab === 'text' ? textRows().of[it.id] : 0; // мәтіннің өз қатары
  const kind = tabLane();
  const ln = laneList().find((x) => x.kind === kind && x.row === row);
  selEl.style.top = (ln ? ln.y : 0) + 'px';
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
  if (S.tab === 'text' || S.tab === 'band') [lo, hi] = rowGap(it);
  selDrag = { it, mode: e.target.dataset.h || 'm', x: e.clientX, y: e.clientY, row: it.row, s: it.start, e: it.end, lo, hi, track: S.tab === 'track', off: it.off };
  try { selEl.setPointerCapture(e.pointerId); } catch { /* міндетті емес */ }
});
selEl.addEventListener('pointermove', (e) => {
  const d = selDrag;
  if (!d) return;
  const dt = (e.clientX - d.x) / PPS;
  const MIN = 0.2;
  if (d.mode === 'l') {
    // Дыбыс жолының сол шетін тартқанда дыбыстың өзі орнында қалады: тек қай жерінен басталатыны өзгереді.
    d.it.start = clamp(d.s + dt, d.track ? Math.max(0, d.s - d.off) : d.lo, d.e - MIN);
    if (d.track) d.it.off = Math.max(0, d.off + d.it.start - d.s);
  } else if (d.mode === 'r') {
    d.it.end = clamp(d.e + dt, d.s + MIN, d.track ? Math.min(S.duration, d.s + d.it.len - d.off) : d.hi);
  } else {
    if (S.tab === 'text') {
      // Жоғары не төмен анық тартса (22 px-тен артық), мәтін көрші қатарға көшеді, егер ол жер бос болса.
      const dy = e.clientY - d.y;
      const want = clamp(d.row + Math.trunc((dy + Math.sign(dy) * 8) / TL.lane), 0, Math.min(TEXT_ROWS - 1, textRows().n));
      if (want !== d.it.row && !S.texts.some((k) => k !== d.it && k.row === want && k.start < d.it.end && k.end > d.it.start)) {
        d.it.row = want;
        textRows();
        [d.lo, d.hi] = rowGap(d.it);
      }
    }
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
