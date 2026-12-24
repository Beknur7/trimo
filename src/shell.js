// Қабық: ашылу анимациясы, қосымша етіп орнату, интернетсіз жұмыс (service worker).
import { t } from '../i18n.js';
import { $ } from './core.js';

// ---------- Ашылу анимациясы ----------
// Логотип сызылып шығады, жанынан «trimo» ашылады, сосын екеуі жоғарғы бұрыштағы орнына барады.

// Анимацияның өзі styles.css ішінде, скриптке тәуелсіз жүреді. Мұнда тек біткен соң қабатты алып тастаймыз.
let splashEnded;
const splashDone = new Promise((r) => { splashEnded = r; });

function runSplash() {
  const sp = $('splash');
  const root = document.documentElement;
  let over = false;
  const end = () => {
    if (over) return;
    over = true;
    root.classList.add('no-splash');
    sp.remove();
    splashEnded();
  };
  if (root.classList.contains('no-splash')) { end(); return; }
  // Күткісі келмеген адам бір басып өткізіп жібереді.
  sp.addEventListener('pointerdown', end, { once: true });
  $('sp-bg').addEventListener('animationend', end);
  const arm = () => setTimeout(end, 2600);
  if (!root.classList.contains('wait')) arm();
  else document.addEventListener('visibilitychange', function seen() {
    if (document.hidden) return;
    document.removeEventListener('visibilitychange', seen);
    arm();
  });
}
runSplash();

// ---------- Қосымша етіп орнату ----------

const isStandalone = matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
const ua = navigator.userAgent;
const isIOS = /iPhone|iPad|iPod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const isAndroid = /Android/.test(ua);
let installPrompt = null;

window.addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault();
  installPrompt = e;
});
window.addEventListener('appinstalled', () => { $('install').hidden = true; });

function showInstallHelp() {
  const kind = isIOS ? 'ios' : isAndroid ? 'android' : 'pc';
  const steps = t('how.' + kind);
  const note = t('how.' + kind + '.note');
  const ol = $('how-steps');
  ol.textContent = '';
  for (const s of steps) {
    const li = document.createElement('li');
    li.textContent = s;
    ol.appendChild(li);
  }
  $('how-note').textContent = note;
  $('how-copy').textContent = t('how.copy');
  $('how').showModal();
}

$('install').hidden = isStandalone;
$('install').addEventListener('click', async () => {
  if (installPrompt) {
    installPrompt.prompt();
    await installPrompt.userChoice.catch(() => {});
    installPrompt = null;
    return;
  }
  showInstallHelp();
});
$('how-ok').addEventListener('click', () => $('how').close());
$('how-copy').addEventListener('click', async () => {
  try {
    await navigator.clipboard.writeText(location.origin + location.pathname);
    $('how-copy').textContent = t('how.copied');
  } catch {
    $('how-copy').textContent = location.origin + location.pathname;
  }
});

// Интернетсіз де ашылуы үшін. Жергілікті сынақта қоспаймыз.
if ('serviceWorker' in navigator && location.protocol === 'https:') {
  navigator.serviceWorker.register('sw.js').catch(() => {});
  // Сөзді тез тану үшін бет бір рет қайта жүктелуі керек. Мұны тек басты бетте,
  // адам әлі ештеңе баспаған кезде ғана жасаймыз.
  // Ашылу анимациясы біткенше күтеміз: ортасынан үзіліп, қайта басталмасын.
  let touched = false;
  splashDone.then(() => window.addEventListener('pointerdown', () => { touched = true; }, { once: true, capture: true }));
  const speedUp = () => splashDone.then(() => {
    if (self.crossOriginIsolated || !navigator.serviceWorker.controller || touched) return;
    if (!$('home').classList.contains('is-on') || sessionStorage.getItem('trimo-coi')) return;
    sessionStorage.setItem('trimo-coi', '1');
    sessionStorage.setItem('trimo-skip', '1'); // осы қайта жүктеуде анимация екінші рет ойнамасын
    location.reload();
  });
  navigator.serviceWorker.addEventListener('controllerchange', speedUp);
  speedUp();
}
