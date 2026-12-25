// Сақтауға: видеоның дыбысына дауыс өңдеуін қолданып, үстіне музыка мен эффектілерді қосады.
import { S } from './core.js';
import { loadSound, scheduleTracks } from './sound.js';
import { buildVoice, prepVoice, setVoice, voiceOn } from './voice.js';

// ---------- Араластыру ----------
// Дыбыс бөлік-бөлігімен (BLOCK секундтан) өңделеді: ұзын видеода да жад аз кетеді.
// Әр бөліктің алдына алдыңғысының соңы (PRE секунд) қосылады: сүзгілер мен жаңғырық бөлік жігінде үзілмейді.
const BLOCK = 15, PRE = 1.5;

// sr, ch: шығатын дыбыстың жиілігі мен арна саны. Музыка да, дауыс өңдеуі де қойылмаса null: дыбыс сол күйі жазылады.
export async function makeMixer(sr, ch) {
  if (!voiceOn() && !S.sound.tracks.length) return null;
  const Ctx = window.OfflineAudioContext || window.webkitOfflineAudioContext;
  if (!Ctx) return null; // браузерде дыбыс өңдеу жоқ: видеоның өз дыбысы сол күйі жазылады
  await Promise.allSettled(S.sound.tracks.map((tr) => loadSound(tr.key)));
  const blockN = Math.round(BLOCK * sr), preN = Math.round(PRE * sr);
  let pend = [], pendN = 0; // өңделмеген бөлшектер (арналары қатар жазылған)
  let done = 0;             // неше үлгі дайын болды
  let tail = null, tailN = 0;

  async function render() {
    const n = pendN, pre = tailN;
    const octx = new Ctx(ch, pre + n, sr);
    const buf = octx.createBuffer(ch, pre + n, sr);
    const keepN = Math.min(preN, pre + n);
    const next = new Float32Array(keepN * ch);
    for (let c = 0; c < ch; c++) {
      const d = buf.getChannelData(c);
      if (pre) d.set(tail.subarray(c * pre, (c + 1) * pre), 0);
      let o = pre;
      for (const p of pend) {
        const l = p.length / ch;
        d.set(p.subarray(c * l, (c + 1) * l), o);
        o += l;
      }
      next.set(d.subarray(pre + n - keepN), c * keepN);
    }
    const src = octx.createBufferSource();
    src.buffer = buf;
    if (voiceOn()) {
      const dn = S.sound.clean > 0;
      if (dn) await prepVoice(octx);
      const voice = buildVoice(octx, { dn });
      setVoice(voice);
      src.connect(voice.input);
      voice.output.connect(octx.destination);
    } else {
      src.connect(octx.destination);
    }
    src.start(0);
    const from = (done - pre) / sr;
    scheduleTracks(octx, octx.destination, from, 0, from + (pre + n) / sr);
    const out = await octx.startRendering();
    const res = new Float32Array(n * ch);
    for (let c = 0; c < ch; c++) {
      const d = out.getChannelData(c);
      const to = res.subarray(c * n, (c + 1) * n);
      for (let i = 0; i < n; i++) to[i] = Math.max(-1, Math.min(1, d[pre + i])); // қосылған дыбыс шектен шықса, қырқылмасын
    }
    pend = [];
    pendN = 0;
    done += n;
    tail = next;
    tailN = keepN;
    return res;
  }

  return {
    // Жаңа бөлшекті қабылдайды, дайын болған бөліктерді қайтарады (көбіне бос тізім).
    async push(data, len) {
      pend.push(data);
      pendN += len;
      return pendN >= blockN ? [await render()] : [];
    },
    async flush() {
      return pendN ? [await render()] : [];
    },
  };
}
