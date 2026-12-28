// Өз пресеттерің: фильтр парағының «Жеке» қойындысы. Екі жолмен қосылады:
// 1) қазір қойылған түр мен баптауды пресет етіп сақтау; 2) сырттан .cube файлын (түс кестесі, LUT) қосу.
// Бәрі осы құрылғыда сақталады (mystore.js).
import { parseCube } from '../cube.js';
import { t } from '../i18n.js';
import { cur, nameLook, put } from './bands.js';
import { $, toast } from './core.js';
import { setLut } from './grade.js';
import { addUserLook, lookParams, removeUserLook } from './look.js';
import { addLookThumb, removeLookThumb } from './lookui.js';
import { askTwice, myAll, myDel, myId, myName, myPut } from './mystore.js';
import { refreshUi } from './tools.js';

// ---------- Өз пресеттерің ----------

const MAX = 40, MAX_BYTES = 24 * 1024 * 1024;
const COLOR = ['bright', 'contrast', 'sat', 'warm', 'fade', 'vig']; // пресетке кіретін баптаулар (ретушь кірмейді)
let count = 0;

function show(rec) {
  if (rec.lut) setLut(rec.id, rec.lut.n, rec.lut.data);
  addUserLook({ key: rec.id, name: rec.name, p: rec.lut ? { ...rec.p, lut: rec.id } : rec.p });
  nameLook(rec.id, rec.name);
  addLookThumb({ key: rec.id, tab: 'mine', name: rec.name });
  count++;
}

async function keep(rec) {
  show(rec);
  const saved = await myPut('looks', rec).then(() => true, () => false);
  // Жаңа пресет бірден қойылады: баптаулар соның ішіне кірді, сондықтан ползунктар нөлге қайтады.
  const adj = { ...cur('look').adj };
  for (const k of COLOR) adj[k] = 0;
  put('look', { key: rec.id, amount: 1, adj });
  refreshUi();
  toast(saved ? t('my.saved') : t('my.nosave'));
}

// Қазіргі түр (фильтр, күші, баптау) бір пресетке жиналады.
function saveCurrent() {
  if (count >= MAX) { toast(t('my.full')); return; }
  const p = lookParams(cur('look'));
  if (p) { delete p.soft; delete p.glow; }
  if (!p || !Object.keys(p).some((k) => (k === 'lut' ? p.lutmix > 0.001 : Array.isArray(p[k]) ? p[k].some((x) => Math.abs(x) > 0.001) : Math.abs(p[k]) > 0.001))) {
    toast(t('my.nolook'));
    return;
  }
  const rec = { id: myId(), name: t('my.preset') + ' ' + (count + 1), p };
  // Түр сырттан қосылған кестеге сүйенсе, кестенің көшірмесі бірге сақталады: түпнұсқасын өшірсең де бұзылмайды.
  if (p.lut) {
    const src = lookTables.get(p.lut);
    if (src) rec.lut = src;
    delete p.lut;
  }
  keep(rec);
}

const lookTables = new Map(); // id → { n, data }: сақталған кестелер (көшіруге керек)

async function addFile(file) {
  if (!file) return;
  if (count >= MAX) { toast(t('my.full')); return; }
  if (file.size > MAX_BYTES) { toast(t('my.big')); return; }
  const lut = parseCube(await file.text());
  if (!lut) { toast(t('my.badcube')); return; }
  const rec = { id: myId(), name: myName(file), p: { lutmix: 1 }, lut };
  lookTables.set(rec.id, lut);
  keep(rec);
}

function removeCurrent() {
  const key = cur('look').key;
  if (!key || !key.startsWith('u-')) return;
  put('look', { key: null });
  removeUserLook(key);
  removeLookThumb(key);
  setLut(key, 0, null);
  nameLook(key, null);
  lookTables.delete(key);
  count--;
  myDel('looks', key).catch(() => {});
  refreshUi();
}

export function buildMyLooksUi() {
  $('lk-my-save').addEventListener('click', saveCurrent);
  $('lk-my-add').addEventListener('click', () => $('lk-my-file').click());
  $('lk-my-file').addEventListener('change', (e) => {
    const file = e.target.files[0];
    e.target.value = '';
    addFile(file).catch(() => toast(t('my.badcube')));
  });
  askTwice($('lk-my-del'), removeCurrent);
  myAll('looks').then((list) => {
    for (const rec of list) { if (rec.lut) lookTables.set(rec.id, rec.lut); show(rec); }
    if (list.length) refreshUi();
  });
}
