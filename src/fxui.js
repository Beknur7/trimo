// Эффект парағы #sh-fx: қойындылары эффект, өту, маска, жылдамдық, тұрақтандыру. Эффект пен маска таймлайндағы жолақ болып қойылады (bands.js).
import { t } from '../i18n.js';
import { cur, put } from './bands.js';
import { $, outTime, S, toast } from './core.js';
import { refreshStats } from './editor.js';
import { EFFECTS, joins, MASKS, TRANS } from './fx.js';
import { seek, togglePlay, v } from './play.js';
import { stabAll } from './stab.js';
import { refreshUi } from './tools.js';

// ---------- Эффект парағы ----------
// band: жолақтың түрі (бар болса, таңдау сол жолаққа жазылады; жоқ болса S.fx ішіндегі key-ге). val: ползунок өзгертетін мән, lo/hi: ползунктың екі шетіндегі жазу.
// Жылдамдық S.fx-те емес, S.speed-те тұрады (оны core.js-тегі outTime қолданады), сондықтан get/set бөлек.

const TABS = {
  fx: { list: EFFECTS, pre: 'ef.', band: 'fx', key: 'key', val: 'power', min: 0.1, max: 1, lo: 'sd.weak', hi: 'sd.strong' },
  trans: { list: TRANS, pre: 'tr.', key: 'trans', val: 'tdur', min: 0.2, max: 1.4, lo: 'vfx.short', hi: 'vfx.long' },
  mask: { list: MASKS, pre: 'mk.', band: 'mask', key: 'key', val: 'size', min: 0.4, max: 1, lo: 'vfx.small', hi: 'vfx.big' },
  speed: { list: ['0.5', '0.75', '1.25', '1.5', '2'] },
  stab: { list: ['on'], pre: 'stab.', key: 'stab', val: 'spow', min: 0, max: 1, lo: 'sd.weak', hi: 'sd.strong' },
};
let busy = -1; // стабилизацияға талдау жүріп жатса, оның барысы (0..1)
const obj = (name) => (TABS[name].band ? cur(TABS[name].band) : S.fx);
const get = (name) => (name === 'speed' ? (S.speed === 1 ? null : String(S.speed)) : obj(name)[TABS[name].key]);
function set(name, key) {
  if (name === 'speed') { S.speed = key ? Number(key) : 1; refreshStats(); }
  else if (TABS[name].band) put(TABS[name].band, { key });
  else S.fx = { ...S.fx, [TABS[name].key]: key };
}
let tab = 'fx';

// Парақ қай қойындымен ашылады (таңдалған жолақты өзгерткенде: эффект не маска).
export function openFx(name) { tab = name; }

export function fillFx() {
  const T = TABS[tab];
  for (const b of $('fx-tabs').children) b.setAttribute('aria-selected', String(b.dataset.tab === tab));
  for (const b of $('fx-list').children) {
    b.hidden = !!b.dataset.tab && b.dataset.tab !== tab;
    b.setAttribute('aria-pressed', String((b.dataset.key || null) === get(tab)));
  }
  $('fx-list').firstChild.textContent = tab === 'speed' ? '1×' : t('lk.none');
  const on = !!get(tab);
  $('fx-range').hidden = !T.val;
  if (T.val) {
    $('fx-val').value = Math.round(((obj(tab)[T.val] ?? 0.6) - T.min) / (T.max - T.min) * 100);
    $('fx-val').disabled = !on;
    $('fx-range').classList.toggle('is-off', !on);
    $('fx-lo').textContent = t(T.lo);
    $('fx-hi').textContent = t(T.hi);
  }
  const hint = tab === 'trans' && S.segs.length < 2 ? 'vfx.hint' : tab === 'speed' ? 'vfx.speed.hint' : tab === 'stab' ? (busy >= 0 ? 'stab.run' : 'stab.hint') : null;
  $('fx-hint').hidden = !hint;
  if (hint) $('fx-hint').textContent = t(hint).replace('{n}', Math.round(Math.max(0, busy) * 100));
}

// Стабилизация қосылғанда видеолар бір рет талданады; барысы парақтың астында көрінеді.
function runStab() {
  busy = 0;
  fillFx();
  stabAll((p) => { busy = p; if (S.sheet === 'fx') fillFx(); }).then(() => {
    busy = -1;
    if (S.sheet === 'fx') fillFx();
  }, () => {
    busy = -1;
    S.fx = { ...S.fx, stab: null };
    if (S.sheet === 'fx') fillFx();
    toast(t('stab.err'));
  });
}

// Өту таңдалғанда бірінші түйіскен жердің алдынан ойнатып көрсетеміз.
function showJoin() {
  const j = joins()[0];
  if (j === undefined) return;
  // Жіктің алдындағы пауза кесілген болуы мүмкін: дайын видеода жікке 0,8 секунд қалған жерді іздейміз.
  const lead = S.fx.tdur / 2 + 0.5;
  let at = j - lead;
  for (let i = 0; i < 6 && at > 0; i++) at -= (lead - (outTime(j) - outTime(at))) * S.speed;
  seek(Math.max(0, at));
  if (v.paused) togglePlay();
}

export function buildFxUi() {
  for (const b of $('fx-tabs').children) b.addEventListener('click', () => { tab = b.dataset.tab; fillFx(); });
  const none = document.createElement('button');
  none.type = 'button';
  none.addEventListener('click', () => {
    set(tab, null);
    refreshUi();
  });
  $('fx-list').appendChild(none);
  for (const [name, T] of Object.entries(TABS)) {
    for (const key of T.list) {
      const b = document.createElement('button');
      b.type = 'button';
      b.dataset.key = key;
      b.dataset.tab = name;
      if (T.pre) b.dataset.i18n = T.pre + key; else b.textContent = key.replace('.', ',') + '×';
      b.addEventListener('click', () => {
        set(name, key);
        refreshUi();
        if (name === 'trans') showJoin();
        if (name === 'stab') runStab();
      });
      $('fx-list').appendChild(b);
    }
  }
  $('fx-val').addEventListener('input', (e) => {
    const T = TABS[tab];
    const val = T.min + Number(e.target.value) / 100 * (T.max - T.min);
    if (T.band) put(T.band, { [T.val]: val });
    else if (T.val) S.fx = { ...S.fx, [T.val]: val };
  });
}
