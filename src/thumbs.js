// Таймлайндағы кадр суреттері: әр видеодан бірнеше секунд сайын бір кішкентай сурет алынады.
import { ALL_FORMATS, BlobSource, Input, VideoSampleSink } from '../vendor/mediabunny.min.js';
import { PPS, S, TL } from './core.js';

// Кадр суреттері: әр видеодан бірнеше секунд сайын бір кішкентай сурет аламыз (src.thumbs).
// Видео қосылғанда қайта шақырылады: бұрын алынған суреттер сақталады, тек жетпейтіні алынады.
let thumbJob = null;
export const stopThumbs = () => { thumbJob = null; };
export async function buildThumbs() {
  const job = thumbJob = {};
  if (!S.canDecodeVideo) return;
  for (const src of [...S.srcs]) {
    src.thumbStep = Math.max((TL.thumb / PPS) * 2, src.duration / 60);
    const n = Math.max(1, Math.ceil(src.duration / src.thumbStep));
    if (src.thumbNext >= n) continue;
    let input;
    try {
      input = new Input({ source: new BlobSource(src.file), formats: ALL_FORMATS });
      const vt = await input.getPrimaryVideoTrack();
      const sink = new VideoSampleSink(vt);
      for (let i = src.thumbNext; i < n; i++) {
        while (S.abort && thumbJob === job) await new Promise((r) => setTimeout(r, 400)); // сақтау жүріп жатса, кедергі жасамаймыз
        if (thumbJob !== job) return;
        const sample = await sink.getSample(Math.min(Math.max(0, src.duration - 0.05), i * src.thumbStep + 0.05));
        if (thumbJob !== job) { sample?.close(); return; }
        if (sample) {
          const c = document.createElement('canvas');
          c.width = c.height = 96;
          sample.drawWithFit(c.getContext('2d'), { fit: 'cover' });
          sample.close();
          src.thumbs[i] = c;
        }
        src.thumbNext = i + 1;
        await new Promise((r) => setTimeout(r, 0));
      }
    } catch (e) {
      console.error(e);
    } finally {
      input?.dispose?.();
    }
  }
}
