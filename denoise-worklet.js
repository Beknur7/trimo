// Шуды азайту (дыбыс ағынында жұмыс істейтін бөлек модуль: AudioWorklet). voice.js қосады.
// Дыбыс жиіліктерге жіктеледі; әр жиіліктің шу деңгейі сөз арасындағы тыныш сәттерден бағаланады,
// шудан сәл ғана асатын жиіліктер бәсеңдетіледі. Алдын ала тыңдау мен сақтау осы бір кодты қолданады.
/* global AudioWorkletProcessor, registerProcessor */

const N = 1024, HOP = 256, Q = 128, BINS = N / 2 + 1;
const BIAS = 2.5; // ең төменгі мәнмен бағаланған шу шынайысынан аз шығады: осыған көбейтіледі

// ---------- Фурье түрлендіруі ----------
const COS = new Float32Array(N / 2), SIN = new Float32Array(N / 2), REV = new Uint16Array(N);
for (let i = 0; i < N / 2; i++) { COS[i] = Math.cos((2 * Math.PI * i) / N); SIN[i] = Math.sin((2 * Math.PI * i) / N); }
for (let i = 0, j = 0; i < N; i++) {
  REV[i] = j;
  let bit = N >> 1;
  while (j & bit) { j ^= bit; bit >>= 1; }
  j |= bit;
}
// inv: кері түрлендіру (нәтиже N-ге бөлінбейді, оны шақырушы ескереді).
function fft(re, im, inv) {
  for (let i = 0; i < N; i++) {
    const j = REV[i];
    if (j > i) { let t = re[i]; re[i] = re[j]; re[j] = t; t = im[i]; im[i] = im[j]; im[j] = t; }
  }
  for (let size = 2; size <= N; size <<= 1) {
    const half = size >> 1, step = N / size;
    for (let s = 0; s < N; s += size) {
      for (let k = 0; k < half; k++) {
        const c = COS[k * step], sn = inv ? SIN[k * step] : -SIN[k * step];
        const a = s + k, b = a + half;
        const tr = re[b] * c - im[b] * sn, ti = re[b] * sn + im[b] * c;
        re[b] = re[a] - tr; im[b] = im[a] - ti;
        re[a] += tr; im[a] += ti;
      }
    }
  }
}

const WIN = new Float32Array(N);
for (let i = 0; i < N; i++) WIN[i] = Math.sqrt(0.5 - 0.5 * Math.cos((2 * Math.PI * i) / N));

class Denoise extends AudioWorkletProcessor {
  static get parameterDescriptors() {
    return [{ name: 'amount', defaultValue: 0, minValue: 0, maxValue: 1, automationRate: 'k-rate' }];
  }

  constructor() {
    super();
    this.ch = [];
    this.count = 0;
    this.re = new Float32Array(N);
    this.im = new Float32Array(N);
    this.gain = new Float32Array(BINS);
  }

  state(c) {
    this.ch[c] ||= { inq: new Float32Array(N), acc: new Float32Array(N), ps: new Float32Array(BINS), noise: new Float32Array(BINS), g: new Float32Array(BINS).fill(1), frames: 0 };
    return this.ch[c];
  }

  frame(st, amount) {
    const { re, im, gain } = this;
    for (let i = 0; i < N; i++) { re[i] = st.inq[i] * WIN[i]; im[i] = 0; }
    fft(re, im, false);
    if (amount > 0.001) {
      const over = 1 + 2 * amount;                         // шуды қаншалықты асыра азайтамыз
      const floor = Math.pow(10, (-26 * amount) / 20);    // ең көп бәсеңдету: 26 дБ-ге дейін
      for (let k = 0; k < BINS; k++) {
        const p = re[k] * re[k] + im[k] * im[k];
        const ps = st.frames ? 0.6 * st.ps[k] + 0.4 * p : p;
        st.ps[k] = ps;
        // Шу деңгейі: төмен түскенде тез ілеседі, жоғары өте баяу көтеріледі (сөз оны көтеріп жібермейді).
        if (!st.frames || ps < st.noise[k]) st.noise[k] = st.frames ? 0.3 * st.noise[k] + 0.7 * ps : ps;
        else st.noise[k] *= 1.0012;
        const want = Math.max(floor, 1 - (over * BIAS * st.noise[k]) / (ps + 1e-12));
        // Ашылуы тез (сөздің басы кесілмейді), жабылуы баяу (сөздің соңы үзілмейді).
        st.g[k] = want > st.g[k] ? 0.5 * st.g[k] + 0.5 * want : 0.88 * st.g[k] + 0.12 * want;
      }
      st.frames++;
      // Көрші жиіліктермен тегістейміз: жалғыз қалған жиілік «сылдырлап» естілмейді.
      for (let k = 0; k < BINS; k++) gain[k] = (st.g[Math.max(0, k - 1)] + 2 * st.g[k] + st.g[Math.min(BINS - 1, k + 1)]) / 4;
      for (let k = 0; k < BINS; k++) {
        re[k] *= gain[k]; im[k] *= gain[k];
        if (k > 0 && k < N / 2) { re[N - k] *= gain[k]; im[N - k] *= gain[k]; }
      }
    }
    fft(re, im, true);
    // Төрт қабаттасқан терезенің қосындысы 2, кері түрлендіру N есе үлкейтеді.
    for (let i = 0; i < N; i++) st.acc[i] += (re[i] * WIN[i]) / (2 * N);
  }

  process(inputs, outputs, params) {
    const input = inputs[0], output = outputs[0];
    const amount = params.amount[0];
    this.count += Q;
    const due = this.count >= HOP;
    if (due) this.count = 0;
    for (let c = 0; c < output.length; c++) {
      const st = this.state(c), x = input[c], y = output[c];
      st.inq.copyWithin(0, Q);
      if (x) st.inq.set(x, N - Q); else st.inq.fill(0, N - Q);
      if (due) this.frame(st, amount);
      y.set(st.acc.subarray(0, Q));
      st.acc.copyWithin(0, Q);
      st.acc.fill(0, N - Q);
    }
    return true;
  }
}

registerProcessor('trimo-denoise', Denoise);
