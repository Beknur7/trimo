// Пауза табу. Кіріс: әр 10 мс терезенің дауыс деңгейі (дБ).
// Шығыс: кесілетін аралықтар тізімі, секундпен.

export const HOP = 0.01;
export const DB_MIN = -80;

// Жүгірткі 0..1: 0 жұмсақ (тек ұзын паузалар), 1 қатаң (қысқа паузалар да).
export function settingsFor(strength) {
  const s = Math.min(1, Math.max(0, strength));
  return {
    frac: 0.22 + 0.16 * s,
    minPause: 0.9 - 0.62 * s,
    pad: 0.16 - 0.09 * s,
  };
}

function percentile(sorted, p) {
  if (!sorted.length) return DB_MIN;
  const i = Math.min(sorted.length - 1, Math.max(0, Math.round(p * (sorted.length - 1))));
  return sorted[i];
}

// Тыныштық деңгейі мен сөйлеу деңгейін бүкіл жазбадан бағалайды.
export function analyzeLevels(db) {
  const sorted = Float32Array.from(db).sort();
  const loud = percentile(sorted, 0.95);
  let floor = percentile(sorted, 0.1);
  if (floor < loud - 45) floor = loud - 45;
  return { floor, loud, range: loud - floor };
}

export function findCuts(db, duration, strength, levels) {
  const lv = levels || analyzeLevels(db);
  if (lv.range < 10) return [];
  const { frac, minPause, pad } = settingsFor(strength);
  const threshold = lv.floor + Math.max(4, frac * lv.range);
  const n = db.length;

  const quiet = new Uint8Array(n);
  for (let i = 0; i < n; i++) quiet[i] = db[i] < threshold ? 1 : 0;

  // Тыныштық ішіндегі 20 мс-тен қысқа шертпелерді дауыс деп санамаймыз.
  let i = 0;
  while (i < n) {
    if (quiet[i]) { i++; continue; }
    let j = i;
    while (j < n && !quiet[j]) j++;
    if (j - i <= 2 && i > 0 && j < n) for (let k = i; k < j; k++) quiet[k] = 1;
    i = j;
  }

  const cuts = [];
  i = 0;
  while (i < n) {
    if (!quiet[i]) { i++; continue; }
    let j = i;
    while (j < n && quiet[j]) j++;
    const a = i * HOP;
    const b = Math.min(duration, j * HOP);
    if (b - a >= minPause) {
      const start = i === 0 ? 0 : a + pad;
      const end = j >= n ? duration : b - pad;
      if (end - start >= 0.08) cuts.push({ start, end });
    }
    i = j;
  }
  return cuts;
}

// Кесілмей қалатын бөліктер.
export function keptSegments(cuts, duration) {
  const out = [];
  let t = 0;
  for (const c of cuts) {
    if (c.start - t >= 0.04) out.push({ start: t, end: c.start });
    t = Math.max(t, c.end);
  }
  if (duration - t >= 0.04) out.push({ start: t, end: duration });
  return out;
}
