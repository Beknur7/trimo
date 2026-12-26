// Ортақ негіз: өлшемдер, күй (S, T), экрандағы элементтер, ұсақ көмекшілер.
import { getLang, t } from '../i18n.js';

export const $ = (id) => document.getElementById(id);
export const PPS = 56;   // таймлайн масштабы: 1 секунд = 56 px
// Таймлайнның қабаттары (жоғарыдан төмен): уақыт белгілері, видео жолағы (кадрлар, дауыс толқыны),
// мәтін жолағы (бірнеше қатар болуы мүмкін), субтитр жолағы, дыбыс жолағы (музыка не эффект қосылғанда ғана шығады). Реті CapCut-тағыдай: видео үстінде, қосылатын нәрселер астында.
export const TL = { ruler: 20, lane: 30, slim: 10, thumb: 44, wave: 20 };
export const Y_CLIP = TL.ruler;
export const Y_WAVE = Y_CLIP + TL.thumb;
export const Y_LANE = Y_WAVE + TL.wave + 4;
// Таймлайндағы жолақтар, жоғарыдан төмен. Мәтін, субтитр, дыбыс жолағы әрдайым тұрады (бос болса «+ қосу» жазуымен); фото мен қабат жолақтары (bands.js) бірдеңе қосылғанда ғана шығады.
export const BAND_KINDS = ['fx', 'look', 'shade', 'bg', 'mask'];
export const lanes = () => [...Array(textRows().n).fill('text'), 'sub', ...(S.pics.length ? ['pic'] : []), ...BAND_KINDS.filter((k) => S.bands.some((b) => b.kind === k)), 'track'];
// Таңдалған нәрсе қай жолақта тұр (ештеңе таңдалмаса null).
export function tabLane() {
  if (S.tab === 'band') return (S.bands.find((b) => b.id === S.bandSel) || {}).kind || null;
  return ['text', 'sub', 'pic', 'track'].includes(S.tab) ? S.tab : null;
}
// Жолақтардың орны: { kind, row, y, h }. Бесеуден көп болса, соңғы ұсталған түрден басқасы жіңішке сызық болып жиналады
// (CapCut-тағыдай), әйтпесе видео тым кішірейіп кетеді. Жіңішке жолақты басса, сол түр ашылады.
export const LANES_MAX = 4;
export function laneList() {
  const kinds = lanes();
  let open = tabLane() || T.lane;
  if (!kinds.includes(open)) open = kinds[0];
  const out = [];
  let y = Y_LANE, row = 0;
  kinds.forEach((kind, i) => {
    row = kind === kinds[i - 1] ? row + 1 : 0;
    const h = kinds.length > LANES_MAX && kind !== open ? TL.slim : TL.lane;
    out.push({ kind, row, y, h });
    y += h;
  });
  return out;
}
// Бір уақытта тұрған мәтіндер таймлайнда бірінің астына бірі түседі (CapCut-тағыдай). Қатар мәтіннің өзінде сақталады (`row`),
// сондықтан сүйрегенде мәтін қатардан қатарға өзі секірмейді. Қатары жоқ (жаңа) не көршісімен қабаттасқан мәтін бос қатарға түседі,
// бос қалған қатар жойылады. TEXT_ROWS-тан асқаны соңғы қатарда қалады.
export const TEXT_ROWS = 4;
export function textRows() {
  const done = [];
  const clash = (it, r) => done.some((k) => k.row === r && k.start < it.end && k.end > it.start);
  for (const it of [...S.texts].sort((x, y) => x.id - y.id)) {
    let r = it.row;
    if (!(r >= 0 && r < TEXT_ROWS) || (r < TEXT_ROWS - 1 && clash(it, r))) { r = 0; while (r < TEXT_ROWS - 1 && clash(it, r)) r++; }
    it.row = r;
    done.push(it);
  }
  const live = done.map((k) => k.row).filter((r, i, all) => all.indexOf(r) === i).sort((x, y) => x - y);
  const of = {};
  for (const it of done) { it.row = live.indexOf(it.row); of[it.id] = it.row; }
  return { of, n: Math.max(1, live.length) };
}
export const tlh = () => { const L = laneList(), e = L[L.length - 1]; return e.y + e.h + 4; };
export const FADE = 0.004; // кескен жерде шертпе болмас үшін дыбысты 4 мс-те өшіріп-қосамыз

