// Фон парағы #sh-bg: кадрдағы адам қалады, артындағы фон бұлдырайды не бір түске боялады. Таймлайндағы 'bg' жолағын өзгертеді (bands.js).
import { t } from '../i18n.js';
import { cur, dropBand, put } from './bands.js';
import { $, toast } from './core.js';
import { refreshUi } from './tools.js';
import { cutReady, loadCutout } from './cutout.js';
import { BGS } from './fx.js';

// ---------- Фон парағы ----------

let state = null; // 'load': модель жүктеліп жатыр

export function fillBg() {
  const bg = cur('bg');
  for (const b of $('bg-list').children) b.setAttribute('aria-pressed', String((b.dataset.key || null) === bg.key));
  const blur = bg.key === 'blur';
  $('bg-pow').value = Math.round(bg.pow * 100);
  $('bg-pow').disabled = !blur;
  $('bg-range').classList.toggle('is-off', !blur);
  $('bg-note').textContent = t(state === 'load' ? 'bg.load' : 'bg.hint');
}

function pick(key) {
  const band = put('bg', { key });
  refreshUi();
  if (!key || cutReady()) return;
  state = 'load';
  fillBg();
  loadCutout().then(() => {
    state = null;
    fillBg();
  }, () => {
    // Модель жүктелмесе, таңдау алынады: істемейтін күй қалмайды.
    state = null;
    if (band) dropBand(band);
    refreshUi();
    toast(t('bg.err'));
  });
}

export function buildBgUi() {
  for (const key of [null, ...Object.keys(BGS)]) {
    const b = document.createElement('button');
    b.type = 'button';
    if (key) b.dataset.key = key;
    b.dataset.i18n = key ? 'bg.' + key : 'lk.none';
    b.addEventListener('click', () => pick(key));
    $('bg-list').appendChild(b);
  }
  $('bg-pow').addEventListener('input', (e) => { put('bg', { pow: Number(e.target.value) / 100 }); });
}
