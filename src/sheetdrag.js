// Мәтін парағын (#sh-style) қолмен көтеру-түсіру: үстіндегі тұтқаны жоғары тартса не басса парақ биіктейді (.tall),
// ішіндегісі тігінен айналады. Жабылғанда не пернетақта шыққанда қайта аласарады.
import { $ } from './core.js';

const sheet = $('sh-style'), grip = $('st-grip');
let drag = null; // { y, h, lo, hi, moved }

export const sheetTall = () => sheet.classList.contains('tall');

export function setTall(on) {
  sheet.classList.remove('drag');
  sheet.style.height = '';
  sheet.classList.toggle('tall', on);
  grip.setAttribute('aria-expanded', String(on));
}

// Пернетақта шыққанда (textui.js liftSheet шақырады): биік парақ экраннан асып кетер еді, сондықтан аласарады,
// ал жазылып жатқан өріс парақтың көрінетін жеріне келтіріледі.
export function keyboardUp() {
  if (sheet.hidden) return;
  setTall(false);
  setTimeout(() => { const el = document.activeElement; if (el && sheet.contains(el)) el.scrollIntoView({ block: 'nearest' }); }, 260);
}

// Аласа мен биік күйдің нақты биіктігі (CSS-тен): сүйреу осы екеуінің арасында жүреді.
function bounds() {
  const was = sheetTall();
  sheet.classList.add('drag'); // өлшегенде анимация жүрмесін
  sheet.style.height = '';
  sheet.classList.remove('tall');
  const lo = sheet.offsetHeight;
  sheet.classList.add('tall');
  const hi = sheet.offsetHeight;
  sheet.classList.toggle('tall', was);
  return { lo, hi };
}

export function buildSheetDrag() {
  grip.addEventListener('pointerdown', (e) => {
    drag = { y: e.clientY, h: sheet.offsetHeight, ...bounds(), moved: false };
    try { grip.setPointerCapture(e.pointerId); } catch { /* міндетті емес */ }
    e.preventDefault();
  });
  grip.addEventListener('pointermove', (e) => {
    if (!drag) return;
    const dy = drag.y - e.clientY;
    if (Math.abs(dy) > 4) drag.moved = true;
    if (drag.moved) sheet.style.height = Math.max(drag.lo, Math.min(drag.hi, drag.h + dy)) + 'px';
  });
  const end = (e, cancelled) => {
    if (!drag) return;
    const d = drag;
    drag = null;
    const dy = d.y - e.clientY;
    if (cancelled) setTall(sheetTall());
    else if (!d.moved) setTall(!sheetTall());
    else if (Math.abs(dy) > 24) setTall(dy > 0); // қай жаққа тартса, сол жаққа кетеді
    else setTall(sheet.offsetHeight > (d.lo + d.hi) / 2);
  };
  grip.addEventListener('pointerup', (e) => end(e, false));
  grip.addEventListener('pointercancel', (e) => end(e, true));
  new MutationObserver(() => { if (sheet.hidden) setTall(false); }).observe(sheet, { attributes: true, attributeFilter: ['hidden'] });
}
