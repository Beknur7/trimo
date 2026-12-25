// Дауыс өңдеу (аудиомикс): видеоның өз дыбысына қойылатын тізбек. Алдын ала тыңдау мен сақтауға ортақ.
import { S } from './core.js';
import { levelGain } from './loud.js';

// ---------- Дауыс өңдеу ----------
// Пресет ползунктардың дайын жиыны ғана: таңдаған соң әрқайсысын қолмен өзгертуге болады.
// bass: жуан үн, clear: айқындық, tight: тығыздық (дауыс тегістеледі), clean: шуды азайту (denoise-worklet.js),
// echo: жаңғырық, level: қаттылықты теңестіру (loud.js).

export const MIXES = [
  { key: 'std', p: { bass: 0, clear: 0, tight: 0, clean: 0, echo: 0, level: 0 } },
  { key: 'frame', p: { bass: -15, clear: 35, tight: 30, clean: 55, echo: 0, level: 100 } },
  { key: 'studio', p: { bass: 20, clear: 45, tight: 60, clean: 35, echo: 0, level: 100 } },
  { key: 'cinema', p: { bass: 45, clear: 15, tight: 45, clean: 10, echo: 25, level: 100 } },
];
export const MIX_ADJ = [
  { key: 'vol', min: 0, max: 200, zero: 100 }, { key: 'bass', min: -100, max: 100, zero: 0 }, { key: 'clear', min: -100, max: 100, zero: 0 },
  { key: 'tight', min: 0, max: 100, zero: 0 }, { key: 'clean', min: 0, max: 100, zero: 0 }, { key: 'echo', min: 0, max: 100, zero: 0 },
  { key: 'level', min: 0, max: 100, zero: 0 },
];
export const soundOff = () => ({ vol: 100, bass: 0, clear: 0, tight: 0, clean: 0, echo: 0, level: 0, tracks: [] });

// Дауысқа бірдеңе қойылған ба. Қойылмаса, дыбыс тізбектен мүлдем өтпейді.
export const voiceOn = (s = S.sound) => MIX_ADJ.some((a) => (s[a.key] ?? a.zero) !== a.zero);
// Қазіргі мәндер қай пресетке сәйкес келеді (қолмен өзгертілсе, ешқайсысына).
export const mixKey = (s = S.sound) => (MIXES.find((m) => Object.keys(m.p).every((k) => m.p[k] === (s[k] ?? 0))) || {}).key || null;

// Жаңғырықтың үлгісі: бәсеңдейтін шу. Кездейсоқ сандар тұрақты, сондықтан тыңдаған мен сақталған бірдей шығады.
function impulse(ctx) {
  const sr = ctx.sampleRate, n = Math.round(sr * 1.4);
  const buf = ctx.createBuffer(2, n, sr);
  for (let c = 0; c < 2; c++) {
    const d = buf.getChannelData(c);
    let seed = 1234567 + c * 7919;
    for (let i = 0; i < n; i++) {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      d[i] = (seed / 2147483648 - 1) * Math.pow(1 - i / n, 3.2);
    }
  }
  return buf;
}

// Шу азайтқыш бөлек модульде (AudioWorklet) тұрады: тізбекті құрмас бұрын осы шақырылады.
// Браузер қолдамаса не модуль жүктелмесе, тізбек онсыз құрылады (шу тек сүзгімен азаяды).
const ready = new window.WeakSet();
const DN_URL = new URL('../denoise-worklet.js', import.meta.url);
let works = null;
// Бір реттік сынақ: модуль арқылы өткен үн шынымен шыға ма. Кей браузерде модуль қосылғанымен үнсіз қалуы мүмкін:
// ондайда шу азайтқыш тізбекке кірмейді, дыбыс жоғалмайды.
function dnWorks(sr) {
  works ||= (async () => {
    const Ctx = window.OfflineAudioContext || window.webkitOfflineAudioContext;
    const o = new Ctx(1, Math.round(sr * 0.2), sr);
    await o.audioWorklet.addModule(DN_URL);
    const osc = o.createOscillator();
    const node = new window.AudioWorkletNode(o, 'trimo-denoise');
    osc.connect(node);
    node.connect(o.destination);
    osc.start();
    const d = (await o.startRendering()).getChannelData(0);
    let e = 0;
    for (let i = d.length >> 1; i < d.length; i++) e += d[i] * d[i];
    return e / (d.length >> 1) > 0.05;
  })().catch(() => false);
  return works;
}
export async function prepVoice(ctx) {
  if (ready.has(ctx) || !ctx.audioWorklet || !window.AudioWorkletNode) return;
  try {
    if (!(await dnWorks(ctx.sampleRate))) return;
    await ctx.audioWorklet.addModule(DN_URL);
    ready.add(ctx);
  } catch (e) {
    console.error(e);
  }
}

