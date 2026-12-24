// Дыбыс парақтары: қор (музыка, эффект, өз файлың), дауыс өңдеу, жолдың дыбыс күші.
import { t } from '../i18n.js';
import { $, fmt, fmtSec, S, toast } from './core.js';
import { commit } from './history.js';
import { v } from './play.js';
import { loadFileSound, loadSound, MUSIC, placeTrack, selTrack, SFX } from './sound.js';
import { demoKey, playDemo, stopDemo, wakeSound, watchDemo } from './soundplay.js';
import { refreshUi } from './tools.js';
import { MIX_ADJ, mixKey, MIXES, voiceOn } from './voice.js';

// ---------- Қор парағы ----------

let tab = 'music';
let adjKey = 'vol';
const ICON = '<svg viewBox="0 0 24 24" aria-hidden="true"><path class="i-p" d="M8.5 5.5 L18.5 12 L8.5 18.5 Z"/><path class="i-s" d="M7.5 7.5 H16.5 V16.5 H7.5 Z"/></svg>';

export function openSounds(kind) {
  tab = kind;
  S.sheet = 'snd';
  refreshUi();
}

export function fillSounds() {
  for (const b of $('sn-tabs').children) b.setAttribute('aria-selected', String(b.dataset.tab === tab));
  for (const r of $('sn-list').children) {
    r.hidden = r.dataset.kind !== tab;
    r.classList.toggle('is-on', !!r.dataset.key && r.dataset.key === demoKey);
    const d = r.querySelector('.snd-d');
    if (d) d.textContent = r.dataset.kind === 'music' ? fmt(Number(r.dataset.len)) : fmtSec(Number(r.dataset.len));
  }
}

function added() {
  wakeSound();
  refreshUi();
  commit();
}

async function addFromLibrary(it, row) {
  stopDemo();
  row.classList.add('is-busy');
  try {
    await loadSound(it.key);
  } catch {
    toast(t('snd.err'));
    return;
  } finally {
    row.classList.remove('is-busy');
  }
  v.pause();
  placeTrack(it.kind, it.key);
  added();
}

// Телефондағы файл: музыка ретінде қосылады.
export async function addSoundFile(file) {
  if (!file) return;
  let key;
  try {
    key = await loadFileSound(file);
  } catch {
    toast(t('snd.badfile'));
    return;
  }
  v.pause();
  placeTrack('music', key, file.name.replace(/\.[^.]+$/, '').slice(0, 40) || 'audio');
  added();
}

// ---------- Дауыс парағы ----------

const show = (a, n) => (a.key === 'vol' ? n + '%' : n > 0 && a.min < 0 ? '+' + n : String(n));

export function fillMix() {
  const key = mixKey();
  for (const b of $('mx-presets').children) b.setAttribute('aria-pressed', String(b.dataset.key === key));
  for (const b of $('mx-adj').children) {
    b.setAttribute('aria-pressed', String(b.dataset.key === adjKey));
    b.querySelector('i').textContent = show(MIX_ADJ.find((x) => x.key === b.dataset.key), S.sound[b.dataset.key]);
  }
  const a = MIX_ADJ.find((x) => x.key === adjKey);
  $('mx-val').min = a.min;
  $('mx-val').max = a.max;
  $('mx-val').value = S.sound[adjKey];
  $('mx-reset').disabled = !voiceOn();
}

// ---------- Жолдың дыбыс күші ----------

export function fillVol() {
  const tr = selTrack();
  if (!tr) return;
  $('vl-val').value = tr.vol;
  $('vl-n').textContent = tr.vol + '%';
}

export function buildSoundUi() {
  for (const b of $('sn-tabs').children) b.addEventListener('click', () => { stopDemo(); tab = b.dataset.tab; fillSounds(); });
  for (const it of [...MUSIC, ...SFX]) {
    const row = document.createElement('div');
    row.className = 'snd';
    Object.assign(row.dataset, { kind: it.kind, key: it.key, len: it.len });
    const play = document.createElement('button');
    play.type = 'button';
    play.className = 'snd-p';
    play.innerHTML = ICON;
    const name = document.createElement('span');
    name.className = 'snd-n';
    name.dataset.i18n = (it.kind === 'music' ? 'mu.' : 'fx.') + it.key;
    const dur = document.createElement('i');
    dur.className = 'snd-d';
    play.append(name, dur);
    play.addEventListener('click', () => playDemo(it.key).catch(() => toast(t('snd.err'))));
    const add = document.createElement('button');
    add.type = 'button';
    add.className = 'pill snd-a';
    add.dataset.i18n = 'snd.add';
    add.addEventListener('click', () => addFromLibrary(it, row));
    row.append(play, add);
    $('sn-list').appendChild(row);
  }
  watchDemo(() => { if (S.sheet === 'snd') fillSounds(); });
  $('sn-file').addEventListener('change', (e) => { const f = e.target.files[0]; e.target.value = ''; addSoundFile(f); });

  for (const m of MIXES) {
    const b = document.createElement('button');
    b.type = 'button';
    b.dataset.key = m.key;
    b.dataset.i18n = 'mix.' + m.key;
    b.addEventListener('click', () => { Object.assign(S.sound, m.p); wakeSound(); fillMix(); });
    $('mx-presets').appendChild(b);
  }
  for (const a of MIX_ADJ) {
    const b = document.createElement('button');
    b.type = 'button';
    b.dataset.key = a.key;
    const s = document.createElement('span');
    s.dataset.i18n = 'mx.' + a.key;
    b.append(s, document.createElement('i'));
    b.addEventListener('click', () => { adjKey = a.key; fillMix(); });
    $('mx-adj').appendChild(b);
  }
  $('mx-val').addEventListener('input', (e) => { S.sound[adjKey] = Number(e.target.value); wakeSound(); fillMix(); });
  $('mx-reset').addEventListener('click', () => {
    for (const a of MIX_ADJ) S.sound[a.key] = a.zero;
    fillMix();
  });
  $('vl-val').addEventListener('input', (e) => {
    const tr = selTrack();
    if (tr) tr.vol = Number(e.target.value);
    fillVol();
  });
}
