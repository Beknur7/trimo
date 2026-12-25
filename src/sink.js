// Ұзын видеоны сақтауға арналған жинағыш: файл бір тұтас буферге емес, бөлік-бөлігімен жиналады.
// Тұтас буфер өскен сайын екі еселеніп көшіріледі, соңында тағы бір рет көшіріледі; телефонда ұзын видеоға жад жетпей қалады.
import { StreamTarget } from '../vendor/mediabunny.min.js';

export function makeSink() {
  const parts = []; // { pos, data }, орны бойынша ретімен, арасы үзілмейді
  let end = 0;
  const write = (data, pos) => {
    // Файлдың ортасына қайта жазу (тақырыптағы өлшемді түзету): бар бөліктердің үстінен көшіріледі.
    if (pos < end) {
      const stop = Math.min(end, pos + data.length);
      for (const p of parts) {
        const a = Math.max(pos, p.pos), b = Math.min(stop, p.pos + p.data.length);
        if (a < b) p.data.set(data.subarray(a - pos, b - pos), a - p.pos);
      }
      if (pos + data.length <= end) return;
      data = data.subarray(end - pos);
      pos = end;
    }
    if (pos > end) parts.push({ pos: end, data: new window.Uint8Array(pos - end) });
    parts.push({ pos, data: data.slice() });
    end = pos + data.length;
  };
  const target = new StreamTarget(new window.WritableStream({ write: (c) => write(c.data, c.position) }), { chunked: true, chunkSize: 4 * 1024 * 1024 });
  return { target, blob: (type) => new Blob(parts.map((p) => p.data), { type }), size: () => end };
}
