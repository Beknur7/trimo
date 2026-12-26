// Эффект, видеолар арасындағы өту және маска. Эффект, маска мен фон таймлайндағы жолақтан алынады (bands.js); өту мен тұрақтандыру S.fx-те. Бәрі grade.js шейдерінің параметріне айналады,
// сондықтан алдын ала көру мен сақталған видео бірдей шығады.
import { bandAt, hasBand } from './bands.js';
import { locate } from './clips.js';
import { outTime, S } from './core.js';
import { placeOf } from './frame.js';
import { stabAt, stabWarm } from './stab.js';

// ---------- Эффект, өту, маска ----------

export const EFFECTS = ['cinema', 'push', 'pulse', 'shake', 'glitch', 'vhs', 'film', 'dream'];
export const TRANS = ['fade', 'white', 'zoom', 'spin', 'slide', 'glitch'];
export const MASKS = ['circle', 'box', 'wide'];
// Адамның артындағы фон: blur бұлдыратады, қалғаны бір түске бояйды.
export const BGS = { blur: null, black: [0, 0, 0], white: [1, 1, 1], green: [0, 0.69, 0.25] };
// key: эффект, power: оның күші (0..1); trans: өту, tdur: ұзақтығы (сек); mask: маска, msize: өлшемі (0..1);
// bg: фон түрі (BGS кілті), bgpow: бұлдыр күші (0..1); stab: стабилизация ('on'), spow: оның күші (0..1).
export const fxOff = () => ({ key: null, power: 0.7, trans: null, tdur: 0.6, mask: null, msize: 0.8, bg: null, bgpow: 0.6, stab: null, spow: 0.6 });

// Түйіскен жерлер (таймлайн уақыты): екі видеоның арасы не орны ауысқан бөліктің шеті. Бір видеодан пауза алынып тасталған жер
// (кейінгі бөлік сол видеоның әрі қарайғы жері) түйіс емес: онда жай секіріс болады, әйтпесе әр алынған паузада өту шығар еді.
export const joins = () => S.segs.slice(1).filter((g, i) => g.src !== S.segs[i].src || g.in < S.segs[i].out - 1e-3).map((g) => g.t0);
export const fxOn = () => !!(S.fx.key || S.fx.mask || S.fx.bg || S.fx.stab || (S.fx.trans && joins().length) || hasBand('fx') || hasBand('mask') || hasBand('bg'));

// Бір саннан әрдайым бірдей шығатын «кездейсоқ» мән (0..1): алдын ала көру мен сақтау бірдей дірілдейді.
const rnd = (n) => { const x = Math.sin(n * 127.1 + 3.7) * 43758.5453; return x - Math.floor(x); };
const ease = (k) => k * k * (3 - 2 * k);
const top = (p, n, x) => { p[n] = Math.max(p[n] || 0, x); };
const mul = (p, x) => { p.zoom = (p.zoom || 1) * x; };
const add = (p, n, x) => { p[n] = (p[n] || 0) + x; };

// a: күші (0..1), tl: таймлайн сәті, part: жолақтың қай жерінде тұрмыз (0..1), age: басынан өткен, left: соңына қалған уақыт (дайын видеоның секунды).
const EF = {
  // Кино: қара жолақ ашылады, кадр баяу жақындайды, шеті қараңғыланады.
  cinema(p, a, tl, part, age, left) {
    p.bars = (0.05 + 0.09 * a) * ease(Math.max(0, Math.min(1, age / 0.8, left / 0.5)));
    mul(p, 1 + 0.06 * a * part);
    p.grain = 0.05 * a;
    p.vig = 0.3 * a;
  },
  push(p, a, tl, part) { mul(p, 1 + 0.3 * a * part); },
  pulse(p, a, tl) { mul(p, 1 + 0.09 * a * Math.exp(-5 * ((tl * 2) % 1))); },
  shake(p, a, tl) {
    p.shx = a * 0.012 * (Math.sin(tl * 31) + Math.sin(tl * 17.3) * 0.6);
    p.shy = a * 0.012 * (Math.cos(tl * 27) + Math.sin(tl * 13.7) * 0.6);
    p.rot = a * 0.01 * Math.sin(tl * 11);
    mul(p, 1 + 0.06 * a);
  },
  glitch(p, a, tl) {
    const burst = rnd(Math.floor(tl * 4)) > 0.7;
    p.rgb = a * (burst ? 0.022 : 0.003);
    if (burst) { p.shx = (rnd(Math.floor(tl * 30) + 7) - 0.5) * 0.07 * a; p.scan = 0.25 * a; }
  },
  vhs(p, a, tl) {
    p.rgb = 0.006 * a;
    p.scan = 0.3 * a;
    p.grain = 0.14 * a;
    p.shx = (rnd(Math.floor(tl * 30)) - 0.5) * 0.004 * a;
  },
  film(p, a, tl) {
    p.grain = 0.25 * a;
    p.vig = 0.35 * a;
    p.dim = 0.07 * a * rnd(Math.floor(tl * 12));
  },
  dream(p, a) { p.blur = 0.05 * a; p.flash = 0.1 * a; p.vig = 0.15 * a; },
};