// Тізбек: шу азайтқыш → күші → төменгі шу сүзгісі → жоғарғы шу сүзгісі → жуан үн → айқындық → тегістеу
// → қаттылықты теңестіру → шектегіш → шығыс; тегістеуден кейін қатарында жаңғырық.
// dn: false болса, шу азайтқыш қосылмайды (сақтауда шу азайту қойылмаса, оның кідірісі де керек емес).
export function buildVoice(ctx, opt = {}) {
  const n = {
    input: ctx.createGain(), vol: ctx.createGain(), hp: ctx.createBiquadFilter(), lp: ctx.createBiquadFilter(), low: ctx.createBiquadFilter(),
    mid: ctx.createBiquadFilter(), comp: ctx.createDynamicsCompressor(), rev: ctx.createConvolver(), wet: ctx.createGain(),
    auto: ctx.createGain(), lim: ctx.createDynamicsCompressor(), output: ctx.createGain(), dn: null,
  };
  if (ready.has(ctx) && opt.dn !== false) {
    try { n.dn = new window.AudioWorkletNode(ctx, 'trimo-denoise'); } catch (e) { console.error(e); }
  }
  n.lim.threshold.value = -1.5;
  n.lim.knee.value = 0;
  n.lim.ratio.value = 20;
  n.lim.attack.value = 0.002;
  n.lim.release.value = 0.1;
  n.hp.type = 'highpass';
  n.lp.type = 'lowpass';
  n.low.type = 'lowshelf';
  n.low.frequency.value = 170;
  n.mid.type = 'peaking';
  n.mid.frequency.value = 3200;
  n.mid.Q.value = 0.8;
  n.comp.knee.value = 18;
  n.comp.attack.value = 0.006;
  n.comp.release.value = 0.18;
  n.rev.buffer = impulse(ctx);
  if (n.dn) { n.input.connect(n.dn); n.dn.connect(n.vol); } else n.input.connect(n.vol);
  n.vol.connect(n.hp);
  n.hp.connect(n.lp);
  n.lp.connect(n.low);
  n.low.connect(n.mid);
  n.mid.connect(n.comp);
  n.comp.connect(n.auto);
  n.comp.connect(n.rev);
  n.rev.connect(n.wet);
  n.wet.connect(n.auto);
  n.auto.connect(n.lim);
  n.lim.connect(n.output);
  return n;
}

export function setVoice(n, s = S.sound) {
  n.vol.gain.value = s.vol / 100;
  if (n.dn) n.dn.parameters.get('amount').value = s.clean / 100;
  // Шу азайтқыш бар болса, сүзгілер тек гүрілді алады; жоқ болса, бұрынғыдай жоғарғы жиілікті де қысады.
  n.hp.frequency.value = 20 + s.clean * (n.dn ? 0.9 : 1.3);
  n.lp.frequency.value = 19000 - s.clean * (n.dn ? 50 : 110);
  n.auto.gain.value = levelGain(s.level);
  n.low.gain.value = s.bass * 0.12;
  n.mid.gain.value = s.clear * 0.1;
  n.comp.threshold.value = -s.tight * 0.34;
  n.comp.ratio.value = 1 + s.tight * 0.07;
  n.wet.gain.value = (s.echo / 100) * 0.5;
}
