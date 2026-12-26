// Өту: екі бөліктің арасындағы батырма (таспада) мен оның парағы #sh-trans. Әр түйістің өтуі бөлек таңдалады (joins.js).
import { t } from '../i18n.js';
import { $, outTime, PPS, S, TL, toast, Y_CLIP } from './core.js';
import { TRANS } from './fx.js';
import { joinButtons, joinList, joinOf, setAllTrans, setTrans, transOf } from './joins.js';
import { seek, togglePlay, v } from './play.js';
import { refreshUi } from './tools.js';

// ---------- Өту ----------

const MIN = 0.2, MAX = 1.4;
let dur = 0.6;   // соңғы таңдалған ұзақтық: жаңа өту осымен қойылады
let stopT = 0;

// Таспаны басқан жер түйіс батырмасына тиді ме: time таймлайн уақыты, y таспаның үстінен есептелген биіктік.
export function joinAt(time, y) {
  const mid = Y_CLIP + TL.thumb / 2;
  if (Math.abs(y - mid) > 12) return null;
  return joinButtons().find((j) => Math.abs(time - (j.a + j.b) / 2) < 11 / PPS) || null;
}

export function openJoin(j) {
  v.pause();
  seek(Math.min(j.b, Math.max(0, S.duration - 0.02)));
  S.join = j.b;
  S.tab = null;
  S.piece = null;
  S.sheet = 'trans';
  refreshUi();
}

// Өтуді көрсету: түйіске жарты секунд қалған жерден ойнатып, өткен соң тоқтатады.
function demo(j, len) {
  const lead = len / 2 + 0.5;
  let at = j.a - lead;
  // Түйістің алдындағы пауза кесілген болуы мүмкін: дайын видеода сонша уақыт қалған жерді іздейміз.
  for (let i = 0; i < 6 && at > 0; i++) at -= (lead - (outTime(j.a) - outTime(at))) * S.speed;
  seek(Math.max(0, at));
  if (v.paused) togglePlay();
  clearTimeout(stopT);
  stopT = setTimeout(() => { if (S.sheet === 'trans' && !v.paused) v.pause(); }, (lead * 2 + 0.3) * 1000);
}

export function fillTrans() {
  const j = joinOf(S.join);
  if (!j) { S.sheet = null; $('sh-trans').hidden = true; return; } // түйіс жойылды (мысалы, артқа қайтарғанда)
  const e = transOf(j);
  if (e) dur = e.dur;
  for (const b of $('tn-list').children) b.setAttribute('aria-pressed', String((b.dataset.key || null) === (e ? e.key : null)));
  $('tn-val').value = Math.round((dur - MIN) / (MAX - MIN) * 100);
  $('tn-val').disabled = !e;
  $('tn-range').classList.toggle('is-off', !e);
  $('tn-all').hidden = joinList().length < 2;
}

function pick(key) {
  const j = joinOf(S.join);
  if (!j) return;
  setTrans(j, key, dur);
  refreshUi();
  if (key) demo(j, dur); else v.pause();
}

export function buildTransUi() {
  for (const key of [null, ...TRANS]) {
    const b = document.createElement('button');
    b.type = 'button';
    if (key) { b.dataset.key = key; b.dataset.i18n = 'tr.' + key; } else b.dataset.i18n = 'lk.none';
    b.addEventListener('click', () => pick(key));
    $('tn-list').appendChild(b);
  }
  $('tn-val').addEventListener('input', (ev) => {
    const j = joinOf(S.join), e = j && transOf(j);
    if (!e) return;
    dur = MIN + Number(ev.target.value) / 100 * (MAX - MIN);
    setTrans(j, e.key, dur);
  });
  $('tn-val').addEventListener('change', () => { const j = joinOf(S.join); if (j && transOf(j)) demo(j, dur); });
  $('tn-all').addEventListener('click', () => {
    const j = joinOf(S.join), e = j && transOf(j);
    setAllTrans(e ? e.key : null, dur);
    refreshUi();
    toast(t(e ? 'tn.alldone' : 'tn.allnone').replace('{n}', joinList().length));
  });
  $('tn-ok').addEventListener('click', () => { v.pause(); S.sheet = null; refreshUi(); });
  // Қызыл жердің құралдарындағы «Өту»: сол қызыл жердің екі жағындағы бөліктердің түйісі.
  $('gp-trans').addEventListener('click', () => {
    const g = S.tab === 'gap' && S.piece;
    const j = g && joinList().find((x) => Math.abs(x.a - g.start) < 0.03 && Math.abs(x.b - g.end) < 0.03);
    if (j) openJoin(j); else toast(t('tn.edge'));
  });
}
