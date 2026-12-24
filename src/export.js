// Сақтау: кесілген видеоны мәтінімен қайта жинап, файл етіп беру.
import { keptSegments } from '../detect.js';
import { t } from '../i18n.js';
import { drawTexts, loadFont } from '../text.js';
import {
  ALL_FORMATS, AudioSample, AudioSampleSink, AudioSampleSource, BlobSource, BufferTarget, canEncodeVideo,
  CanvasSource, getFirstEncodableAudioCodec, getFirstEncodableVideoCodec, Input, Mp4OutputFormat, Output,
  QUALITY_HIGH, VideoSampleSink,
} from '../vendor/mediabunny.min.js';
import { $, activeCuts, even, FADE, fail, fmt, fmtSize, outDuration, S, show } from './core.js';
import { fitAudio } from './audiofit.js';
import { runsFor } from './clips.js';
import { makeLookPass } from './look.js';
import { setBar, UserError } from './open.js';
import { drawShade } from './shade.js';
import { v } from './play.js';
import { subItems } from './subtitles.js';

// ---------- 3. Сақтау ----------

export function openExport() {
  v.pause();
  const kept = keptSegments(activeCuts(), S.duration);
  $('ex-warn').hidden = true;
  $('ex-setup').hidden = false;
  $('ex-run').hidden = true;
  $('ex-done').hidden = true;
  $('ex-sum').textContent = activeCuts().length
    ? t('ex.sum.cut', { a: fmt(S.duration), b: fmt(outDuration()) })
    : t('ex.sum.same', { a: fmt(S.duration) });

  const short = Math.min(S.width, S.height);
  const sizes = [];
  const add = (label, target) => {
    const k = Math.min(1, target / short);
    sizes.push({ label, w: even(S.width * k), h: even(S.height * k) });
  };
  if (short > 720) add('720p', 720);
  if (short > 1080) add('1080p', 1080);
  else sizes.push({ label: short === 1080 ? '1080p' : t('ex.orig'), w: even(S.width), h: even(S.height) });
  S.outSize = sizes[sizes.length - 1];

  const box = $('ex-q');
  box.textContent = '';
  for (const s of sizes) {
    const b = document.createElement('button');
    b.type = 'button';
    b.textContent = `${s.label} · ${s.w}×${s.h}`;
    b.setAttribute('aria-pressed', String(s === S.outSize));
    b.addEventListener('click', () => {
      S.outSize = s;
      for (const o of box.children) o.setAttribute('aria-pressed', String(o === b));
    });
    box.appendChild(b);
  }

  const go = $('ex-go');
  go.removeAttribute('aria-disabled');
  if (!('VideoEncoder' in window)) {
    fail($('ex-warn'), t('ex.err.browser'));
    go.setAttribute('aria-disabled', 'true');
  } else if (!S.canDecodeVideo) {
    fail($('ex-warn'), t('ex.err.format'));
    go.setAttribute('aria-disabled', 'true');
  } else if (!kept.length) {
    fail($('ex-warn'), t('ex.err.allcut'));
    go.setAttribute('aria-disabled', 'true');
  }
  show('export');
}

export async function runExport() {
  const kept = keptSegments(activeCuts(), S.duration);
  $('ex-setup').hidden = true;
  $('ex-run').hidden = false;
  setBar('ex', 0);
  S.abort = new AbortController();
  let lock = null;
  try { lock = await navigator.wakeLock?.request('screen'); } catch { /* міндетті емес */ }
  const t0 = performance.now();
  try {
    const texts = [...subItems(), ...S.texts.filter((x) => x.text.trim())];
    await Promise.allSettled(texts.map((x) => loadFont(x.font)));
    const { blob, audioCodec } = await exportVideo(runsFor(kept), S.outSize, S.abort.signal, (p) => setBar('ex', p), texts);
    if (S.resultUrl) URL.revokeObjectURL(S.resultUrl);
    S.resultUrl = URL.createObjectURL(blob);
    const base = S.name.replace(/\.[^.]+$/, '') || 'video';
    const fileName = `trimo-${base}.mp4`;
    $('ex-v').src = S.resultUrl;
    $('ex-dl').href = S.resultUrl;
    $('ex-dl').download = fileName;
    const secs = Math.round((performance.now() - t0) / 1000);
    let info = t('ex.info', { dur: fmt(outDuration()), size: fmtSize(blob.size), secs });
    if (!audioCodec) info += t('ex.nosound');
    else if (audioCodec !== 'aac') info += t('ex.opus');
    $('ex-info').textContent = info;

    const share = $('ex-share');
    const f = new File([blob], fileName, { type: 'video/mp4' });
    share.hidden = !(navigator.canShare && navigator.canShare({ files: [f] }));
    share.onclick = () => navigator.share({ files: [f] }).catch(() => {});
    S.result = { blob, fileName, audioCodec, secs };

    $('ex-run').hidden = true;
    $('ex-done').hidden = false;
  } catch (e) {
    $('ex-run').hidden = true;
    $('ex-setup').hidden = false;
    if (e?.name !== 'AbortError') {
      console.error(e);
      fail($('ex-warn'), e instanceof UserError ? e.message : t('ex.err.fail'));
    }
  } finally {
    S.abort = null;
    lock?.release?.().catch(() => {});
  }
}

function abortError() {
  return new DOMException(t('stopped'), 'AbortError');
}

