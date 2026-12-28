// Төменгі құралдар: құралды ашу-жабу, мәтін қосу, стиль мен жазу парақтары.
import { t } from '../i18n.js';
import {
  COLORS, family, FONTS, loadFont, loadGroup, LOOK_RESET, SIZE_MAX, SIZE_MIN, STYLES, TEMPLATES,
} from '../text.js';
import { makeLines, sureWords } from '../subs.js';
import { $, outDuration, S, T } from './core.js';
import { buildFontUi, fillFonts, openFontGroup } from './fontpick.js';
import { v } from './play.js';
import { neighbour, placeClip } from './pieces.js';
import { selPic } from './pics.js';
import { placeSel, selItem } from './selbar.js';
import { stopDemo } from './soundplay.js';
import { fillMix, fillSounds, fillVol } from './soundui.js';
import { fillBg } from './bgui.js';
import { fillOut } from './outui.js';
import { fillCover } from './cover.js';
import { fillFx } from './fxui.js';
import { fillLook } from './lookui.js';
import { fillShade } from './shade.js';
import { fillPack } from './packui.js';
import { fillSubPanel } from './subtitles.js';
import { fillTextFx } from './textui.js';
import { fillTrans } from './transui.js';
import { fillMark } from './mark.js';

// ---------- Құралдар ----------

let fontsAsked = false;
let styleTab = 'tpl';
export const clamp = (x, a, b) => Math.min(b, Math.max(a, x));

export function selText() { return S.texts.find((x) => x.id === S.sel) || null; }
export function styleTarget() { return S.tab === 'sub' ? (S.subs.lines.length ? S.subs.style : null) : S.tab === 'text' ? selText() : null; }

// Экрандағы бәрін қазіргі күйге келтіреді: қай құрал ашық, қай парақ ашық, не таңдалған.
export function refreshUi() {
  if (S.sheet === 'style' && !styleTarget()) S.sheet = null;
  if (S.sheet === 'write' && !selItem()) S.sheet = null;
  if ((S.tab === 'track' || S.tab === 'pic' || S.tab === 'band') && !selItem()) { S.tab = null; S.sheet = null; }
  $('dock').hidden = !!S.tab;
  $('p-cut').hidden = S.tab !== 'cut';
  $('p-clip').hidden = S.tab !== 'clip';
  $('p-gap').hidden = S.tab !== 'gap';
  $('tl-add').hidden = S.tab === 'clip'; // бөлік таңдалғанда оң жақ тұтқаны жаппасын
  $('p-text').hidden = S.tab !== 'text' && S.tab !== 'sub';
  $('p-layer').hidden = S.tab !== 'layer';
  $('p-sound').hidden = S.tab !== 'sound';
  $('p-track').hidden = S.tab !== 'track';
  $('p-pic').hidden = S.tab !== 'pic';
  $('p-band').hidden = S.tab !== 'band';
  if (S.tab === 'pic') { $('pc-cut').setAttribute('aria-pressed', String(!!selPic()?.cut)); $('pc-cut').disabled = !!selPic()?.vid; }
  // Парақтар: ашық тұрғаны ғана толтырылады.
  const sheets = { snd: fillSounds, fx: fillFx, mix: fillMix, vol: fillVol, shade: fillShade, bg: fillBg, look: fillLook, out: fillOut, cover: fillCover, pack: fillPack, trans: fillTrans, mark: fillMark };
  for (const k in sheets) {
    $('sh-' + k).hidden = S.sheet !== k;
    if (S.sheet === k) sheets[k]();
  }
  if (S.sheet !== 'snd') stopDemo();
  for (const k of ['style', 'write']) $('sh-' + k).hidden = S.sheet !== k;
  fillSubPanel();
  if (S.tab === 'clip' && S.piece) {
    $('cl-del').disabled = outDuration() * S.speed - (S.piece.end - S.piece.start) < 0.1; // соңғы қалған бөлікті өшіртпейміз
    $('cl-left').disabled = !neighbour(S.piece, -1);
    $('cl-right').disabled = !neighbour(S.piece, 1);
  }
  $('tx-copy').hidden = S.tab !== 'text';
  $('tx-copy').disabled = !selText();
  $('sb-clear').hidden = S.tab !== 'sub';
  if (S.sheet === 'style') fillStyle();
  if (S.sheet === 'write') fillWrite();
  placeSel();
  placeClip();
}

export function openTool(tab) {
  S.tab = tab;
  S.sheet = null;
  S.piece = null;
  refreshUi();
}

export function closeTool() {
  document.activeElement?.blur?.();
  S.tab = null;
  S.sheet = null;
  S.piece = null;
  refreshUi();
}

// Таңдалған нәрсе (бөлік, мәтін, субтитр жолы, дыбыс жолы) тұрса, таңдауды алып, құралдар тізіміне қайтады.
export function dropSel() {
  if (S.tab !== 'clip' && S.tab !== 'gap' && !selItem()) return false;
  S.sel = null;
  S.trackSel = null;
  S.picSel = null;
  S.bandSel = null;
  closeTool();
  return true;
}

export function selectText(id) {
  S.sel = id;
  S.tab = 'text';
  refreshUi();
}

