// «Формат пен сапа» парағы #sh-out: жоғарғы оң жақтағы батырма (#res) ашады.
// Формат: түпнұсқа не тік 9:16 (көлденең видео тік болады, кадр адамның соңынан жүреді). Сапа: сақталатын видеоның өлшемі.
import { t } from '../i18n.js';
import { $, S } from './core.js';
import { applyFmt, canTall, fillRes, outSize, sizes } from './frame.js';
import { trackAll } from './follow.js';
import { cutReady } from './cutout.js';
import { commit } from './history.js';
import { layoutTimeline } from './timeline.js';

let busy = null; // адам ізделіп жатса: 0..1
let failed = false;

function note() {
  if (!canTall()) return t('out.tallno');
  if (S.fmt !== 'tall') return t('out.hint');
  if (failed) return t('out.err');
  if (busy !== null) return cutReady() ? t('out.find').replace('{n}', Math.round(busy * 100)) : t('bg.load');
  return t('out.ok');
}

export function fillOut() {
  for (const b of $('out-fmt').children) {
    b.setAttribute('aria-pressed', String((b.dataset.fmt || null) === S.fmt));
    if (b.dataset.fmt === 'tall') b.disabled = !canTall();
  }
  $('out-note').textContent = note();
  for (const b of $('out-fps').children) b.setAttribute('aria-pressed', String((Number(b.dataset.fps) || null) === S.fps));
  for (const b of $('out-br').children) b.setAttribute('aria-pressed', String((b.dataset.br || null) === S.br));
  const box = $('out-q');
  box.textContent = '';
  const now = outSize();
  for (const s of sizes()) {
    const b = document.createElement('button');
    b.type = 'button';
    b.innerHTML = `<b>${s.label}</b><i>${s.w}×${s.h}</i>`;
    b.setAttribute('aria-pressed', String(s.q === now.q));
    b.addEventListener('click', () => { S.q = s.q; fillRes(); fillOut(); });
    box.appendChild(b);
  }
}

// Адамды іздеу фонда жүреді; біткенше кадр видеоның ортасынан алынады.
function find() {
  if (busy !== null) return;
  busy = 0;
  failed = false;
  trackAll((p) => { busy = p; if (S.sheet === 'out') $('out-note').textContent = note(); })
    .catch((e) => { console.error(e); failed = true; })
    .finally(() => { busy = null; if (S.sheet === 'out') $('out-note').textContent = note(); });
}

function pick(fmt) {
  if (fmt === 'tall' && !canTall()) return;
  S.fmt = fmt;
  applyFmt();
  layoutTimeline();
  if (fmt === 'tall') find();
  fillOut();
  commit();
}

// Тік пішін қосулы тұрғанда жаңа видео қосылса не артқа қайтарылса, талданбаған видео осы жерден талданады.
export function ensureFollow() {
  if (S.fmt === 'tall' && S.srcs.some((s) => !s.follow)) find();
}

export function buildOutUi() {
  for (const b of $('out-fmt').children) b.addEventListener('click', () => pick(b.dataset.fmt || null));
  // Кадр жиілігі мен файл сапасы монтаж емес, тек сақтауға әсер етеді (тарихқа түспейді, жобамен бірге сақталады).
  for (const b of $('out-fps').children) b.addEventListener('click', () => { S.fps = Number(b.dataset.fps) || null; fillOut(); });
  for (const b of $('out-br').children) b.addEventListener('click', () => { S.br = b.dataset.br || null; fillOut(); });
}
