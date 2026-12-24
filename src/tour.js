// Бір реттік түсіндірме: редактор алғаш ашылғанда не қайда тұрғанын қадам-қадаммен көрсетеді.
import { t } from '../i18n.js';

// ---------- Түсіндірме ----------
// Әр қадам экрандағы бір жерді жарық қалдырып, қасына қысқа жазу қояды. Бір рет көрсетіледі (localStorage).

const KEY = 'trimo-tour';
const STEPS = ['.tlw', '.tlw', '.tlw', '#tl-add', '#dock', '#save'];
let el = null;
let at = 0;

function place() {
  const target = document.querySelector(STEPS[at]);
  const r = target.getBoundingClientRect();
  const pad = at < 3 ? 0 : 6;
  const hole = el.querySelector('.tour-hole');
  Object.assign(hole.style, { left: (r.left - pad) + 'px', top: (r.top - pad) + 'px', width: (r.width + pad * 2) + 'px', height: (r.height + pad * 2) + 'px' });
  const card = el.querySelector('.tour-card');
  el.querySelector('.tour-n').textContent = `${at + 1} / ${STEPS.length}`;
  el.querySelector('.tour-t').textContent = t('tour.' + (at + 1));
  el.querySelector('.tour-skip').textContent = t('tour.skip');
  el.querySelector('.tour-skip').hidden = at === STEPS.length - 1;
  el.querySelector('.tour-next').textContent = t(at === STEPS.length - 1 ? 'tour.ok' : 'tour.next');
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
  el.innerHTML = '<i class="tour-hole"></i><div class="tour-card" role="dialog" aria-live="polite"><p class="tour-n"></p><p class="tour-t"></p><div class="tour-btns"><button type="button" class="tour-skip"></button><button type="button" class="tour-next"></button></div></div>';
  el.querySelector('.tour-skip').addEventListener('click', close);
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
  setTimeout(() => { if (document.getElementById('editor').classList.contains('is-on')) startTour(); }, 600);
}
