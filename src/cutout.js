// Адамды фоннан бөлу: MediaPipe Selfie Segmenter (vendor/mediapipe, Apache 2.0). Экранға да, күйге де тәуелсіз.
// Кітапхана мен модель (шамамен 14 МБ) алғаш керек болғанда ғана жүктеледі, видео телефоннан шықпайды.

// ---------- Адам маскасы ----------

let seg = null;
let loading = null;
let stamp = 0; // модельге әр кадр өсіп отыратын уақытпен беріледі
let last = null, lastKey = null;
const small = document.createElement('canvas'); // модельге кішірейтілген кадр жетеді

export const cutReady = () => !!seg;

// Модельді жүктейді. Қайта шақырса сол бір жүктеуді қайтарады; сәтсіз болса келесі жолы қайта көреді.
export function loadCutout() {
  loading ||= (async () => {
    const at = (path) => new URL('../vendor/mediapipe/' + path, import.meta.url).href;
    const mp = await import('../vendor/mediapipe/vision_bundle.mjs');
    const files = await mp.FilesetResolver.forVisionTasks(at('wasm'));
    // CPU: барлық телефонда бірдей істейді (бір кадрға 10–30 мс).
    seg = await mp.ImageSegmenter.createFromOptions(files, {
      baseOptions: { modelAssetPath: at('selfie_segmenter.tflite'), delegate: 'CPU' },
      runningMode: 'VIDEO', outputConfidenceMasks: true, outputCategoryMask: false,
    });
  })().catch((e) => { loading = null; throw e; });
  return loading;
}

// source: видео, canvas не сурет. key берілсе, сол кадрдың маскасы қайта есептелмейді.
// Қайтаратыны { data: Uint8Array (адам 255, фон 0; бірінші жол жоғарыда), w, h }; модель әлі жоқ болса null.
export function personMask(source, key = null) {
  if (!seg) return null;
  if (key !== null && key === lastKey) return last;
  const sw = source.videoWidth || source.width, sh = source.videoHeight || source.height;
  if (!sw || !sh) return null;
  const w = 256, h = Math.max(16, Math.round((256 * sh) / sw / 4) * 4);
  if (small.width !== w || small.height !== h) { small.width = w; small.height = h; }
  small.getContext('2d', { willReadFrequently: true }).drawImage(source, 0, 0, w, h);
  let out = null;
  try {
    seg.segmentForVideo(small, (stamp += 33), (r) => {
      const m = r.confidenceMasks && r.confidenceMasks[0];
      if (!m) return;
      const f = m.getAsFloat32Array();
      const data = new window.Uint8Array(f.length);
      for (let i = 0; i < f.length; i++) data[i] = f[i] * 255;
      out = { data, w: m.width, h: m.height };
    });
  } catch {
    return null;
  }
  if (key !== null) { last = out; lastKey = key; }
  return out;
}

// Суреттен адамды қиып алады: фоны мөлдір жаңа canvas. Адам табылмаса null.
export function cutPerson(cv) {
  const mask = personMask(cv);
  if (!mask) return null;
  const a = Object.assign(document.createElement('canvas'), { width: mask.w, height: mask.h });
  const ag = a.getContext('2d');
  const id = ag.createImageData(mask.w, mask.h);
  let sum = 0;
  for (let i = 0; i < mask.data.length; i++) {
    // Шеті жіңішке болуы үшін сенімділік 0,3–0,7 аралығында ғана жұмсақ өтеді.
    const k = Math.min(1, Math.max(0, (mask.data[i] / 255 - 0.3) / 0.4));
    id.data[i * 4 + 3] = k * k * (3 - 2 * k) * 255;
    sum += k;
  }
  if (sum / mask.data.length < 0.02) return null;
  ag.putImageData(id, 0, 0);
  const out = Object.assign(document.createElement('canvas'), { width: cv.width, height: cv.height });
  const g = out.getContext('2d');
  g.drawImage(cv, 0, 0);
  g.globalCompositeOperation = 'destination-in';
  g.imageSmoothingQuality = 'high';
  g.drawImage(a, 0, 0, cv.width, cv.height);
  return out;
}
