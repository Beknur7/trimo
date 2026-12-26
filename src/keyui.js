// Кілт кадр батырмасы (ойнату қатарындағы ромб, CapCut-тағыдай): таңдалған мәтін не фото осы сәтте осы орын мен өлшемде
// тұрсын деп «қатырады». Сызықты басқа сәтке апарып, оны жылжытса не үлкейтсе, сол сәтке екінші кілт өзі қойылады,
// арасында өзі жылжиды. Кілттің үстінде тұрып ромбты басса, кілт алынады. Есебі keys.js-те.
//
// Қалай жазылады: кілті бар элементті салғанда `keyed` есептелген мәнді береді, ал жылжыту коды (overlay.js, ползунок)
// элементтің өз x, y, size өрістерін жазады. Сондықтан саусақ басылған сәтте өз өрістері көрініп тұрған мәнге қойылады
// (`primeKeys`), қимыл кезінде өзгерсе сол сәттің кілтіне көшіріледі (`syncKeys`, әр кадрда), саусақ көтерілгенде қайта
// бірінші кілттің мәніне оралады (тарихта артық өзгеріс болып көрінбесін).
import { t } from '../i18n.js';
import { dropKey, hasKeys, keyNear, pickProps, putKey, restKeys, valuesAt } from '../keys.js';
import { $, PPS, S, T, toast } from './core.js';
import { commit } from './history.js';
import { v } from './play.js';
import { draw } from './timeline.js';

export const KEY_TOL = Math.max(0.04, 6 / PPS); // сызық кілттен осыншадан жақын тұрса, «кілттің үстінде» деп саналады
const fingers = new Set(); // басулы тұрған саусақтар
let seen = null;           // қимыл басталғанда: { ref: элемент, vals: көрініп тұрған мәндері }

export function keyTarget() {
  if (S.tab === 'text') return S.texts.find((x) => x.id === S.sel) || null;
  if (S.tab === 'pic') return S.pics.find((x) => x.id === S.picSel) || null;
  return null;
}

const same = (a, b) => Object.keys(a).every((p) => Math.abs(a[p] - b[p]) < 1e-9);

// Қимыл басталар алдында шақырылады. overlay.js басылған элементті өзі береді: ол таңдалмай тұрып-ақ сүйретіле бастайды.
export function primeKeys(item) {
  if (!hasKeys(item)) { seen = null; return; }
  Object.assign(item, valuesAt(item, T.scrub));
  seen = { ref: item, vals: pickProps(item) };
}

function paintBtn(item) {
  const btn = $('key');
  const on = !!item && T.scrub >= item.start && T.scrub <= item.end && keyNear(item, T.scrub, KEY_TOL) >= 0;
  const state = !item ? 'off' : on ? 'on' : 'add';
  if (btn.dataset.state === state) return;
  btn.dataset.state = state;
  btn.setAttribute('aria-pressed', String(on));
  btn.dataset.i18nAria = on ? 'key.del' : 'key.add';
  btn.setAttribute('aria-label', t(btn.dataset.i18nAria));
}

// Әр кадрда (drawOverlay): қимыл кезіндегі өзгерісті кілтке жазады, батырманың күйін жаңартады.
export function syncKeys() {
  const item = keyTarget();
  if (hasKeys(item)) {
    if (seen && seen.ref === item) {
      const now = pickProps(item);
      if (!same(now, seen.vals)) {
        v.pause();
        const n = item.keys.length;
        putKey(item, T.scrub, now, KEY_TOL);
        seen.vals = now;
        if (item.keys.length !== n) draw();
      }
    } else if (!fingers.size) restKeys(item);
  }
  paintBtn(item);
}

function toggleKey() {
  const item = keyTarget();
  if (!item) { toast(t('key.pick')); return; }
  if (T.scrub < item.start || T.scrub > item.end) { toast(t('key.out')); return; }
  v.pause();
  const i = keyNear(item, T.scrub, KEY_TOL);
  if (i >= 0) dropKey(item, i, T.scrub);
  else {
    putKey(item, T.scrub, hasKeys(item) ? valuesAt(item, T.scrub) : pickProps(item), KEY_TOL);
    restKeys(item);
    if (item.keys.length === 1) toast(t('key.first'));
  }
  syncKeys();
  draw();
  commit();
}

export function buildKeyUi() {
  $('key').addEventListener('click', toggleKey);
  window.addEventListener('pointerdown', (e) => {
    if (e.isPrimary) fingers.clear();
    fingers.add(e.pointerId);
    primeKeys(keyTarget());
  }, true);
  const up = (e) => {
    fingers.delete(e.pointerId);
    if (fingers.size) return;
    syncKeys(); // соңғы қозғалыс кадр салынбай тұрып бітуі мүмкін
    if (seen) restKeys(seen.ref);
    seen = null;
  };
  window.addEventListener('pointerup', up, true);
  window.addEventListener('pointercancel', up, true);
}
