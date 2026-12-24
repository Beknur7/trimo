// Мәтін қарпін таңдау: қаріптер блоктарға бөлінген, астында «барлық мәтінге қою» белгісі.
import { t } from '../i18n.js';
import { family, FONT_GROUPS, FONTS, loadFont, loadGroup } from '../text.js';
import { $, S } from './core.js';
import { fillStyle, styleTarget } from './tools.js';

// ---------- Қаріп таңдау ----------
// Мәтіннің solo белгісі жоқ болса, ол «ортақ»: ортақ мәтіннің қарпін ауыстырса, барлық ортақ мәтін бірге ауысады.
// Белгіні алып тастаған мәтін жеке қалады, оның қарпі тек өзіне қойылады.

let group = 'top';
const NOTES = new Set(['ru', 'en']); // бұл блоктардың қаріптері қазақша жазбайды, астында ескерту тұрады
const isText = (it) => S.texts.includes(it);

function setFont(it, key) {
  const list = isText(it) && !it.solo ? S.texts.filter((x) => !x.solo) : [it];
  for (const x of list) { x.font = key; x.tpl = null; }
  loadFont(key).catch(() => {});
}

export function buildFontUi() {
  for (const g of FONT_GROUPS) {
    const b = document.createElement('button');
    b.type = 'button';
    b.dataset.key = g;
    b.dataset.i18n = 'fg.' + g;
    b.addEventListener('click', () => { group = g; fillFonts(styleTarget()); });
    $('st-fgroups').appendChild(b);
  }
  for (const f of FONTS) {
    const b = document.createElement('button');
    b.type = 'button';
    b.dataset.key = f.key;
    b.dataset.group = f.group;
    b.textContent = f.name;
    b.style.fontFamily = `"${family(f.key)}", var(--sans)`;
    b.style.fontWeight = f.weight;
    b.addEventListener('click', () => {
      const it = styleTarget();
      if (!it) return;
      setFont(it, f.key);
      fillStyle();
    });
    $('st-fonts').appendChild(b);
  }
  $('st-all').addEventListener('change', (e) => {
    const it = styleTarget();
    if (!it || !isText(it)) return;
    it.solo = !e.target.checked;
    if (!it.solo) setFont(it, it.font); // белгіні қосқанда осы мәтіннің қарпі қалғандарына да қойылады
    fillStyle();
  });
}

// Парақ ашылғанда таңдалған қаріптің блогы көрсетіледі.
export function openFontGroup(it) {
  group = (FONTS.find((f) => f.key === it.font) || FONTS[0]).group;
}

export function fillFonts(it) {
  if (!it) return;
  loadGroup(group);
  for (const b of $('st-fgroups').children) b.setAttribute('aria-pressed', String(b.dataset.key === group));
  for (const b of $('st-fonts').children) {
    b.hidden = b.dataset.group !== group;
    b.setAttribute('aria-pressed', String(b.dataset.key === it.font));
  }
  const note = $('st-fnote');
  note.hidden = !NOTES.has(group);
  if (!note.hidden) { note.dataset.i18n = `fg.${group}.note`; note.textContent = t(note.dataset.i18n); }
  $('st-all-row').hidden = !isText(it) || S.texts.length < 2;
  $('st-all').checked = !it.solo;
}