export const S = {
  srcs: [], segs: [], // ашылған видеолар мен олардың таймлайндағы реті (clips.js)
  name: '', canDecodeVideo: false,
  duration: 0, width: 0, height: 0,
  fmt: null, q: null, // кадр пішіні мен сақтау сапасы (frame.js)
  fps: null, br: null, // сақтау: кадр жиілігінің шегі (null: 30) мен файл сапасы ('low' жеңіл, null қалыпты, 'max' жоғары); outui.js
  db: null, levels: null,
  cuts: [], pauses: [], retakes: [], useRetakes: true, strength: 0.5,
  outSize: null, abort: null, resultUrl: null,
  texts: [], sel: null, nextId: 1,
  layer: [], marks: [], piece: null, // қолмен жасалған өзгерістер қабаты, бөлу белгілері, таңдалған бөлік
  tab: null,   // ашық құрал: null (құралдар тізімі), 'cut', 'clip', 'text', 'sub', 'layer', 'sound', 'track' (таңдалған дыбыс жолы), 'pic' (таңдалған фото), 'band' (таңдалған қабат жолағы)
  sheet: null, // астыдан шыққан парақ: null, 'style', 'write', 'shade', 'look', 'snd', 'mix', 'vol', 'fx', 'bg'
  shade: { key: null, power: 0.7 }, // видео үстіндегі градиент (shade.js)
  look: { key: null, amount: 1, adj: { bright: 0, contrast: 0, sat: 0, warm: 0, fade: 0, vig: 0 } }, // түс: фильтр мен баптау (look.js)
  sound: { vol: 100, bass: 0, clear: 0, tight: 0, clean: 0, echo: 0, tracks: [] }, // дауыс өңдеу (voice.js) мен дыбыс жолдары (sound.js)
  trackSel: null,
  fx: { key: null, power: 0.7, trans: null, tdur: 0.6, mask: null, msize: 0.8, bg: null, bgpow: 0.6, stab: null, spow: 0.6 }, // эффект, видеолар арасындағы өту, маска (fx.js)
  speed: 1, // бүкіл видеоның жылдамдығы (0.5 … 2)
  pics: [], picSel: null, // видео үстіндегі фотолар (pics.js)
  bands: [], bandSel: null, pack: null, // таймлайндағы қабат жолақтары: эффект, фильтр, градиент, фон, маска (bands.js)
  subBusy: false, subJob: null, subSel: null,
  subs: {
    lines: [], words: null, edited: false,
    style: { font: 'jostkz', size: 0.063, color: '#FFFFFF', style: 'shadow', track: -0.035, edge: true, upper: false, bg: null, tpl: 'top', x: 0.5, y: 0.724 },
  },
};

// Бірнеше блок өзгертетін уақыт күйі осында тұрады.
export const T = {
  scrub: 0,        // сызық астындағы сәт, секунд
  lastProg: -1,    // соңғы рет өзіміз қойған айналдыру орны
  userScrollAt: 0, // адам соңғы рет таймлайнды жылжытқан уақыт
  held: false,     // саусақ таймлайнда не тұтқада тұр
  lane: 'text',    // соңғы ұсталған жолақтың түрі: жолақ көп болғанда осы ғана ашық тұрады
  primed: false,
  standbyAt: -2,   // күтіп тұрған ойнатқыш қойылған сәт; -1: керек емес, -2: қайта есептеу керек
  swapOk: true,
};

export const ov = $('ov');
export const og = ov.getContext('2d');
export const tl = $('tl');
export const tlIn = $('tl-in');
export const canvas = $('tlc');
export const ctx = canvas.getContext('2d');

// ---------- көмекші ----------

// Редактордағы қысқа хабар: бірнеше секундтан кейін өзі кетеді.
let toastT = 0;
export function toast(msg) {
  const el = $('toast');
  el.textContent = msg;
  el.hidden = false;
  clearTimeout(toastT);
  toastT = setTimeout(() => { el.hidden = true; }, 4500);
}

export function show(id) {
  for (const s of document.querySelectorAll('.screen')) s.classList.toggle('is-on', s.id === id);
}
export function fmt(t) {
  t = Math.max(0, t);
  const m = Math.floor(t / 60);
  const s = Math.floor(t % 60);
  return m + ':' + String(s).padStart(2, '0');
}
const tr = t; // fmtSec ішінде t уақытты білдіреді, сондықтан аударма функциясының екінші аты керек
export function fmtSec(t) {
  return t.toFixed(1).replace('.', getLang() === 'en' ? '.' : ',') + ' ' + tr('sec');
}
export function fmtSize(bytes) {
  return (bytes / 1048576).toFixed(1).replace('.', getLang() === 'en' ? '.' : ',') + ' ' + t('mb');
}
export function even(n) { return Math.max(2, Math.round(n / 2) * 2); }
export function activeCuts() { return S.cuts.filter((c) => c.on); }
export function cutAt(t) {
  for (const c of S.cuts) if (c.on && t >= c.start && t < c.end) return c;
  return null;
}
// Таймлайн сәті дайын видеоның нешінші секунды болады: кесілген жерлер алынады, жылдамдық ескеріледі.
export function outTime(t) {
  let cut = 0;
  for (const c of S.cuts) {
    if (!c.on) continue;
    if (t >= c.end) cut += c.end - c.start;
    else if (t > c.start) cut += t - c.start;
  }
  return (t - cut) / S.speed;
}
export function outDuration() {
  return (S.duration - activeCuts().reduce((a, c) => a + c.end - c.start, 0)) / S.speed;
}
export function fail(el, msg) { el.textContent = msg; el.hidden = false; }
