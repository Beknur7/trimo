// Дыбысты алдын ала тыңдау: музыка мен эффектілерді видеомен қатар ойнатады, дауыс өңдеуін ойнатқышқа қосады.
import { outTime, S, T } from './core.js';
import { v, vb } from './play.js';
import { loadSound, scheduleTracks, soundBuf, soundRev } from './sound.js';
import { buildVoice, prepVoice, setVoice, voiceOn } from './voice.js';

// ---------- Тыңдау ----------

let ac = null;
let voice = null;   // ойнатқыштың дыбысы өтетін тізбек (бір рет қосылады, сосын тек мәндері өзгереді)
let voiceSig = '';
let building = false; // тізбек құрылып жатыр (шу азайтқыш модулі жүктелгенше)
let live = [];      // қазір ойнап тұрған жолдар
let anchor = null;  // олар қай сәттен бастап қойылды
let demo = null;    // қордан тыңдалып тұрған дыбыс
export let demoKey = null;
let onDemo = () => {};
export const watchDemo = (fn) => { onDemo = fn; };

function ctxNow() {
  if (!ac) {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return null;
    ac = new Ctx();
  }
  if (ac.state !== 'running') ac.resume().catch(() => {});
  return ac;
}

// Саусақ басылған сәтте шақырылады: браузер дыбысты тек сонда қосуға рұқсат береді.
// Дауыс өңдеуі қойылмаса, ойнатқышқа тимейміз: видеоның дыбысы бұрынғыдай тікелей шығады.
export function wakeSound() {
  if (!S.sound.tracks.length && !voiceOn() && !voice) return;
  const ctx = ctxNow();
  if (!ctx || !voiceOn() || voice || building) return;
  building = true;
  prepVoice(ctx).then(() => {
    const n = buildVoice(ctx);
    n.output.connect(ctx.destination);
    for (const el of [v, vb]) ctx.createMediaElementSource(el).connect(n.input);
    voice = n;
  }).catch((e) => console.error(e));
}

function stopLive() {
  for (const s of live) { try { s.stop(); } catch { /* әлі басталмаған */ } s.disconnect(); }
  live = [];
  anchor = null;
}

// Әр кадрда шақырылады: видео ойнап тұрса, жолдар онымен қатар жүреді.
export function soundTick() {
  if (voice) {
    const sig = [S.sound.vol, S.sound.bass, S.sound.clear, S.sound.tight, S.sound.clean, S.sound.echo, S.sound.level, S.srcs.length].join();
    if (sig !== voiceSig) { voiceSig = sig; setVoice(voice); }
  }
  if (!ac || v.paused || !S.sound.tracks.length) {
    if (live.length || anchor) stopLive();
    return;
  }
  if (v.seeking || ac.state !== 'running') return;
  const now = outTime(T.scrub);
  const sig = soundRev + '|' + S.sound.tracks.map((x) => [x.id, x.start, x.end, x.off, x.vol].join()).join(';');
  // Видео мен дыбыс сағаты аздап алшақтаса, тимейміз: қайта қойған сайын дыбыс үзіліп естіледі.
  if (anchor && anchor.sig === sig && Math.abs(anchor.out + (ac.currentTime - anchor.at) - now) < 0.25) return;
  stopLive();
  for (const tr of S.sound.tracks) if (!soundBuf(tr.key)) loadSound(tr.key).catch(() => {});
  const at = ac.currentTime + 0.02;
  live = scheduleTracks(ac, ac.destination, now, at);
  anchor = { at, out: now, sig };
}

// ---------- Қордан тыңдап көру ----------

export function stopDemo() {
  if (!demoKey) return;
  const s = demo;
  demo = null;
  demoKey = null;
  if (s) { try { s.stop(); } catch { /* әлі басталмаған */ } s.disconnect(); }
  onDemo();
}

export async function playDemo(key) {
  const same = demoKey === key;
  stopDemo();
  if (same) return;
  const ctx = ctxNow();
  if (!ctx) throw new Error('no audio');
  demoKey = key;
  onDemo();
  let buf;
  try { buf = await loadSound(key); } catch (e) { if (demoKey === key) stopDemo(); throw e; }
  if (demoKey !== key) return;
  const s = ctx.createBufferSource();
  s.buffer = buf;
  s.connect(ctx.destination);
  s.onended = () => { if (demo === s) stopDemo(); };
  s.start();
  demo = s;
}
