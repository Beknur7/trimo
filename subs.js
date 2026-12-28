// Субтитр: дыбысты тануға ыңғайлы бөліктерге бөлу және танылған сөздерге уақыт қою.
// Модель тек мәтін береді, сондықтан уақытты өзіміз есептейміз: сөздер сөйлеу фразаларына
// (паузамен бөлінген бөліктерге) әріп санына қарай таратылады.

// Сөздің сенімділігі (жұмысшы береді, 0..1) осыдан төмен болса, сөз «күмәнді». Екі нағыз видеода өлшенген (2026-12-28):
// 0,7 шегінде қате сөздің жартысына жуығы жасырылады, дұрыс сөздің 8–14%-ы бірге кетеді.
export const SURE = 0.7;
// strict қосулы болса, күмәнді сөздер алынады. Сенімділігі белгісіз сөз қалады; бәрі күмәнді болса, бәрі қалады.
export function sureWords(words, strict) {
  if (!strict) return words;
  const kept = words.filter((w) => !(w.p < SURE));
  return kept.length ? kept : words;
}

export const CHUNK_MAX = 12;   // бір тану бөлігінің ең көп ұзақтығы, сек
const CHUNK_HARD = 25;         // модельдің шегі 30 сек
const PAD = 0.15;
const GAP_SPLIT = 0.45;

// Фразаларды тану бөліктеріне топтайды. Әр бөлік: { start, end, phrases: [...] }.
export function makeChunks(phraseList, duration) {
  const parts = [];
  for (const p of phraseList) {
    let a = p.start;
    while (p.end - a > CHUNK_HARD) { parts.push({ start: a, end: a + CHUNK_HARD }); a += CHUNK_HARD; }
    parts.push({ start: a, end: p.end });
  }
  const chunks = [];
  let cur = null;
  for (const p of parts) {
    if (cur) {
      const gap = p.start - cur.phrases[cur.phrases.length - 1].end;
      const len = p.end - cur.phrases[0].start;
      // Анық паузада әрқашан бөлеміз: сонда сөз паузаның арғы бетіне өтіп кетпейді.
      if (len > CHUNK_MAX || gap >= GAP_SPLIT) { chunks.push(cur); cur = null; }
    }
    if (!cur) cur = { phrases: [] };
    cur.phrases.push(p);
  }
  if (cur) chunks.push(cur);
  for (const c of chunks) {
    c.start = Math.max(0, c.phrases[0].start - PAD);
    c.end = Math.min(duration, c.phrases[c.phrases.length - 1].end + PAD);
  }
  return chunks;
}

const weight = (w) => [...w].filter((ch) => /\p{L}|\p{N}/u.test(ch)).length + 1.5;

export function cleanText(text) {
  return String(text || '').replace(/\[[^\]]*\]|\([^)]*\)|<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();
}

// Бір бөліктің сөздеріне уақыт қояды. Қайтаратыны: [{ text, start, end, phrase }].
export function alignWords(text, chunk) {
  const words = cleanText(text).split(' ').filter(Boolean);
  const ph = chunk.phrases;
  if (!words.length || !ph.length) return [];
  const voiced = ph.reduce((a, p) => a + p.end - p.start, 0);
  const total = words.reduce((a, w) => a + weight(w), 0);
  // 1) Әр сөздің ортасы қай фразаға түсетінін табамыз.
  const buckets = ph.map(() => []);
  let acc = 0;
  for (const w of words) {
    const mid = ((acc + weight(w) / 2) / total) * voiced;
    acc += weight(w);
    let t = 0, k = 0;
    for (; k < ph.length - 1; k++) {
      const d = ph[k].end - ph[k].start;
      if (mid < t + d) break;
      t += d;
    }
    buckets[k].push(w);
  }
  // 2) Әр фразаның ішінде сөздерді әріп санына қарай таратамыз.
  const out = [];
  buckets.forEach((list, k) => {
    if (!list.length) return;
    const sum = list.reduce((a, w) => a + weight(w), 0);
    const d = ph[k].end - ph[k].start;
    let t = ph[k].start;
    for (const w of list) {
      const len = (weight(w) / sum) * d;
      out.push({ text: w, start: t, end: t + len, phrase: ph[k] });
      t += len;
    }
  });
  return out;
}

// Сөздерді субтитр жолдарына жинайды.
export function makeLines(words, { maxChars = 22, maxWords = 4 } = {}) {
  const lines = [];
  let cur = null;
  for (const w of words) {
    const gap = cur ? w.start - cur.end : 0;
    const tooLong = cur && (cur.text.length + 1 + w.text.length > maxChars || cur.n >= maxWords);
    if (!cur || tooLong || (w.phrase !== cur.phrase && gap >= 0.3)) {
      if (cur) lines.push(cur);
      cur = { text: w.text, start: w.start, end: w.end, n: 1, phrase: w.phrase };
    } else {
      cur.text += ' ' + w.text;
      cur.end = w.end;
      cur.n++;
      cur.phrase = w.phrase;
    }
  }
  if (cur) lines.push(cur);
  // Жолдар жыпылықтамас үшін: келесі жол жақын болса, соған дейін созамыз.
  return lines.map((l, i) => {
    const next = lines[i + 1];
    let end = l.end + 0.12;
    if (next) end = next.start - l.end < 0.45 ? next.start : Math.min(end, next.start);
    if (end - l.start < 0.5) end = Math.min(next ? next.start : Infinity, l.start + 0.5);
    return { text: l.text, start: l.start, end: Math.max(end, l.start + 0.2) };
  });
}

// Модельдің өзі берген сөз уақыттарын тазалайды (бөліктің ішіндегі секундтан видеоның секундына).
// Екі түзету: бөліктің алғашқы сөзі әрқашан 0-ден басталып келеді, оны сөйлеу басталған жерге қоямыз;
// сөздің соңы келесі сөзге дейін созылып келеді, оны фразаның соңынан асырмаймыз.
export function stampWords(list, chunk) {
  const ph = chunk.phrases;
  const out = [];
  for (const w of list) {
    const text = cleanText(w.text);
    if (!text) continue;
    let start = chunk.start + Math.max(0, Number(w.start) || 0);
    let end = chunk.start + Math.max(0, Number(w.end) || 0);
    if (!out.length) start = Math.max(start, ph[0].start);
    start = Math.min(start, chunk.end - 0.05);
    const prev = out[out.length - 1];
    if (prev && start < prev.start) start = prev.start;
    const phrase = ph.find((p) => start < p.end - 0.02) || ph[ph.length - 1];
    if (start >= phrase.start - 0.1) end = Math.min(end, phrase.end);
    end = Math.max(end, start + 0.08);
    if (prev && prev.end > start) prev.end = Math.max(prev.start + 0.05, start);
    out.push(w.p === undefined ? { text, start, end, phrase } : { text, start, end, phrase, p: w.p });
  }
  return out;
}
