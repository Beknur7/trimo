// Сақтау: кесілген видеоны мәтінімен қайта жинап, файл етіп беру.
import { keptSegments } from '../detect.js';
import { t } from '../i18n.js';
import { drawTexts, loadFont } from '../text.js';
import {
  ALL_FORMATS, AudioSampleSource, BlobSource, BufferTarget, canEncodeVideo,
  CanvasSource, getFirstEncodableAudioCodec, getFirstEncodableVideoCodec, Input, Mp4OutputFormat, Output,
  QUALITY_HIGH, QUALITY_MEDIUM, QUALITY_VERY_HIGH, VideoSampleSink,
} from '../vendor/mediabunny.min.js';
import { $, activeCuts, fail, fmt, fmtSize, outDuration, S, show } from './core.js';
import { fillRes, outSize, placeOf, sizes } from './frame.js';
import { trackAll } from './follow.js';
import { writeAudio } from './exportaudio.js';
import { runsFor } from './clips.js';
import { coverOn, paintCover } from './cover.js';
import { makeLookPass } from './look.js';
import { makeSink } from './sink.js';
import { loadCutout } from './cutout.js';
import { stabAll } from './stab.js';
import { drawPics, prepCuts, vidFrames } from './pics.js';
import { setBar, UserError } from './open.js';
import { drawShade, shadeAt } from './shade.js';
import { v } from './play.js';
import { subItems } from './subtitles.js';

// ---------- 3. Сақтау ----------