export function addText() {
  v.pause();
  const prev = selText() || S.texts[S.texts.length - 1];
  const start = clamp(T.scrub, 0, Math.max(0, S.duration - 0.3));
  const end = Math.min(S.duration, start + 3);
  const busy = S.texts.filter((x) => x.start < end && x.end > start).length;
  const look = prev
    ? { font: prev.font, size: prev.size, color: prev.color, style: prev.style, upper: prev.upper, track: prev.track, edge: prev.edge, bg: prev.bg, tpl: prev.tpl, ow: prev.ow, oc: prev.oc, gw: prev.gw, gc: prev.gc, op: prev.op }
    : { font: 'montserrat', size: 0.085, color: '#FFFFFF', style: 'shadow', ...LOOK_RESET, tpl: null };
  const item = { id: S.nextId++, text: t('tx.new'), ...look, x: 0.5, y: clamp(0.3 + busy * 0.12, 0.12, 0.88), start, end };
  S.texts.push(item);
  loadFont(item.font).catch(() => {});
  S.sel = item.id;
  S.tab = 'text';
  openWrite(true);
}

export function removeText() {
  S.texts = S.texts.filter((x) => x.id !== S.sel);
  S.sel = null;
  S.sheet = null;
  refreshUi();
}

// Түр парағы: шаблон, қаріп, түс, өлшем. Мәтінге де, субтитрге де ортақ.
export function buildStyleUi() {
  const pick = (fn) => () => {
    const it = styleTarget();
    if (!it) return;
    fn(it);
    fillStyle();
  };
  for (const tp of TEMPLATES) {
    const b = document.createElement('button');
    b.type = 'button';
    b.dataset.key = tp.key;
    const s = document.createElement('span');
    s.dataset.i18n = 'tpl.' + tp.key;
    if (tp.look.upper) s.dataset.up = '';
    const f = FONTS.find((x) => x.key === tp.look.font);
    s.style.fontFamily = `"${family(tp.look.font)}", var(--sans)`;
    s.style.fontWeight = f.weight;
    s.style.color = tp.look.color;
    if (tp.look.style === 'box') s.style.background = tp.look.bg || '#000';
    b.appendChild(s);
    b.addEventListener('click', pick((it) => applyTpl(it, tp)));
    $('st-tpls').appendChild(b);
  }
  buildFontUi();
  for (const st of STYLES) {
    const b = document.createElement('button');
    b.type = 'button';
    b.dataset.key = st.key;
    b.dataset.i18n = 'style.' + st.key;
    b.addEventListener('click', pick((it) => { it.style = st.key; it.bg = null; it.tpl = null; }));
    $('st-styles').appendChild(b);
  }
  COLORS.forEach((c, i) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.dataset.key = c;
    b.style.setProperty('--c', c);
    b.dataset.i18nAria = 'color.' + i;
    b.addEventListener('click', pick((it) => { it.color = c; it.tpl = null; }));
    $('st-colors').appendChild(b);
  });
  $('st-size').addEventListener('input', (e) => {
    const it = styleTarget();
    if (it) it.size = SIZE_MIN + (Number(e.target.value) / 100) * (SIZE_MAX - SIZE_MIN);
  });
  for (const b of $('st-tabs').children) {
    b.addEventListener('click', () => { styleTab = b.dataset.tab; fillStyle(); });
  }
}

export function applyTpl(it, tp) {
  Object.assign(it, LOOK_RESET, tp.look);
  it.tpl = tp.key;
  loadFont(it.font).catch(() => {});
  if (S.tab !== 'sub') return;
  it.x = 0.5;
  it.y = tp.y;
  // Жолға неше сөз сыятыны шаблонға байланысты. Қолмен түзетілген жолдарды бұзбаймыз.
  if (S.subs.words && !S.subs.edited) setLines(tp.lines);
}

export function setLines(opts) {
  S.subs.lines = makeLines(sureWords(S.subs.words, S.sure), opts).map((l) => ({ ...l, id: S.nextId++ }));
  S.subSel = null;
  fillSubPanel();
  placeSel();
}

export function fillStyle() {
  const it = styleTarget();
  if (!it) return;
  for (const b of $('st-tabs').children) b.setAttribute('aria-selected', String(b.dataset.tab === styleTab));
  for (const el of $('sh-style').querySelectorAll('.sh-b')) el.hidden = el.dataset.tab !== styleTab;
  for (const b of $('st-tpls').children) b.setAttribute('aria-pressed', String(b.dataset.key === it.tpl));
  fillFonts(it);
  for (const b of $('st-styles').children) b.setAttribute('aria-pressed', String(b.dataset.key === it.style));
  for (const b of $('st-colors').children) b.setAttribute('aria-pressed', String(b.dataset.key === it.color));
  $('st-size').value = String(Math.round(((it.size - SIZE_MIN) / (SIZE_MAX - SIZE_MIN)) * 100));
  fillTextFx(it);
}

export function openStyle() {
  if (!styleTarget()) return;
  if (!fontsAsked) {
    fontsAsked = true;
    loadGroup('top'); // шаблон үлгілері осы блоктың қаріптерімен жазылған
  }
  openFontGroup(styleTarget());
  S.sheet = 'style';
  refreshUi();
}

// Жазу парағы: субтитр жолын түзету. Мәтінде бөлек жазу парағы жоқ: жазу өрісі түр парағының үстінде тұрады (CapCut-тағыдай).
export function fillWrite() {
  const it = selItem();
  if (!it) return;
  const sub = S.tab === 'sub';
  $('wr-prev').hidden = !sub;
  $('wr-next').hidden = !sub;
  const input = $('wr-input');
  if (input.value !== it.text) input.value = it.text;
}

export function openWrite(selectAll) {
  if (!selItem()) return;
  v.pause();
  if (S.tab === 'text') {
    openStyle();
    $('st-input').focus();
    if (selectAll === true) $('st-input').select();
    return;
  }
  S.sheet = 'write';
  refreshUi();
  const input = $('wr-input');
  input.focus();
  if (selectAll === true) input.select();
}
