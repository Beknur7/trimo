// Шаблон парағы (#sh-pack, төмендегі «Шаблон» батырмасы) мен басты беттегі шаблон карточкалары (#h-packs).
// Шаблонның өзі packs.js-те, авто монтаж automontage.js-те.
import { family, FONTS, loadFont } from '../text.js';
import { $, S } from './core.js';
import { autoBusy, autoMontage } from './automontage.js';
import { commit } from './history.js';
import { applyPack, PACKS, subTpl } from './packs.js';
import { v } from './play.js';
import { refreshUi } from './tools.js';

let chosen = 'top'; // авто монтаж қай шаблонмен жүреді: парақта соңғы басылғаны
let pending = null; // басты бетте басылған шаблон: видео ашылған соң қойылады

// Карточка: үстінде сол шаблонның субтитрімен жазылған үлгі, астында аты.
function card(p, onPick) {
  const b = document.createElement('button');
  b.type = 'button';
  b.dataset.key = p ? p.key : '';
  const box = document.createElement('i');
  const name = document.createElement('b');
  name.dataset.i18n = p ? 'pk.' + p.key : 'fx.none';
  if (p) {
    const look = subTpl(p).look;
    const f = FONTS.find((x) => x.key === look.font);
    const s = document.createElement('span');
    s.textContent = look.upper ? 'АА' : 'Аа';
    s.style.fontFamily = `"${family(look.font)}", var(--sans)`;
    s.style.fontWeight = f.weight;
    s.style.color = look.color;
    if (look.style === 'box') s.style.background = look.bg || '#000';
    box.style.background = p.swatch;
    box.appendChild(s);
  }
  b.append(box, name);
  b.addEventListener('click', () => onPick(p ? p.key : null));
  return b;
}

export function fillPack() {
  for (const b of $('pk-list').children) b.setAttribute('aria-pressed', String((b.dataset.key || null) === (S.pack || null)));
  $('pk-auto').disabled = autoBusy();
}

export function buildPackUi() {
  $('tab-pack').addEventListener('click', () => {
    v.pause();
    S.sheet = 'pack';
    refreshUi();
  });
  $('pk-ok').addEventListener('click', () => { S.sheet = null; refreshUi(); });
  const pick = (key) => {
    if (key) chosen = key;
    applyPack(key);
    refreshUi();
    commit();
  };
  $('pk-list').appendChild(card(null, pick));
  for (const p of PACKS) {
    $('pk-list').appendChild(card(p, pick));
    // Басты бетте: шаблонды басады, видеоны таңдайды, редактор сол шаблонмен ашылады.
    $('h-packs').appendChild(card(p, (key) => { pending = key; $('file').click(); }));
    loadFont(subTpl(p).look.font).catch(() => {});
  }
  // Кәдімгі «Жаңа видео» басылса, бұрын басылған шаблон ұмытылады (адам файл таңдамай шығып кеткен болуы мүмкін).
  document.querySelector('label.new').addEventListener('click', () => { pending = null; });
  $('pk-auto').addEventListener('click', async () => {
    S.sheet = null;
    refreshUi();
    await autoMontage(S.pack || chosen);
    refreshUi();
  });
}

// Видео ашылып болған соң app.js шақырады: басты бетте шаблон таңдалған болса, соны қойып, парағын ашады.
export function packAfterOpen() {
  const key = pending;
  pending = null;
  if (!key || !$('editor').classList.contains('is-on')) return;
  chosen = key;
  applyPack(key);
  S.sheet = 'pack';
  refreshUi();
  commit();
}
