// Өз қарпіңді қосу: телефондағы қаріп файлы (.ttf, .otf, .woff, .woff2) қаріп бетінің «Жеке» блогына түседі.
// Файл осы құрылғыда сақталады (mystore.js), келесі жолы қосымша ашылғанда орнында тұрады.
import { t } from '../i18n.js';
import { addUserFont, family, loadFont, removeUserFont } from '../text.js';
import { $, S, toast } from './core.js';
import { addFontPill, removeFontPill } from './fontpick.js';
import { commit } from './history.js';
import { askTwice, myAll, myDel, myId, myName, myPut } from './mystore.js';
import { fillStyle, refreshUi, styleTarget } from './tools.js';

// ---------- Өз қаріптерің ----------

const MAX = 30, MAX_BYTES = 12 * 1024 * 1024;
const KZ = 'ӘәҒғҚқҢңӨөҰұҮүҺһІі';
let count = 0;

// Қаріп осы әріптерді өзі жаза ма: жазбаса браузер басқа қаріппен салады, сонда ені қосалқы қаріптікімен бірдей шығады.
function writes(key, chars) {
  const g = document.createElement('canvas').getContext('2d');
  const w = (font, ch) => { g.font = font; return g.measureText(ch).width; };
  const fam = family(key);
  return [...chars].every((ch) => w(`40px "${fam}", serif`, ch) !== w('40px serif', ch) || w(`40px "${fam}", monospace`, ch) !== w('40px monospace', ch));
}

function show(rec) {
  const f = addUserFont({ key: rec.id, name: rec.name, weight: 400 }, rec.data);
  if (!f) return null;
  count++;
  return addFontPill(f);
}

async function addFile(file) {
  if (!file) return;
  if (count >= MAX) { toast(t('my.full')); return; }
  if (file.size > MAX_BYTES) { toast(t('my.big')); return; }
  const rec = { id: myId(), name: myName(file), data: await file.arrayBuffer() };
  const f = addUserFont({ key: rec.id, name: rec.name, weight: 400 }, rec.data);
  try {
    await loadFont(rec.id);
  } catch {
    removeUserFont(rec.id);
    toast(t('my.badfont'));
    return;
  }
  count++;
  const saved = await myPut('fonts', rec).then(() => true, () => false);
  addFontPill(f).click(); // таңдалып тұрған мәтінге бірден қойылады
  toast(!saved ? t('my.nosave') : writes(rec.id, KZ) ? t('my.added') : t('my.nokz'));
}

function removeCurrent() {
  const it = styleTarget();
  const key = it && it.font;
  if (!key || !key.startsWith('u-')) return;
  // Осы қаріппен жазылған мәтіннің бәрі әдепкі қаріпке қайтады.
  for (const x of [...S.texts, S.subs.style]) if (x.font === key) { x.font = 'montserrat'; loadFont(x.font).catch(() => {}); }
  removeUserFont(key);
  removeFontPill(key);
  count--;
  myDel('fonts', key).catch(() => {});
  fillStyle();
  commit();
}

export function buildMyFontsUi() {
  $('st-my-add').addEventListener('click', () => $('st-my-file').click());
  $('st-my-file').addEventListener('change', (e) => {
    const file = e.target.files[0];
    e.target.value = '';
    addFile(file).catch(() => toast(t('my.badfont')));
  });
  askTwice($('st-my-del'), removeCurrent);
  // Сақталған қаріптер: тізімге қосылып, бірден жүктеледі (жобадағы мәтін соларды қолдануы мүмкін).
  myAll('fonts').then(async (list) => {
    for (const rec of list) show(rec);
    await Promise.allSettled(list.map((rec) => loadFont(rec.id)));
    if (list.length) refreshUi();
  });
}
