// Түйістер: қатар тұрған екі бөліктің арасы (бөлген жер, екі видеоның жігі, қызыл жердің екі жағы) және сол жерге қойылған өту.
// Экранға тимейді. Өтулер S.trans ішінде тұрады: { at: келесі бөліктің басы (таймлайн уақыты), key: өту түрі, dur: ұзақтығы (сек) }.
import { activeCuts, cutAt, PPS, S } from './core.js';

// ---------- Бөліктер мен түйістер ----------

// Бөліктердің шеттері: бөлу белгілері, видеолардың жігі, қосулы кесінділердің басы-соңы.
export function bounds() {
  const b = new Set([0, S.duration]);
  for (const m of S.marks) b.add(m);
  for (const g of S.segs) b.add(g.t0);
  for (const c of activeCuts()) { b.add(Math.max(0, c.start)); b.add(Math.min(S.duration, c.end)); }
  return [...b].sort((x, y) => x - y);
}

// Қалатын бөліктердің бәрі, солдан оңға.
export function keptPieces() {
  const b = bounds();
  const list = [];
  for (let i = 0; i < b.length - 1; i++) if (b[i + 1] - b[i] > 0.02 && !cutAt((b[i] + b[i + 1]) / 2)) list.push({ start: b[i], end: b[i + 1] });
  return list;
}

// Барлық түйіс, солдан оңға: a алдыңғы бөліктің соңы, b келесі бөліктің басы. Арасында қызыл жер тұрса a < b, әйтпесе екеуі бір нүкте.
export function joinList() {
  const k = keptPieces();
  return k.slice(1).map((p, i) => ({ a: k[i].end, b: p.start }));
}

const SLACK = 0.03;
const own = (j) => (e) => e.at > j.a - SLACK && e.at < j.b + SLACK;
// t сәті (S.join не қызыл жердің шеті) қай түйіске жатады.
export const joinOf = (t) => (t == null ? null : joinList().find((j) => t > j.a - SLACK && t < j.b + SLACK) || null);
export const transOf = (j) => S.trans.find(own(j)) || null;
// Өтуі бар түйістер: { a, b, key, dur }. Иесіз қалған жазба (түйісі жойылған) есепке кірмейді.
export const liveTrans = () => (S.trans.length ? joinList().flatMap((j) => { const e = transOf(j); return e ? [{ ...j, key: e.key, dur: e.dur }] : []; }) : []);

// Таспада батырмасы тұратын түйістер: екі бөлік тікелей түйіскен жер және батырма сыятындай кең қызыл жер (ені 40 px-тен кем болса батырма
// қызылды басып таңдауға кедергі болар еді: ондай жердің өтуі қызыл жердің құралдарынан қойылады). Өтуі бар түйіс әрдайым көрсетіледі.
export const joinButtons = () => joinList().filter((j) => j.b - j.a < 0.02 || (j.b - j.a) * PPS >= 40 || transOf(j));

export function setTrans(j, key, dur) {
  S.trans = S.trans.filter((e) => !own(j)(e));
  if (key) S.trans.push({ at: j.b, key, dur });
}
export function setAllTrans(key, dur) {
  S.trans = key ? joinList().map((j) => ({ at: j.b, key, dur })) : [];
}
