// Сақтауға: бір дыбыс бөлшегінен керек жерін кесіп, жобаның жиілігі мен арна санына келтіреді.

// sample: Mediabunny AudioSample; run: { in, end } видеоның өз уақытымен; sr, ch: шығатын пішін;
// room: бұл бөлікке әлі неше үлгі сыяды. Арналары қатар жазылған Float32Array қайтарады, ештеңе түспесе null.
export function fitAudio(sample, run, sr, ch, room) {
  const sr0 = sample.sampleRate, ch0 = sample.numberOfChannels, n = sample.numberOfFrames;
  const t0 = sample.timestamp;
  const f0 = Math.max(0, Math.round((run.in - t0) * sr0));
  const f1 = Math.min(n, Math.round((run.end - t0) * sr0));
  const len0 = f1 - f0;
  if (len0 <= 0 || room <= 0) return null;
  const src = new Float32Array(len0 * ch0);
  for (let c = 0; c < ch0; c++) {
    sample.copyTo(src.subarray(c * len0, (c + 1) * len0), { planeIndex: c, format: 'f32-planar', frameOffset: f0, frameCount: len0 });
  }
  // Шығатын үлгілердің орны бөлшектің уақытынан есептеледі: бөлшектер арасында саңылау да, қабаттасу да болмайды.
  const start = t0 + f0 / sr0;
  const o0 = Math.round((start - run.in) * sr), o1 = Math.round((start + len0 / sr0 - run.in) * sr);
  const len = Math.min(room, o1 - o0);
  if (len <= 0) return null;
  const out = new Float32Array(len * ch);
  const k = sr0 / sr;
  for (let c = 0; c < ch; c++) {
    const dst = out.subarray(c * len, (c + 1) * len);
    // Арна саны сәйкес келмесе: моно екі жаққа бірдей беріледі, артық арналар моноға орташаланады.
    const from = ch0 === 1 ? [0] : ch === 1 ? [...Array(ch0).keys()] : [Math.min(c, ch0 - 1)];
    for (const c0 of from) {
      const a = src.subarray(c0 * len0, (c0 + 1) * len0);
      for (let i = 0; i < len; i++) {
        const p = Math.min(len0 - 1, Math.max(0, ((o0 + i) / sr + run.in - start) * sr0));
        const j = Math.floor(p), q = p - j;
        dst[i] += (a[j] * (1 - q) + a[Math.min(len0 - 1, j + 1)] * q) / from.length;
      }
    }
  }
  return out;
}
