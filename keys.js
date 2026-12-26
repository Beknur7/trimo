// Кілт кадрлар (экранға тәуелсіз): мәтін не фото белгілі сәтте белгілі орын мен өлшемде тұрады, екі кілттің арасында бірқалыпты ауысады.
// item.keys = [{ t, x, y, size | w }]: t элементтің басынан бастап секундпен (элементті таспада жылжытса кілттері бірге жылжиды), өсу ретімен.
// Кілті бар элементтің өз x, y, size/w өрістері бірінші кілттің мәнінде тұрады (`restKeys`); салғанда `keyed` сол сәттегі мәнді береді.
// Саусақпен өзгерткен кезде ғана өз өрістері уақытша көрініп тұрған мәнге қойылады (src/keyui.js).
const PROPS = ['x', 'y', 'size', 'w'];

export const keyProps = (item) => PROPS.filter((p) => typeof item[p] === 'number');
export const hasKeys = (item) => !!(item && item.keys && item.keys.length);
export const pickProps = (item) => Object.fromEntries(keyProps(item).map((p) => [p, item[p]]));

// Таймлайнның time сәтіндегі мәндер.
export function valuesAt(item, time) {
  const ks = item.keys, t = time - item.start;
  let a = ks[0], b = ks[ks.length - 1];
  if (t <= a.t) b = a;
  else if (t >= b.t) a = b;
  else for (let i = 1; i < ks.length; i++) if (ks[i].t >= t) { a = ks[i - 1]; b = ks[i]; break; }
  const f = b.t > a.t ? (t - a.t) / (b.t - a.t) : 0;
  const out = {};
  for (const p of keyProps(item)) out[p] = (a[p] ?? item[p]) + ((b[p] ?? item[p]) - (a[p] ?? item[p])) * f;
  return out;
}

// Салуға: кілті бар элементтің сол сәттегі көшірмесі, кілті жоғының өзі.
export const keyed = (item, time) => (hasKeys(item) ? { ...item, ...valuesAt(item, time) } : item);

// time сәтіне ең жақын кілттің нөмірі (tol секундтан алыс болса −1).
export function keyNear(item, time, tol) {
  if (!hasKeys(item)) return -1;
  const t = time - item.start;
  let best = -1;
  item.keys.forEach((k, i) => { if (Math.abs(k.t - t) <= tol && (best < 0 || Math.abs(k.t - t) < Math.abs(item.keys[best].t - t))) best = i; });
  return best;
}

// Кілтті қою: сол сәтте кілт бар болса мәні жаңарады, жоқ болса жаңасы қосылады.
export function putKey(item, time, vals, tol) {
  const i = keyNear(item, time, tol);
  if (i >= 0) Object.assign(item.keys[i], vals);
  else {
    const dur = Math.max(0, item.end - item.start);
    item.keys = [...(item.keys || []), { t: Math.max(0, Math.min(dur, time - item.start)), ...vals }].sort((a, b) => a.t - b.t);
  }
}

const pickKey = (key, item) => Object.fromEntries(keyProps(item).filter((p) => typeof key[p] === 'number').map((p) => [p, key[p]]));

// Кілтті алу. Соңғысы алынса элемент сол сәтте тұрған жерінде қалады.
export function dropKey(item, i, time) {
  const stay = valuesAt(item, time);
  item.keys = item.keys.filter((_, n) => n !== i);
  if (item.keys.length) Object.assign(item, pickKey(item.keys[0], item));
  else { delete item.keys; Object.assign(item, stay); }
}

// Өз өрістерін бірінші кілттің мәніне қайтару (тарихта артық өзгеріс болып көрінбесін).
export function restKeys(item) {
  if (hasKeys(item)) Object.assign(item, pickKey(item.keys[0], item));
}
