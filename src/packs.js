// Дайын шаблондар: бір басқанда субтитрдің түрі, фильтр, градиент және дауыс өңдеуі бірге қойылады.
// Фильтр мен градиент таймлайнға жолақ болып түседі (bands.js), сондықтан адам оларды жылжытып, қысқартып, өшіре алады.
import { loadFont, LOOK_RESET, TEMPLATES } from '../text.js';
import { S } from './core.js';
import { setLines } from './tools.js';
import { MIXES } from './voice.js';

// sub: субтитр шаблоны (text.js TEMPLATES) · look: [фильтр, күші] · shade: [градиент, күші] · mix: дауыс пресеті · music: авто монтаж қоятын музыка.
// swatch: карточкадағы үлгінің түстері (CSS).
export const PACKS = [
  { key: 'top', sub: 'top', look: null, shade: ['down', 0.45], mix: 'studio', music: 'lofi', swatch: 'linear-gradient(180deg, #5B6470, #1B1E24)' },
  { key: 'arsen', sub: 'arsen', look: ['cinema', 0.9], shade: ['both', 0.5], mix: 'cinema', music: 'cinelofi', swatch: 'linear-gradient(160deg, #27323F, #0B0D12)' },
  { key: 'altyn', sub: 'altyn', look: ['golden', 0.8], shade: ['warm', 0.5], mix: 'studio', music: 'uplift', swatch: 'linear-gradient(160deg, #C8792B, #3A1D0A)' },
  { key: 'bordo', sub: 'bordo', look: ['mocha', 0.55], shade: ['wine', 0.6], mix: 'frame', music: 'goodvibe', swatch: 'radial-gradient(circle at 50% 30%, #A5121C, #2A0508)' },
];
export const packOf = (key) => PACKS.find((p) => p.key === key) || null;
export const subTpl = (p) => TEMPLATES.find((x) => x.key === p.sub);

const BAND = {
  look: (v) => ({ key: v[0], amount: v[1], adj: {} }),
  shade: (v) => ({ key: v[0], power: v[1] }),
};

// Шаблонды қояды. key бос болса, шаблон қойған жолақтарды алып тастайды (субтитр түрі мен дауыс сол күйі қалады).
export function applyPack(key) {
  const p = packOf(key);
  S.bands = S.bands.filter((b) => !b.pack);
  if (S.tab === 'band' && !S.bands.some((b) => b.id === S.bandSel)) { S.tab = null; S.bandSel = null; }
  S.pack = p ? p.key : null;
  if (!p) return;
  const tp = subTpl(p);
  Object.assign(S.subs.style, LOOK_RESET, tp.look, { tpl: tp.key, x: 0.5, y: tp.y });
  loadFont(S.subs.style.font).catch(() => {});
  // Жолға неше сөз сыятыны шаблонға байланысты. Қолмен түзетілген жолдарды бұзбаймыз.
  if (S.subs.words && !S.subs.edited) setLines(tp.lines);
  for (const kind of ['look', 'shade']) {
    if (!p[kind]) continue;
    // Бір түрдің жолақтары қабаттаспайды: шаблон сол түрдің бұрынғы жолақтарының орнын алады.
    S.bands = S.bands.filter((b) => b.kind !== kind);
    S.bands.push({ id: S.nextId++, kind, ...BAND[kind](p[kind]), start: 0, end: S.duration, pack: true });
  }
  Object.assign(S.sound, MIXES.find((m) => m.key === p.mix).p);
}