// k: түйіскен жерге жақындық (шетінде 0, дәл жігінде 1), u: жіктің қай жағы (теріс: алдында, оң: кейін).
const TR = {
  fade(p, k) { top(p, 'dim', k); },
  white(p, k) { top(p, 'flash', k); },
  zoom(p, k) { mul(p, 1 + k * 0.8); top(p, 'blur', k * 0.12); },
  spin(p, k, u) { add(p, 'rot', (u < 0 ? -1 : 1) * k * 0.9); mul(p, 1 + k * 0.9); top(p, 'blur', k * 0.1); },
  slide(p, k, u) { add(p, 'shx', u < 0 ? k : -k); },
  glitch(p, k, u, tl) {
    top(p, 'rgb', k * 0.04);
    add(p, 'shx', (rnd(Math.floor(tl * 30) + 3) - 0.5) * 0.12 * k);
    top(p, 'scan', k * 0.35);
    top(p, 'flash', k * 0.15);
  },
};

// tl сәтіндегі кадрдың шейдер параметрлері. Ештеңе қолданылмаса null.
// shown (тек алдын ала көруде): экранда тұрған кадр { sid: видео, time: оның секунды }.
export function fxParams(tl, shown) {
  const f = S.fx;
  const p = { aspect: S.width / S.height };
  let on = false;
  // Жолақ тұрса, соныкі; әйтпесе бүкіл видеоға қойылғаны (S.fx.key).
  const eb = bandAt('fx', tl);
  const key = eb ? eb.key : f.key;
  if (key && EF[key]) {
    const a0 = eb ? eb.start : 0, a1 = eb ? eb.end : S.duration;
    const part = Math.min(1, Math.max(0, (tl - a0) / Math.max(0.1, a1 - a0)));
    p.seed = rnd(Math.floor(tl * 30)) * 50;
    EF[key](p, eb ? eb.power : f.power, tl, part, outTime(tl) - outTime(a0), eb ? outTime(a1) - outTime(tl) : 9);
    on = true;
  }
  if (f.trans && TR[f.trans]) {
    // Қашықтық дайын видеоның уақытымен өлшенеді: жіктің жанындағы пауза кесілсе де өту көрінеді.
    const half = f.tdur / 2, ot = outTime(tl);
    let u = null;
    for (const j of joins()) {
      const d = tl < j ? Math.min(-0.001, ot - outTime(j)) : ot - outTime(j);
      if (Math.abs(d) < half && (u === null || Math.abs(d) < Math.abs(u) * half)) u = d / half;
    }
    if (u !== null) {
      TR[f.trans](p, ease(1 - Math.abs(u)), u, tl);
      on = true;
    }
  }
  if (f.stab) {
    // Түзету видеоның өз кадрының үлесімен берілген; видео кадрға толық сыймаса, сол үлеске көбейтіледі.
    const at = locate(tl);
    const fix = stabAt(at.src, shown && shown.sid === at.src.id ? shown.time : at.local, f.spow ?? 0.6);
    if (fix) {
      const [, , pw, ph] = placeOf(at.src, at.local);
      add(p, 'shx', -fix.x * pw);
      add(p, 'shy', fix.y * ph);
      mul(p, fix.zoom);
      on = true;
    } else {
      stabWarm(at.src);
    }
  }
  const gb = bandAt('bg', tl);
  const bg = gb ? gb.key : f.bg;
  if (bg) {
    p.bgmode = bg === 'blur' ? 1 : 2;
    p.bgcol = BGS[bg] || [0, 0, 0];
    p.bgblur = 0.01 + 0.04 * ((gb ? gb.pow : f.bgpow) ?? 0.6);
    on = true;
  }
  const mb = bandAt('mask', tl);
  const mask = mb ? mb.key : f.mask;
  if (mask) {
    p.mshape = MASKS.indexOf(mask) + 1;
    p.msize = mb ? mb.size : f.msize;
    on = true;
  }
  return on ? p : null;
}
