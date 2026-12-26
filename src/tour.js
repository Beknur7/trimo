// Қадамдық түсіндірме: редактор алғаш ашылғанда не қайда тұрғанын, не істейтінін бір-бірлеп көрсетеді.
import { t } from '../i18n.js';

// ---------- Түсіндірме ----------
// Әр қадам экрандағы бір жерді жарық қалдырып, қасына тақырып пен қысқа жазу қояды.
// Алғаш рет өзі шығады (localStorage), кейін жоғарыдағы «?» батырмасымен қайта ашылады.

const KEY = 'trimo-tour3';
// Қадамдар реті экрандағы жұмыс ретімен бірдей: таспа, бөліктер, құралдар, сақтау.
// Жазулары i18n.js ішінде: 'tour.K.h' тақырыбы, 'tour.K' түсіндірмесі (K: KEYS-тегі сол қадамның кілті).
const STEPS = ['.tlw', '#play', '.tlw', '.tlw', '.tlw', '#tl-add', '#tab-pack', '#tab-cut', '#tab-split', '#tab-text', '#tab-sub', '#tab-sound', '#tab-layer', '#tab-look', '#tab-fx', '.bar-r', '#full', '#save'];
const KEYS = [1, 2, 3, 4, 'band', 5, 'pack', 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16];
const WIDE = new Set(['.tlw']);
let el = null;
let at = 0;

function place() {
  const target = document.querySelector(STEPS[at]);
  target.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  const r = target.getBoundingClientRect();
  const pad = WIDE.has(STEPS[at]) ? 0 : 5;
  const hole = el.querySelector('.tour-hole');
  Object.assign(hole.style, { left: (r.left - pad) + 'px', top: (r.top - pad) + 'px', width: (r.width + pad * 2) + 'px', height: (r.height + pad * 2) + 'px' });
  const card = el.querySelector('.tour-card');
  const last = at === STEPS.length - 1;
  el.querySelector('.tour-n').textContent = `${at + 1} / ${STEPS.length}`;
  el.querySelector('.tour-h').textContent = t(`tour.${KEYS[at]}.h`);
  el.querySelector('.tour-t').textContent = t('tour.' + KEYS[at]);
  el.querySelector('.tour-skip').textContent = t('tour.skip');
  el.querySelector('.tour-skip').hidden = last;
  el.querySelector('.tour-prev').textContent = t('tour.prev');
  el.querySelector('.tour-prev').hidden = at === 0;
  el.querySelector('.tour-next').textContent = t(last ? 'tour.ok' : 'tour.next');
  // Жазу жарық жердің бос жағына қойылады: төменде тұрса үстіне, жоғарыда тұрса астына.
  const below = r.top + r.height / 2 < window.innerHeight / 2;
  card.style.top = below ? (r.bottom + pad + 14) + 'px' : '';
  card.style.bottom = below ? '' : (window.innerHeight - r.top + pad + 14) + 'px';
}

function close() {
  try { localStorage.setItem(KEY, '1'); } catch { /* жеке режим: келесі жолы тағы көрсетіледі */ }
  window.removeEventListener('resize', place);
  el?.remove();
  el = null;
}

export function startTour() {
  if (el) return;
  at = 0;
  el = document.createElement('div');
  el.className = 'tour';
  el.innerHTML = '<i class="tour-hole"></i><div class="tour-card" role="dialog" aria-live="polite"><p class="tour-n"></p><p class="tour-h"></p><p class="tour-t"></p>'
    + '<div class="tour-btns"><button type="button" class="tour-skip"></button><span></span><button type="button" class="tour-prev"></button><button type="button" class="tour-next"></button></div></div>';
  el.querySelector('.tour-skip').addEventListener('click', close);
  el.querySelector('.tour-prev').addEventListener('click', () => { at = Math.max(0, at - 1); place(); });
  el.querySelector('.tour-next').addEventListener('click', () => { if (++at >= STEPS.length) close(); else place(); });
  document.body.appendChild(el);
  window.addEventListener('resize', place);
  place();
}

// Редактор ашылғанда шақырылады. Автомат сынақта кедергі болмасын деп тек мекенжайда ?tour тұрса шығады.
export function maybeTour() {
  let seen = false;
  try { seen = !!localStorage.getItem(KEY); } catch { /* сақтай алмаймыз */ }
  const forced = /[?&]tour\b/.test(location.search);
  if ((seen || navigator.webdriver) && !forced) return;
  setTimeout(() => { if (document.getElementById('editor').classList.contains('is-on') && !document.getElementById('dock').hidden) startTour(); }, 600);
}
