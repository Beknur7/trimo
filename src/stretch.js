// Сақтауға: дыбысты үнін өзгертпей тездетеді не баяулатады (WSOLA). Экранға да, күйге де тәуелсіз.

// ---------- Жылдамдық: дыбысты созу ----------
// Дыбыс қысқа терезелерге бөлініп, жаңа қадаммен қайта қабатталады. Әр терезе алдыңғысының табиғи
// жалғасына ең ұқсас жерден алынады, сондықтан дауыс «дірілдемейді» және үні сол күйі қалады.

// rate: 2 болса екі есе тез. Дерек планар: арна c-ның i-үлгісі data[c * len + i].
export function makeStretcher(rate, sr, ch) {
  const HS = Math.round(sr * 0.012); // шығыс қадамы (~12 мс)
  const N = HS * 2;                  // терезе ұзындығы
  const TOL = Math.round(sr * 0.008); // іздеу аумағы (±8 мс)
  const win = new Float32Array(N);
  for (let i = 0; i < N; i++) win[i] = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / N);
  let buf = Array.from({ length: ch }, () => new Float32Array(0)); // әлі керек кіріс
  let base = 0;      // buf[0] кірістің нешінші үлгісі
  let k = 0;         // келесі шығыс терезесінің нөмірі
  let prev = 0;      // алдыңғы терезе кірістің қай жерінен алынды
  let totalIn = 0, totalOut = 0;
  const tail = Array.from({ length: ch }, () => new Float32Array(HS)); // алдыңғы терезенің екінші жартысы

  const at = (c, i) => { const j = i - base; return j >= 0 && j < buf[c].length ? buf[c][j] : 0; };
  const mono = ch > 1 ? (i) => at(0, i) + at(1, i) : (i) => at(0, i);

  // Алдыңғы терезенің табиғи жалғасына (prev + HS) ең ұқсас орынды ideal маңынан іздейді.
  function best(ideal) {
    const nat = prev + HS;
    if (Math.abs(nat - ideal) <= TOL) return nat;
    let pos = ideal, low = Number.POSITIVE_INFINITY;
    for (let p = Math.max(0, ideal - TOL); p <= ideal + TOL; p += 2) {
      let d = 0;
      for (let i = 0; i < N; i += 4) d += Math.abs(mono(p + i) - mono(nat + i));
      if (d < low) { low = d; pos = p; }
    }
    return pos;
  }

  // Мүмкін болғанша терезе шығарады. end: кіріс бітті, жетпегенін тыныштық деп аламыз.
  function run(end) {
    const blocks = [];
    const want = Math.round(totalIn / rate);
    for (;;) {
      const ideal = Math.round(k * HS * rate);
      if (end ? k * HS >= want : ideal + TOL + N > totalIn) break;
      const pos = k === 0 ? 0 : best(ideal);
      const out = new Float32Array(HS * ch);
      for (let c = 0; c < ch; c++) {
        for (let i = 0; i < HS; i++) {
          out[c * HS + i] = tail[c][i] + at(c, pos + i) * win[i];
          tail[c][i] = at(c, pos + HS + i) * win[HS + i];
        }
      }
      blocks.push(out);
      prev = pos;
      k++;
    }
    // Енді керек емес кірісті тастаймыз.
    const keep = Math.max(base, Math.min(prev + HS, Math.round(k * HS * rate) - TOL) - 4);
    if (keep > base) {
      buf = buf.map((b) => b.slice(Math.min(b.length, keep - base)));
      base = keep;
    }
    if (!blocks.length) return [];
    let n = blocks.length * HS;
    if (end) n = Math.max(0, Math.min(n, want - totalOut)); // соңында ұзақтық дәл шығады
    const data = new Float32Array(n * ch);
    for (let c = 0; c < ch; c++) {
      for (let b = 0; b < blocks.length; b++) {
        const from = b * HS;
        if (from >= n) break;
        data.set(blocks[b].subarray(c * HS, c * HS + Math.min(HS, n - from)), c * n + from);
      }
    }
    totalOut += n;
    return n ? [[data, n]] : [];
  }

  return {
    // Қайтаратыны: [[дерек, үлгі саны], ...] (бос болуы да мүмкін: әлі кіріс жетпей тұр).
    push(data, len) {
      buf = buf.map((b, c) => {
        const x = new Float32Array(b.length + len);
        x.set(b);
        x.set(data.subarray(c * len, (c + 1) * len), b.length);
        return x;
      });
      totalIn += len;
      return run(false);
    },
    flush() {
      const out = run(true);
      const miss = Math.round(totalIn / rate) - totalOut;
      if (miss > 0) { out.push([new Float32Array(miss * ch), miss]); totalOut += miss; }
      return out;
    },
  };
}
