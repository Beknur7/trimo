// Қабат жолақтары: эффект, фильтр (баптауымен), градиент, фон және маска таймлайнда өз жолағы болып тұрады.
// Жолақ тұрған жерде ғана істейді: адам оны керек жеріне қояды, ұзартады, жылжытады, өшіреді. Экранға тимейді, тек есеп.
import { t } from '../i18n.js';
import { S, T } from './core.js';

// ---------- Жолақтар ----------
// S.bands: { id, kind, start, end, ... }. kind бойынша қалған өрістері:
//   fx: key, power · look: key, amount, adj · shade: key, power · bg: key, pow · mask: key, size.
// Бір түрдің жолақтары бір қатарда тұрады, бірінің үстіне бірі шықпайды.

const INIT = {
  fx: () => ({ key: null, power: 0.7 }),
  look: () => ({ key: null, amount: 1, adj: {} }),
  shade: () => ({ key: null, power: 0.7 }),
  bg: () => ({ key: null, pow: 0.6 }),
  mask: () => ({ key: null, size: 0.8 }),
};
// Жаңа жолақтың ұзындығы (секунд). Көрсетілмеген түр бос жерді түгел алады: фильтр мен градиент әдетте бүкіл видеоға керек.
const SPAN = { fx: 3 };
const MIN = 0.3;

export const hasBand = (kind) => S.bands.some((b) => b.kind === kind);

// t сәтінде тұрған жолақ. Видеоның ең соңындағы сәт те соңғы жолаққа кіреді.
export function bandAt(kind, t) {
  for (let i = S.bands.length - 1; i >= 0; i--) {
    const b = S.bands[i];
    if (b.kind === kind && t >= b.start && (t < b.end || (b.end >= S.duration - 0.01 && t <= S.duration + 0.5))) return b;
  }
  return null;
}

export const selBand = () => (S.tab === 'band' && S.bands.find((b) => b.id === S.bandSel)) || null;
// Парақ қай жолақты өзгертеді: таңдалғаны (түрі сәйкес болса), әйтпесе сызық астында тұрғаны.
export function editBand(kind) {
  const s = selBand();
  return s && s.kind === kind ? s : bandAt(kind, T.scrub);
}
// Парақтар осыны оқиды: өзгертілетін жолақ, жоқ болса бос үлгі.
export const cur = (kind) => editBand(kind) || INIT[kind]();

// t сәтінің айналасындағы осы түрден бос аралық.
export function gapAt(kind, t, skip) {
  let lo = 0, hi = S.duration;
  for (const b of S.bands) {
    if (b.kind !== kind || b === skip) continue;
    if (b.end <= t + 1e-6) lo = Math.max(lo, b.end);
    else if (b.start > t) hi = Math.min(hi, b.start);
  }
  return [lo, hi];
}

const empty = (b) => !b.key && !(b.kind === 'look' && Object.values(b.adj || {}).some(Boolean));

export function dropBand(b) {
  S.bands = S.bands.filter((x) => x !== b);
  if (S.bandSel === b.id) {
    S.bandSel = null;
    if (S.tab === 'band') S.tab = null;
  }
}

// Парақтағы таңдау: өзгертілетін жолақ болса, соны өзгертеді; болмаса сызық тұрған жерге жаңасын қояды.
// Ештеңесі қалмаған жолақ (түрі де, баптауы да жоқ) өшеді. Жолақты қайтарады (өшсе null).
export function put(kind, patch) {
  let b = editBand(kind);
  if (!b) {
    const at = Math.min(T.scrub, Math.max(0, S.duration - MIN));
    const [lo, hi] = gapAt(kind, at);
    let start = SPAN[kind] ? at : lo;
    const end = SPAN[kind] ? Math.min(hi, at + SPAN[kind]) : hi;
    if (end - start < MIN) start = Math.max(lo, end - MIN);
    b = { id: S.nextId++, kind, ...INIT[kind](), start, end };
    S.bands.push(b);
  }
  Object.assign(b, patch);
  if (empty(b)) { dropBand(b); return null; }
  S.bandSel = b.id;
  S.tab = 'band';
  return b;
}

export function removeBand() {
  const b = selBand();
  if (!b) return;
  dropBand(b);
  S.sheet = null;
}

// Көшірме өзінен кейін тұрады; орын болмаса false.
export function copyBand() {
  const b = selBand();
  if (!b) return false;
  // Келесі көршінің басы (дәл осы жолақтың соңынан басталса да есепке кіреді).
  const hi = Math.min(S.duration, ...S.bands.filter((x) => x.kind === b.kind && x !== b && x.start >= b.end - 1e-6).map((x) => x.start));
  if (hi - b.end < MIN) return false;
  const c = { ...JSON.parse(JSON.stringify(b)), id: S.nextId++, start: b.end, end: Math.min(hi, b.end + (b.end - b.start)) };
  S.bands.push(c);
  S.bandSel = c.id;
  return true;
}

// Сызық тұрған жерден екіге бөледі (CapCut-тағы «Бөлу»).
export function splitBand() {
  const b = selBand();
  const at = T.scrub;
  if (!b || at - b.start < MIN || b.end - at < MIN) return false;
  S.bands.push({ ...JSON.parse(JSON.stringify(b)), id: S.nextId++, start: at });
  b.end = at;
  return true;
}

// Таймлайндағы жазуы. Қолданушының өз пресетінің аты аудармада жоқ: оны mylooks.js осы жерге тіркейді.
const NAMES = new Map();
export function nameLook(key, name) { if (name) NAMES.set(key, name); else NAMES.delete(key); }
const ICON = { fx: '✦', look: '◐', shade: '▤', bg: '▧', mask: '◯' };
export function bandLabel(b) {
  const name = b.kind === 'fx' ? t('ef.' + b.key) : b.kind === 'look' ? (b.key ? (b.key.startsWith('u-') ? NAMES.get(b.key) || t('look') : t('look.' + b.key)) : t('lk.adj'))
    : b.kind === 'shade' ? t('shade') : b.kind === 'bg' ? t('bg.' + b.key) : t('mk.' + b.key);
  return ICON[b.kind] + ' ' + name;
}
// Жолақты өзгертетін парақ.
export const bandSheet = (b) => ({ fx: 'fx', mask: 'fx', look: 'look', shade: 'shade', bg: 'bg' }[b.kind]);
