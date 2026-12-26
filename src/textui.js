// Мәтін парағының (#sh-style) CapCut-тағыдай бөліктері: үстіндегі жазу өрісі, «Эффект» қойындысы (обводка, сияние, мөлдірлік)
// және «Анимация» қойындысы (кіру, шығу, айналым). Шаблон, қаріп, түс, өлшем қойындылары tools.js пен fontpick.js-те.
import { $, S } from './core.js';
import { t } from '../i18n.js';
import { ANIM_IN, ANIM_LOOP, ANIM_OFF, ANIM_OUT } from '../textanim.js';
import { COLORS } from '../text.js';
import { buildColorPick, fillPick, mountPick } from './colorpick.js';
import { seek, v } from './play.js';
import { keyboardUp } from './sheetdrag.js';
import { curLine } from './subtitles.js';
import { fillStyle, selText, styleTarget } from './tools.js';

let fxKey = 'ow';   // Эффект қойындысында ашық тұрғаны: ow обводка, gw сияние, op мөлдірлік
let animKey = 'in'; // Анимация қойындысында ашық тұрғаны
let demo = 0;       // анимацияны көрсетіп болған соң тоқтататын таймер

const LISTS = { in: ANIM_IN, out: ANIM_OUT, loop: ANIM_LOOP };
const COL = { ow: 'oc', gw: 'gc' }; // әр эффекттің түсі қай өрісте

// ---------- Пернетақта ----------

// Пернетақта шыққанда жазу парағы мен мәтін парағы оның артында қалмасын.
export function liftSheet() {
  const vv = window.visualViewport;
  if (!vv) return;
  const hid = Math.max(0, window.innerHeight - vv.height - vv.offsetTop);
  const move = hid > 40 ? `translateY(${-Math.round(hid)}px)` : '';
  $('sh-write').style.transform = move;
  $('sh-style').style.transform = move;
  if (move) keyboardUp();
}

// ---------- Толтыру ----------

// Парақ ашылғанда не мән өзгергенде tools.js-тегі fillStyle шақырады.
export function fillTextFx(it) {
  const text = S.tab === 'text' ? selText() : null;
  $('st-in-row').hidden = !text; // субтитрде түр бәріне ортақ, жеке жолды «Жазу» парағы түзетеді
  const input = $('st-input');
  if (text && input.value !== text.text) input.value = text.text;
  for (const b of $('st-fxk').children) b.setAttribute('aria-pressed', String(b.dataset.key === fxKey));
  const col = COL[fxKey];
  $('st-fxc').hidden = !col;
  for (const b of $('st-fxc').children) b.setAttribute('aria-pressed', String(col ? (b.dataset.key || null) === (it[col] || null) : false));
  $('st-fxv').value = String(Math.round((fxKey === 'op' ? it.op ?? 1 : it[fxKey] || 0) * 100));
  $('st-fxlo').dataset.i18n = fxKey === 'op' ? 'fx.clear' : 'fx.none';
  $('st-fxhi').dataset.i18n = fxKey === 'op' ? 'fx.solid' : 'fx.thick';
  for (const id of ['st-fxlo', 'st-fxhi']) $(id).textContent = t($(id).dataset.i18n);
  for (const b of $('st-ak').children) b.setAttribute('aria-pressed', String(b.dataset.key === animKey));
  const cur = (it.anim || ANIM_OFF)[animKey] || '';
  for (const b of $('st-al').children) {
    b.hidden = b.dataset.kind !== animKey && b.dataset.kind !== 'none';
    b.setAttribute('aria-pressed', String(b.dataset.kind === 'none' ? !cur : b.dataset.key === cur));
  }
  fillPick();
}

// Таңдалған анимацияны бірден көрсетеді: мәтіннің басынан (шығу болса соңынан) ойнатып, өзі тоқтайды.
function showAnim() {
  const it = S.tab === 'sub' ? curLine() : selText();
  if (!it) return;
  clearTimeout(demo);
  const from = animKey === 'out' ? Math.max(it.start, it.end - 1) : it.start;
  seek(from + 0.001);
  v.play().catch(() => {});
  demo = setTimeout(() => { if (S.sheet === 'style') v.pause(); }, (Math.min(it.end, from + 2.2) - from) * 1000 / (S.speed || 1) + 150);
}

// ---------- Байлау ----------

export function buildTextUi() {
  const fill = () => { const it = styleTarget(); if (it) fillTextFx(it); };
  $('st-input').addEventListener('input', (e) => {
    const it = S.tab === 'text' ? selText() : null;
    if (it) it.text = e.target.value;
  });
  $('st-input').addEventListener('keydown', (e) => { if (e.key === 'Enter') e.target.blur(); });
  for (const b of $('st-fxk').children) b.addEventListener('click', () => { fxKey = b.dataset.key; fill(); });
  const dot = (c, i) => {
    const b = document.createElement('button');
    b.type = 'button';
    if (c) { b.dataset.key = c; b.style.setProperty('--c', c); b.dataset.i18nAria = 'color.' + i; }
    else { b.className = 'dot-auto'; b.dataset.i18nAria = 'fx.auto'; }
    b.addEventListener('click', () => {
      const it = styleTarget();
      if (!it || !COL[fxKey]) return;
      it[COL[fxKey]] = c;
      if (!(it[fxKey] > 0)) it[fxKey] = 0.5; // түс таңдалса, эффект те қосылады
      it.tpl = null;
      fill();
    });
    $('st-fxc').appendChild(b);
  };
  dot(null, 0);
  COLORS.forEach(dot);
  // Кез келген түс: мәтіннің өз түсі мен эффекттің (обводка, сияние) түсі.
  buildColorPick();
  mountPick($('st-colors'), () => styleTarget()?.color, (c) => { const it = styleTarget(); if (it) { it.color = c; it.tpl = null; } }, fillStyle);
  mountPick($('st-fxc'), () => { const it = styleTarget(); return it && COL[fxKey] ? it[COL[fxKey]] : null; }, (c) => {
    const it = styleTarget();
    if (!it || !COL[fxKey]) return;
    it[COL[fxKey]] = c;
    if (!(it[fxKey] > 0)) it[fxKey] = 0.5;
    it.tpl = null;
  }, fillStyle);
  $('st-fxv').addEventListener('input', (e) => {
    const it = styleTarget();
    if (!it) return;
    it[fxKey] = Number(e.target.value) / 100;
    it.tpl = null;
  });
  for (const b of $('st-ak').children) b.addEventListener('click', () => { animKey = b.dataset.key; fill(); });
  const chip = (kind, key) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.dataset.kind = kind;
    b.dataset.key = key;
    b.dataset.i18n = kind === 'none' ? 'fx.none' : `an.${kind}.${key}`;
    b.addEventListener('click', () => {
      const it = styleTarget();
      if (!it) return;
      it.anim = { ...ANIM_OFF, ...it.anim, [animKey]: key || null };
      fill();
      if (key) showAnim();
    });
    $('st-al').appendChild(b);
  };
  chip('none', '');
  for (const kind of ['in', 'out', 'loop']) for (const key of LISTS[kind]) chip(kind, key);
}
