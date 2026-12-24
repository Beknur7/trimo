// Эффект парағы #sh-fx: үш қойынды (эффект, өту, маска), әрқайсысында тізім мен бір ползунок.
import { t } from '../i18n.js';
import { $, outTime, S } from './core.js';
import { EFFECTS, joins, MASKS, TRANS } from './fx.js';
import { seek, togglePlay, v } from './play.js';

// ---------- Эффект парағы ----------
// key: S.fx ішіндегі таңдау, val: ползунок өзгертетін мән, lo/hi: ползунктың екі шетіндегі жазу.

const TABS = {
  fx: { list: EFFECTS, pre: 'ef.', key: 'key', val: 'power', min: 0.1, max: 1, lo: 'sd.weak', hi: 'sd.strong' },
  trans: { list: TRANS, pre: 'tr.', key: 'trans', val: 'tdur', min: 0.2, max: 1.4, lo: 'vfx.short', hi: 'vfx.long' },
  mask: { list: MASKS, pre: 'mk.', key: 'mask', val: 'msize', min: 0.4, max: 1, lo: 'vfx.small', hi: 'vfx.big' },
};
let tab = 'fx';

export function fillFx() {
  const T = TABS[tab];
  for (const b of $('fx-tabs').children) b.setAttribute('aria-selected', String(b.dataset.tab === tab));
  for (const b of $('fx-list').children) {
    b.hidden = !!b.dataset.tab && b.dataset.tab !== tab;
    b.setAttribute('aria-pressed', String((b.dataset.key || null) === S.fx[T.key]));
  }
  const on = !!S.fx[T.key];
  $('fx-val').value = Math.round((S.fx[T.val] - T.min) / (T.max - T.min) * 100);
  $('fx-val').disabled = !on;
  $('fx-range').classList.toggle('is-off', !on);
  $('fx-lo').textContent = t(T.lo);
  $('fx-hi').textContent = t(T.hi);
  $('fx-hint').hidden = !(tab === 'trans' && S.segs.length < 2);
}

// Өту таңдалғанда бірінші түйіскен жердің алдынан ойнатып көрсетеміз.
function showJoin() {
  const j = joins()[0];
  if (j === undefined) return;
  // Жіктің алдындағы пауза кесілген болуы мүмкін: дайын видеода жікке 0,8 секунд қалған жерді іздейміз.
  const lead = S.fx.tdur / 2 + 0.5;
  let at = j - lead;
  for (let i = 0; i < 6 && at > 0; i++) at -= lead - (outTime(j) - outTime(at));
  seek(Math.max(0, at));
  if (v.paused) togglePlay();
}

export function buildFxUi() {
  for (const b of $('fx-tabs').children) b.addEventListener('click', () => { tab = b.dataset.tab; fillFx(); });
  const none = document.createElement('button');
  none.type = 'button';
  none.dataset.i18n = 'lk.none';
  none.addEventListener('click', () => {
    S.fx = { ...S.fx, [TABS[tab].key]: null };
    fillFx();
  });
  $('fx-list').appendChild(none);
  for (const [name, T] of Object.entries(TABS)) {
    for (const key of T.list) {
      const b = document.createElement('button');
      b.type = 'button';
      b.dataset.key = key;
      b.dataset.tab = name;
      b.dataset.i18n = T.pre + key;
      b.addEventListener('click', () => {
        S.fx = { ...S.fx, [T.key]: key };
        fillFx();
        if (name === 'trans') showJoin();
      });
      $('fx-list').appendChild(b);
    }
  }
  $('fx-val').addEventListener('input', (e) => {
    const T = TABS[tab];
    S.fx = { ...S.fx, [T.val]: T.min + Number(e.target.value) / 100 * (T.max - T.min) };
  });
}
