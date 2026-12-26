// Таймлайндағы жолақтарды салу: мәтін, субтитр, фото, қабат жолақтары (эффект, фильтр, градиент, фон, маска), дыбыс.
// Жолақтардың орны core.js-тегі laneList()-тен алынады.
import { t } from '../i18n.js';
import { bandLabel } from './bands.js';
import { ctx, laneList, S, textRows } from './core.js';
import { trackName } from './sound.js';

// ---------- Жолақтар ----------

const UI_FONT = 'Onest, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
// Бос жолақтағы «+ Мәтін қосу» секілді жазудың экрандағы орны (жолақта бірдеңе болса null).
export const laneAdd = { text: null, sub: null, track: null };
const ADD = { text: 'tl.text', sub: 'tx.auto', track: 'tl.audio' };
// Жолақтың сол жағындағы белгіше мен жолақшаның түсі (styles.css-тегі айнымалы).
const ICON = { text: 'T', sub: '≡', pic: '▣', fx: '✦', look: '◐', shade: '▤', bg: '▧', mask: '◯', track: '♪' };
const INK = { text: 'txi', sub: 'sub', pic: 'pic', fx: 'fxb', look: 'lkb', shade: 'shb', bg: 'bgb', mask: 'mkb', track: 'snd' };

// Бір жолақта тұрған нәрселер, астыңғысынан үстіңгісіне қарай (басқанда да осы ретпен ізделеді).
export function laneItems(ln, rows = textRows()) {
  const k = ln.kind;
  if (k === 'text') return S.texts.filter((x) => rows.of[x.id] === ln.row);
  if (k === 'sub') return S.subs.lines;
  if (k === 'pic') return S.pics;
  if (k === 'track') return [...S.sound.tracks.filter((x) => x.kind !== 'sfx'), ...S.sound.tracks.filter((x) => x.kind === 'sfx')]; // эффект музыканың үстінде
  return S.bands.filter((b) => b.kind === k);
}
const isOn = (k, it) => (k === 'text' ? it.id === S.sel && S.tab === 'text' : k === 'sub' ? it.id === S.subSel && S.tab === 'sub'
  : k === 'pic' ? it.id === S.picSel && S.tab === 'pic' : k === 'track' ? it.id === S.trackSel && S.tab === 'track' : it.id === S.bandSel && S.tab === 'band');
const label = (k, it) => (k === 'text' || k === 'sub' ? it.text.split('\n')[0] : k === 'pic' ? '▣ ' + (it.name || t('pic')) : k === 'track' ? '♪ ' + trackName(it) : bandLabel(it));

// e: { t2x, x0, x1, w, C, rr } (timeline.js-тен: уақыт → x, жолақтың екі шеті, canvas ені, түстер, дөңгелек тіктөртбұрыш).
export function drawLanes({ t2x, x0, x1, w, C, rr }) {
  const rows = textRows();
  const full = S.texts.length ? 1 : 0;
  for (const k in laneAdd) laneAdd[k] = null;
  ctx.textBaseline = 'middle';
  for (const ln of laneList()) {
    const k = ln.kind;
    const y = ln.y + 1, bh = ln.h - 3;
    const items = laneItems(ln, rows);
    const empty = k === 'text' ? !full : !items.length;
    ctx.globalAlpha = empty ? 0.75 : 0.4;
    ctx.fillStyle = empty ? C.raise : C.line;
    rr(x0, y, x1 - x0, bh, 5);
    ctx.fill();
    ctx.globalAlpha = 1;
    if (ln.row === 0 && x0 >= 30) {
      // Жолақтың не екенін сол жағындағы белгіше айтады (таймлайнның басында көрінеді). Әр түрдің өз түсі бар.
      ctx.fillStyle = C[INK[k]];
      rr(x0 - 28, y, 22, bh, 5);
      ctx.fill();
      ctx.fillStyle = C[INK[k] + '-ink'];
      ctx.font = '600 12px ' + UI_FONT;
      ctx.textAlign = 'center';
      ctx.fillText(ICON[k], x0 - 17, y + bh / 2 + 0.5);
      ctx.textAlign = 'left';
    }
    ctx.font = '600 12px ' + UI_FONT;
    if (empty && ADD[k]) {
      // Бос жолақта не қосылатыны жазылып тұрады, сол жазуды басса қосады.
      const text = '+  ' + t(ADD[k]);
      ctx.fillStyle = C.ink3;
      ctx.fillText(text, x0 + 11, y + bh / 2 + 0.5);
      laneAdd[k] = { x: x0, w: Math.ceil(ctx.measureText(text).width) + 28 };
      continue;
    }
    for (const it of items) {
      const a = t2x(it.start), b = t2x(it.end);
      if (b <= 0 || a >= w) continue;
      const on = isOn(k, it);
      const ink = k === 'track' ? (it.kind === 'sfx' ? 'sfx' : 'snd') : INK[k];
      const bw = Math.max(8, b - a - (k === 'sub' ? 1.5 : 0));
      ctx.fillStyle = on ? C['accent-soft'] : C[ink];
      rr(a, y, bw, bh, 5);
      ctx.fill();
      ctx.save();
      ctx.beginPath();
      ctx.rect(a + 4, y, Math.max(0, bw - 8), bh);
      ctx.clip();
      ctx.fillStyle = on ? C.ink : C[ink + '-ink'];
      ctx.fillText(label(k, it), Math.max(a, 0) + 7, y + bh / 2 + 0.5);
      ctx.restore();
      // Кілт кадрлары: жолақтың үстіндегі ақ ромбтар.
      for (const kf of it.keys || []) {
        const kx = t2x(it.start + kf.t), ky = y + bh / 2;
        if (kx < a - 1 || kx > a + bw + 1) continue;
        ctx.beginPath();
        ctx.moveTo(kx, ky - 5); ctx.lineTo(kx + 5, ky); ctx.lineTo(kx, ky + 5); ctx.lineTo(kx - 5, ky);
        ctx.closePath();
        ctx.fillStyle = '#fff';
        ctx.fill();
        ctx.lineWidth = 1;
        ctx.strokeStyle = 'rgba(0,0,0,.6)';
        ctx.stroke();
      }
    }
  }
}
