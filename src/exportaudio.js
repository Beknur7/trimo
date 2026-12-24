// Сақтау: дыбыс жолы. Қалатын бөліктердің дыбысын ретімен оқып, кескен жерін жұмсартып, жаңа файлға жазады.
import { AudioSample, AudioSampleSink } from '../vendor/mediabunny.min.js';
import { fitAudio } from './audiofit.js';
import { FADE } from './core.js';
import { abortError } from './export.js';
import { makeMixer } from './soundmix.js';

// runs: қалатын бөліктер (clips.js runsFor); tracks(src): сол видеоның ашылған жолдары; sr, ch: шығатын пішін.
export async function writeAudio(runs, tracks, audioSource, sr, ch, signal) {
  let outFrames = 0; // бөліктерден неше үлгі алынды
  let wrote = 0;     // файлға неше үлгі жазылды (араластырғыш бөлік-бөлігімен қайтарады, сондықтан кешігіп жүреді)
  const write = async (data) => {
    const out = new AudioSample({ data, format: 'f32-planar', numberOfChannels: ch, sampleRate: sr, timestamp: wrote / sr });
    wrote += data.length / ch;
    await audioSource.add(out);
    out.close();
  };
  // Музыка не дауыс өңдеуі қойылса, дыбыс жазылар алдында араластырғыштан өтеді.
  const mixer = await makeMixer(sr, ch);
  const emit = async (data, len) => {
    if (len <= 0) return;
    outFrames += len;
    if (!mixer) { await write(data); return; }
    for (const part of await mixer.push(data, len)) await write(part);
  };
  for (let ri = 0; ri < runs.length; ri++) {
    const run = runs[ri];
    const { at } = await tracks(run.src);
    const stop = Math.round((run.o + run.end - run.in) * sr); // осы бөлік біткенде жаңа видеода неше дыбыс үлгісі болуы керек
    const begin = outFrames;
    const fadeIn = ri > 0 || run.in > 0.001;
    const fadeOut = ri < runs.length - 1 || run.end < run.src.duration - 0.001;
    for await (const sample of new AudioSampleSink(at).samples(run.in, run.end)) {
      if (signal.aborted) { sample.close(); throw abortError(); }
      const data = fitAudio(sample, run, sr, ch, stop - outFrames);
      sample.close();
      if (!data) continue;
      const len = data.length / ch;
      // Кескен жердің екі шетінде дыбысты жұмсартамыз.
      for (let i = 0; i < len; i++) {
        const a = (outFrames - begin + i) / sr, b = (stop - outFrames - i) / sr;
        let gain = 1;
        if (fadeIn && a < FADE) gain = Math.max(0, a / FADE);
        if (fadeOut && b < FADE) gain = Math.min(gain, Math.max(0, b / FADE));
        if (gain < 1) for (let c = 0; c < ch; c++) data[c * len + i] *= gain;
      }
      await emit(data, len);
    }
    // Дыбыс видеодан қысқа болса, қалғанын тыныштықпен толтырамыз: әйтпесе келесі бөліктің дыбысы ерте шығады.
    await emit(new Float32Array((stop - outFrames) * ch), stop - outFrames);
  }
  if (mixer) for (const part of await mixer.flush()) await write(part);
  audioSource.close();
}
