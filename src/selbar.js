// Таймлайндағы ақ жақтау: таңдалған мәтінді, субтитр жолын, фотоны не дыбыс жолын жылжыту, шетінен тартып ұзарту.
import { $, lanes, PPS, S, textRows, TL, Y_LANE } from './core.js';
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
  return null;
}

export function placeSel() {
  const it = selItem();
  selEl.hidden = !it;
  if (!it) return;
  selEl.style.left = (padW + it.start * PPS) + 'px';
  selEl.style.width = Math.max(8, (it.end - it.start) * PPS) + 'px';
  const row = S.tab === 'text' ? textRows().of[it.id] : 0; // мәтіннің өз қатары
  selEl.style.top = (Y_LANE + (lanes().indexOf(S.tab) + row) * TL.lane) + 'px'; // құралдың аты мен жолақтың аты бірдей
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
  selDrag = { it, mode: e.target.dataset.h || 'm', x: e.clientX, s: it.start, e: it.end, lo, hi, track: S.tab === 'track', off: it.off };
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