const LONG = 90; // секунд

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

  // Сапа жоғарғы батырмадағымен бір (frame.js): қай жерден таңдаса да сол сақталады.
  const box = $('ex-q');
  box.textContent = '';
  for (const s of sizes()) {
    const b = document.createElement('button');
    b.type = 'button';
    b.textContent = s.label;
    b.title = `${s.w}×${s.h}`;
    b.setAttribute('aria-pressed', String(s.q === outSize().q));
    b.addEventListener('click', () => {
      S.q = s.q;
      fillRes();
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
    const { blob, audioCodec, prof } = await exportVideo(runsFor(kept), outSize(), S.abort.signal, (p) => setBar('ex', p), texts);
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
    if (secs > outDuration() * 0.5) info += t('ex.prof', { n: prof.n, a: Math.round(prof.wait / 1000), b: Math.round(prof.draw / 1000), c: Math.round(prof.enc / 1000), fps: prof.fps, size: S.width + '×' + S.height }); // баяу жиналса, уақыт қайда кеткені көрінеді (уақытша: телефондағы жылдамдықты білу үшін)
    $('ex-info').textContent = info;

    const share = $('ex-share');
    const f = new File([blob], fileName, { type: 'video/mp4' });
    share.hidden = !(navigator.canShare && navigator.canShare({ files: [f] }));
    share.onclick = () => navigator.share({ files: [f] }).catch(() => {});
    S.result = { blob, fileName, audioCodec, secs, prof };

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

export function abortError() {
  return new DOMException(t('stopped'), 'AbortError');
}

// Қалатын бөліктерді ретімен оқып, жаңа MP4-ке жазады. Әр бөлік өз видеосынан алынады (runsFor).
async function exportVideo(runs, size, signal, onProgress, texts = []) {
  // Ұзын видео (1,5 минуттан артық) бөлік-бөлігімен жиналады: жадты аз алады (sink.js).
  const lastRun = runs[runs.length - 1];
  const sink = (lastRun.o + lastRun.end - lastRun.in) / S.speed > LONG ? makeSink() : null;
  const output = sink
    ? new Output({ format: new Mp4OutputFormat({ fastStart: false }), target: sink.target })
    : new Output({ format: new Mp4OutputFormat({ fastStart: 'in-memory' }), target: new BufferTarget() });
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
    const speed = S.speed, thin = speed >= 1.9, cap = S.fps || 30; // cap: кадр жиілігінің шегі («Формат пен сапа» парағы)
    // Дыбыстың пішіні бірінші видеодан алынады, қалғандары соған келтіріледі.
    // Музыка не эффект қосылса, дыбыс стерео жазылады: видеоның өзі моно болса да, музыка тарылмайды.
    const sr = S.srcs[0].sampleRate, ch = S.sound.tracks.length ? 2 : S.srcs[0].channels;

    const cv = 'OffscreenCanvas' in window ? new OffscreenCanvas(size.w, size.h) : Object.assign(document.createElement('canvas'), { width: size.w, height: size.h });
    const g = cv.getContext('2d', { alpha: false });
    if (S.fx.stab) await stabAll();
    if (S.fmt === 'tall') await trackAll().catch(() => {}); // адам табылмаса, кадр ортасынан алынады
    if (S.fx.bg || S.bands.some((b) => b.kind === 'bg')) await loadCutout();
    await prepCuts();
    const lookPass = makeLookPass(size.w, size.h); // фильтр, эффект, өту не маска қойылса, әр кадр шейдерден өтеді

    let vCodec = 'avc';
    if (!(await canEncodeVideo('avc', { width: size.w, height: size.h, quality: QUALITY_HIGH }))) {
      vCodec = await getFirstEncodableVideoCodec(output.format.getSupportedVideoCodecs(), { width: size.w, height: size.h });
      if (!vCodec) throw new UserError(t('ex.err.size'));
    }
    const videoSource = new CanvasSource(cv, { codec: vCodec, quality: { low: QUALITY_MEDIUM, max: QUALITY_VERY_HIGH }[S.br] || QUALITY_HIGH, keyFrameInterval: 2 });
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

    const prof = { wait: 0, draw: 0, enc: 0, n: 0, fps: 0 }; // уақыт қайда кетті, мс: кадрды күту, салу, кодтау; fps: түпнұсқаның кадр жиілігі
    const lead = coverOn() ? 1 / 30 : 0; // обложка қойылса, видео сонымен басталады: бір кадр, дыбыс сонша кешігеді
    const videoJob = (async () => {
      if (lead) { await paintCover(g, cv, size.w, size.h, tracks, lookPass, texts); await videoSource.add(0, lead); }
      let lastUi = 0, mark = performance.now();
      let outEnd = 0; // жылдамдықсыз уақытпен
      let due = 0;    // келесі кадр ең ерте қай сәтте шығады
      for (const grp of groups) {
        const { vt } = await tracks(grp[0].src);
        prof.fps = Math.round((await vt.computePacketStats(60)).averagePacketRate);
        const slim = thin || prof.fps > cap + 3; // шектен жиі түсірілген видео шекке түсіріледі (әдетте 30, CapCut-тағыдай): кодтау аз
        const sink = new VideoSampleSink(vt);
        let si = 0;
        for await (const sample of sink.samples(grp[0].in, grp[grp.length - 1].end)) {
          if (signal.aborted) { sample.close(); throw abortError(); }
          const t1 = performance.now();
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
          // Кадр жиілігі шектен аспасын: ерте келген кадр салынбайды.
          if (slim && outTs / speed < due - 0.5 / ((prof.fps || 30) * speed)) { sample.close(); outEnd = outTs + dur; continue; }
          due = Math.max(due, outTs / speed - 0.5 / cap) + 1 / cap; // тор бойынша: 60-тан 24 жасағанда да орташа жиілік дәл шығады
          g.fillStyle = '#000';
          g.fillRect(0, 0, size.w, size.h);
          const [px, py, pw, ph] = placeOf(run.src, from);
          if (pw > 1.001 || ph > 1.001) sample.draw(g, px * size.w, py * size.h, pw * size.w, ph * size.h);
          else sample.drawWithFit(g, { fit: 'contain' });
          if (lookPass) lookPass(g, cv, run.tl + (from - run.in));
          if (S.pics.length) { await vidFrames(run.tl + (from - run.in)); drawPics(g, size.w, size.h, run.tl + (from - run.in), true); }
          drawShade(g, size.w, size.h, shadeAt(run.tl + (from - run.in)));
          if (texts.length) drawTexts(g, size.w, size.h, texts, run.tl + (from - run.in));
          sample.close();
          const t2 = performance.now();
          await videoSource.add(lead + outTs / speed, slim ? 1 / cap : dur / speed);
          outEnd = outTs + dur;
          const now = performance.now();
          prof.wait += t1 - mark; prof.draw += t2 - t1; prof.enc += now - t2; prof.n++; mark = now;
          if (now - lastUi > 150) { lastUi = now; onProgress(Math.min(0.99, outTs / total)); }
        }
      }
      videoSource.close();
    })();

    const audioJob = audioSource ? writeAudio(runs, tracks, audioSource, sr, ch, signal, speed, lead) : Promise.resolve();

    const results = await Promise.allSettled([videoJob, audioJob]);
    const bad = results.find((r) => r.status === 'rejected');
    if (bad) throw bad.reason;

    await output.finalize();
    onProgress(1);
    return { blob: sink ? sink.blob('video/mp4') : new Blob([output.target.buffer], { type: 'video/mp4' }), audioCodec: aCodec, prof };
  } catch (e) {
    if (started) await output.cancel().catch(() => {});
    throw e;
  } finally {
    for (const x of inputs.values()) x.input.dispose?.();
  }
}
