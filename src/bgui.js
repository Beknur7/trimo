// Фон парағы #sh-bg: кадрдағы адам қалады, артындағы фон бұлдырайды не бір түске боялады. Күйі S.fx.bg.
import { t } from '../i18n.js';
import { $, S, toast } from './core.js';
import { cutReady, loadCutout } from './cutout.js';
import { BGS } from './fx.js';

// ---------- Фон парағы ----------

let state = null; // 'load': модель жүктеліп жатыр

export function fillBg() {
  for (const b of $('bg-list').children) b.setAttribute('aria-pressed', String((b.dataset.key || null) === (S.fx.bg || null)));
  const blur = S.fx.bg === 'blur';
  $('bg-pow').value = Math.round((S.fx.bgpow ?? 0.6) * 100);
  $('bg-pow').disabled = !blur;
  $('bg-range').classList.toggle('is-off', !blur);
  $('bg-note').textContent = t(state === 'load' ? 'bg.load' : 'bg.hint');
}

function pick(key) {
  S.fx = { ...S.fx, bg: key, bgpow: S.fx.bgpow ?? 0.6 };
  fillBg();
  if (!key || cutReady()) return;
  state = 'load';
  fillBg();
  loadCutout().then(() => {
    state = null;
    fillBg();
  }, () => {
    // Модель жүктелмесе, таңдау алынады: істемейтін күй қалмайды.
    state = null;
    S.fx = { ...S.fx, bg: null };
    fillBg();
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
  $('bg-pow').addEventListener('input', (e) => { S.fx = { ...S.fx, bgpow: Number(e.target.value) / 100 }; });
}