// Қалатын бөліктерді ретімен оқып, жаңа MP4-ке жазады. Әр бөлік өз видеосынан алынады (runsFor).
async function exportVideo(runs, size, signal, onProgress, texts = []) {
  const output = new Output({ format: new Mp4OutputFormat({ fastStart: 'in-memory' }), target: new BufferTarget() });
  const inputs = new Map();
  const tracks = async (src) => {
    if (!inputs.has(src.id)) {
      const input = new Input({ source: new BlobSource(src.file), formats: ALL_FORMATS });
      inputs.set(src.id, { input, vt: await input.getPrimaryVideoTrack(), at: await input.getPrimaryAudioTrack() });
    }
    return inputs.get(src.id);
  };
  let started = false;
  try {
    const last = runs[runs.length - 1];
    const total = last.o + last.end - last.in;
    // Дыбыстың пішіні бірінші видеодан алынады, қалғандары соған келтіріледі.
    const sr = S.srcs[0].sampleRate, ch = S.srcs[0].channels;

    const cv = 'OffscreenCanvas' in window ? new OffscreenCanvas(size.w, size.h) : Object.assign(document.createElement('canvas'), { width: size.w, height: size.h });
    const g = cv.getContext('2d', { alpha: false });
    const lookPass = makeLookPass(size.w, size.h); // фильтр не баптау қойылса, әр кадр боялады

    let vCodec = 'avc';
    if (!(await canEncodeVideo('avc', { width: size.w, height: size.h, quality: QUALITY_HIGH }))) {
      vCodec = await getFirstEncodableVideoCodec(output.format.getSupportedVideoCodecs(), { width: size.w, height: size.h });
      if (!vCodec) throw new UserError(t('ex.err.size'));
    }
    const videoSource = new CanvasSource(cv, { codec: vCodec, quality: QUALITY_HIGH, keyFrameInterval: 2 });
    output.addVideoTrack(videoSource);

    let audioSource = null;
    const aCodec = await getFirstEncodableAudioCodec(['aac', 'opus'], { numberOfChannels: ch, sampleRate: sr, quality: QUALITY_HIGH });
    if (aCodec) {
      audioSource = new AudioSampleSource({ codec: aCodec, quality: QUALITY_HIGH });
      output.addAudioTrack(audioSource);
    }

    await output.start();
    started = true;

    // Бір видеоның қатар тұрған бөліктері бір өткенде оқылады: арасы жақын болса, қайта іздегеннен жылдам.
    const groups = [];
    for (const r of runs) {
      const q = groups[groups.length - 1];
      const p = q && q[q.length - 1];
      if (p && p.src === r.src && r.in >= p.end - 1e-3 && r.in - p.end < 4) q.push(r); else groups.push([r]);
    }

    const videoJob = (async () => {
      let lastUi = 0;
      let outEnd = 0;
      for (const grp of groups) {
        const { vt } = await tracks(grp[0].src);
        const sink = new VideoSampleSink(vt);
        let si = 0;
        for await (const sample of sink.samples(grp[0].in, grp[grp.length - 1].end)) {
          if (signal.aborted) { sample.close(); throw abortError(); }
          const ts = sample.timestamp;
          const te = ts + (sample.duration || 1 / 30);
          while (si < grp.length && ts >= grp[si].end) si++;
          if (si >= grp.length) { sample.close(); break; }
          const run = grp[si];
          // Бөліктің басында тұрған кадр сәл ертерек басталуы мүмкін: оны бөліктің басынан көрсетеміз.
          const from = Math.max(ts, run.in);
          const outTs = Math.max(outEnd, run.o + (from - run.in));
          const dur = Math.min(te, run.end) - from - (outTs - (run.o + from - run.in));
          if (te <= run.in + 1e-4 || dur < 1e-3) { sample.close(); continue; }
          g.fillStyle = '#000';
          g.fillRect(0, 0, size.w, size.h);
          sample.drawWithFit(g, { fit: 'contain' });
          if (lookPass) lookPass(g, cv);
          drawShade(g, size.w, size.h);
          if (texts.length) drawTexts(g, size.w, size.h, texts, run.tl + (from - run.in));
          sample.close();
          await videoSource.add(outTs, dur);
          outEnd = outTs + dur;
          const now = performance.now();
          if (now - lastUi > 150) { lastUi = now; onProgress(Math.min(0.99, outTs / total)); }
        }
      }
      videoSource.close();
    })();

    const audioJob = (async () => {
      if (!audioSource) return;
      let outFrames = 0;
      const emit = async (data, len) => {
        if (len <= 0) return;
        const out = new AudioSample({ data, format: 'f32-planar', numberOfChannels: ch, sampleRate: sr, timestamp: outFrames / sr });
        outFrames += len;
        await audioSource.add(out);
        out.close();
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
      audioSource.close();
    })();

    const results = await Promise.allSettled([videoJob, audioJob]);
    const bad = results.find((r) => r.status === 'rejected');
    if (bad) throw bad.reason;

    await output.finalize();
    onProgress(1);
    return { blob: new Blob([output.target.buffer], { type: 'video/mp4' }), audioCodec: aCodec };
  } catch (e) {
    if (started) await output.cancel().catch(() => {});
    throw e;
  } finally {
    for (const x of inputs.values()) x.input.dispose?.();
  }
}
