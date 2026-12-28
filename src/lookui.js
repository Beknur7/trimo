// Фильтр парағы: пресеттер, фильтрлер, қолмен баптау (жарық, контраст, қанықтық, жылулық, көмескі, виньетка) және ретушь.
import { cur, put } from './bands.js';
import { $ } from './core.js';
import { makeGrader } from './grade.js';
import { ADJ, lookParams, LOOKS } from './look.js';
import { v } from './play.js';
import { refreshUi } from './tools.js';

// ---------- Фильтр парағы ----------

const TW = 72, TH = 96; // үлгі суреттің өлшемі
let tab = 'preset';
let adjKey = 'bright';
let thumber = null;
const frame = Object.assign(document.createElement('canvas'), { width: TW, height: TH }); // қазіргі кадрдың кішкентай көшірмесі

// Үлгілер қазіргі кадрдың өзінен жасалады: әр түр видеоңда қалай көрінетіні бірден байқалады.
function paintThumbs() {
  const g = frame.getContext('2d');
  if (v.readyState >= 2 && v.videoWidth) {
    const k = Math.max(TW / v.videoWidth, TH / v.videoHeight);
    const w = v.videoWidth * k, h = v.videoHeight * k;
    g.drawImage(v, (TW - w) / 2, (TH - h) / 2, w, h);
  } else {
    const bg = g.createLinearGradient(0, 0, TW, TH);
    bg.addColorStop(0, '#c9a27e');
    bg.addColorStop(1, '#4d6a86');
    g.fillStyle = bg;
    g.fillRect(0, 0, TW, TH);
  }
  thumber ||= makeGrader(Object.assign(document.createElement('canvas'), { width: TW, height: TH }));
  for (const b of $('lk-list').children) {
    const to = b.querySelector('canvas').getContext('2d');
    const p = b.dataset.key && thumber ? lookParams({ key: b.dataset.key, amount: 1, adj: {} }) : null;
    if (p) thumber.draw(frame, p);
    to.drawImage(p ? thumber.canvas : frame, 0, 0);
  }
}

const sign = (n) => (n > 0 ? '+' + n : String(n));

export function fillLook() {
  const lk = cur('look');
  for (const b of $('lk-tabs').children) b.setAttribute('aria-selected', String(b.dataset.tab === tab));
  const isAdj = tab === 'adj' || tab === 'ret';
  const mine = (a) => (a.tab || 'adj') === tab; // баптау мен ретушьтің ползунктары бір жерде, қойындысы бөлек
  if (isAdj && !mine(ADJ.find((x) => x.key === adjKey))) adjKey = ADJ.find(mine).key;
  $('lk-looks').hidden = isAdj;
  $('lk-adjs').hidden = !isAdj;
  for (const b of $('lk-list').children) {
    b.hidden = !!b.dataset.tab && b.dataset.tab !== tab;
    b.setAttribute('aria-pressed', String((b.dataset.key || null) === lk.key));
  }
  // «Жеке» қойындысы: қазіргі түрді сақтау, сырттан .cube файлын қосу, таңдалған өз пресетіңді өшіру.
  $('lk-my').hidden = tab !== 'mine';
  $('lk-my-del').hidden = !String(lk.key).startsWith('u-');
  $('lk-amount').value = Math.round(lk.amount * 100);
  $('lk-amount').disabled = !lk.key;
  $('lk-amount-row').classList.toggle('is-off', !lk.key);
  for (const b of $('lk-adj').children) {
    b.setAttribute('aria-pressed', String(b.dataset.key === adjKey));
    b.hidden = !mine(ADJ.find((x) => x.key === b.dataset.key));
    b.querySelector('i').textContent = sign(lk.adj[b.dataset.key] || 0);
  }
  const a = ADJ.find((x) => x.key === adjKey);
  $('lk-val').min = a.min;
  $('lk-val').value = lk.adj[adjKey] || 0;
  $('lk-reset').disabled = !ADJ.some((x) => mine(x) && lk.adj[x.key]);
}

// Парақ ашылғанда: таңдалған түрдің қойындысы ашылады, үлгілер қазіргі кадрдан жаңарады.
export function openLook() {
  const now = LOOKS.find((x) => x.key === cur('look').key);
  if (now) tab = now.tab;
  paintThumbs();
}

// Бір түрдің үлгі суреті. look бос болса «Жоқ». Қолданушы өз пресетін қосқанда да осы шақырылады (mylooks.js).
export function addLookThumb(look) {
  const b = document.createElement('button');
  b.type = 'button';
  if (look) { b.dataset.key = look.key; b.dataset.tab = look.tab; }
  b.appendChild(Object.assign(document.createElement('canvas'), { width: TW, height: TH }));
  const s = document.createElement('span');
  if (look && look.name) s.textContent = look.name;
  else s.dataset.i18n = look ? 'look.' + look.key : 'lk.none';
  b.appendChild(s);
  b.addEventListener('click', () => {
    put('look', { key: look ? look.key : null });
    refreshUi();
  });
  $('lk-list').appendChild(b);
  if (look && look.name && !$('sh-look').hidden) paintThumbs(); // парақ ашық тұрса, жаңа үлгі бірден боялады
}
export function removeLookThumb(key) {
  for (const b of [...$('lk-list').children]) if (b.dataset.key === key) b.remove();
}

export function buildLookUi() {
  for (const b of $('lk-tabs').children) b.addEventListener('click', () => { tab = b.dataset.tab; fillLook(); });
  for (const look of [null, ...LOOKS]) addLookThumb(look);
  for (const a of ADJ) {
    const b = document.createElement('button');
    b.type = 'button';
    b.dataset.key = a.key;
    const s = document.createElement('span');
    s.dataset.i18n = 'adj.' + a.key;
    b.append(s, document.createElement('i'));
    b.addEventListener('click', () => { adjKey = a.key; fillLook(); });
    $('lk-adj').appendChild(b);
  }
  $('lk-amount').addEventListener('input', (e) => { put('look', { amount: Number(e.target.value) / 100 }); });
  $('lk-val').addEventListener('input', (e) => {
    put('look', { adj: { ...cur('look').adj, [adjKey]: Number(e.target.value) } });
    refreshUi();
  });
  $('lk-reset').addEventListener('click', () => {
    // Тек ашық тұрған қойындының мәндері тазарады.
    const adj = { ...cur('look').adj };
    for (const a of ADJ) if ((a.tab || 'adj') === tab) adj[a.key] = 0;
    put('look', { adj });
    refreshUi();
  });
}
