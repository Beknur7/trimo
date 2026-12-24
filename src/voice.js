// Дауыс өңдеу (аудиомикс): видеоның өз дыбысына қойылатын тізбек. Алдын ала тыңдау мен сақтауға ортақ.
import { S } from './core.js';

// ---------- Дауыс өңдеу ----------
// Пресет ползунктардың дайын жиыны ғана: таңдаған соң әрқайсысын қолмен өзгертуге болады.
// bass: жуан үн, clear: айқындық, tight: тығыздық (дауыс тегістеледі), clean: шуды азайту, echo: жаңғырық.

export const MIXES = [
  { key: 'std', p: { bass: 0, clear: 0, tight: 0, clean: 0, echo: 0 } },
  { key: 'frame', p: { bass: -15, clear: 35, tight: 30, clean: 55, echo: 0 } },
  { key: 'studio', p: { bass: 20, clear: 45, tight: 60, clean: 35, echo: 0 } },
  { key: 'cinema', p: { bass: 45, clear: 15, tight: 45, clean: 10, echo: 25 } },
];
export const MIX_ADJ = [
  { key: 'vol', min: 0, max: 200, zero: 100 }, { key: 'bass', min: -100, max: 100, zero: 0 }, { key: 'clear', min: -100, max: 100, zero: 0 },
  { key: 'tight', min: 0, max: 100, zero: 0 }, { key: 'clean', min: 0, max: 100, zero: 0 }, { key: 'echo', min: 0, max: 100, zero: 0 },
];
export const soundOff = () => ({ vol: 100, bass: 0, clear: 0, tight: 0, clean: 0, echo: 0, tracks: [] });

// Дауысқа бірдеңе қойылған ба. Қойылмаса, дыбыс тізбектен мүлдем өтпейді.
export const voiceOn = (s = S.sound) => MIX_ADJ.some((a) => s[a.key] !== a.zero);
// Қазіргі мәндер қай пресетке сәйкес келеді (қолмен өзгертілсе, ешқайсысына).
export const mixKey = (s = S.sound) => (MIXES.find((m) => Object.keys(m.p).every((k) => m.p[k] === s[k])) || {}).key || null;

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

// Тізбек: күші → төменгі шу сүзгісі → жоғарғы шу сүзгісі → жуан үн → айқындық → тегістеу → шығыс, қатарында жаңғырық.
export function buildVoice(ctx) {
  const n = {
    input: ctx.createGain(), hp: ctx.createBiquadFilter(), lp: ctx.createBiquadFilter(), low: ctx.createBiquadFilter(),
    mid: ctx.createBiquadFilter(), comp: ctx.createDynamicsCompressor(), rev: ctx.createConvolver(), wet: ctx.createGain(), output: ctx.createGain(),
  };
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
  n.input.connect(n.hp);
  n.hp.connect(n.lp);
  n.lp.connect(n.low);
  n.low.connect(n.mid);
  n.mid.connect(n.comp);
  n.comp.connect(n.output);
  n.comp.connect(n.rev);
  n.rev.connect(n.wet);
  n.wet.connect(n.output);
  return n;
}

export function setVoice(n, s = S.sound) {
  n.input.gain.value = s.vol / 100;
  n.hp.frequency.value = 20 + s.clean * 1.3;
  n.lp.frequency.value = 19000 - s.clean * 110;
  n.low.gain.value = s.bass * 0.12;
  n.mid.gain.value = s.clear * 0.1;
  n.comp.threshold.value = -s.tight * 0.34;
  n.comp.ratio.value = 1 + s.tight * 0.07;
  n.wet.gain.value = (s.echo / 100) * 0.5;
}
