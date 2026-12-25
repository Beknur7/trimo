// Қабат: видеоның үстіне қойылатын фото. Күйі S.pics, суреттердің өзі жадта тұрады (тарихқа түспейді).
import { t } from '../i18n.js';
import { S, T, toast } from './core.js';
import { cutPerson, loadCutout } from './cutout.js';

// ---------- Фото ----------
// Фото: { id, key, name, start, end (таймлайн уақыты), x, y (ортасы, кадрдың үлесімен), w (ені, кадр енінің үлесімен), shape, cut (фонсыз) }.

const media = new Map(); // кілт → { cv: кішірейтілген сурет, ar: ені/биіктігі, cut: фонсыз көшірмесі (керек болғанда жасалады) }
let count = 0;
export const SHAPES = ['rect', 'round', 'circle'];
export const PIC_MIN = 0.08, PIC_MAX = 1.6;
export const selPic = () => S.pics.find((x) => x.id === S.picSel) || null;

function viaImg(file) {
  return new Promise((ok, bad) => {
    const url = URL.createObjectURL(file);
    const im = new window.Image();
    im.onload = () => { URL.revokeObjectURL(url); ok(im); };
    im.onerror = () => { URL.revokeObjectURL(url); bad(new Error('image')); };
    im.src = url;
  });
}
function readImage(file) {
  if (!window.createImageBitmap) return viaImg(file);
  return window.createImageBitmap(file, { imageOrientation: 'from-image' }).catch(() => viaImg(file));
}

function showPic(pic) {
  S.pics.push(pic);
  S.picSel = pic.id;
  S.tab = 'pic';
  S.sheet = null;
  S.piece = null;
}

// Телефондағы суретті ашып, сызық тұрған жерге 3 секундқа қояды. Ашылмаса false.
export async function addPicFile(file) {
  if (!file) return false;
  let im;
  try {
    im = await readImage(file);
  } catch {
    toast(t('pic.bad'));
    return false;
  }
  // Үлкен фотоны кішірейтіп сақтаймыз: жад аз кетеді, сақтау тез жүреді.
  const k = Math.min(1, 1280 / Math.max(im.width, im.height));
  const cv = document.createElement('canvas');
  cv.width = Math.max(1, Math.round(im.width * k));
  cv.height = Math.max(1, Math.round(im.height * k));
  cv.getContext('2d').drawImage(im, 0, 0, cv.width, cv.height);
  im.close?.();
  const key = 'p' + (++count);
  media.set(key, { cv, ar: cv.width / cv.height });
  const start = Math.min(T.scrub, Math.max(0, S.duration - 0.3));
  showPic({ id: S.nextId++, key, name: file.name.replace(/\.[^.]+$/, '').slice(0, 30), start, end: Math.min(S.duration, start + 3), x: 0.5, y: 0.5, w: 0.5, shape: 'rect' });
  return true;
}

export function removePic() {
  S.pics = S.pics.filter((x) => x.id !== S.picSel);
  S.picSel = null;
  S.tab = null;
  S.sheet = null;
}

export function copyPic() {
  const p = selPic();
  if (!p) return;
  const d = p.end - p.start;
  const start = p.end + d <= S.duration ? p.end : p.start;
  showPic({ ...p, id: S.nextId++, start, end: start + d, x: Math.min(0.9, p.x + (start === p.start ? 0.06 : 0)) });
}

// Пішінді кезекпен ауыстырады: тікбұрыш → дөңгелек бұрыш → шеңбер.
export function nextShape() {
  const p = selPic();
  if (p) p.shape = SHAPES[(SHAPES.indexOf(p.shape) + 1) % SHAPES.length];
}

// Фонсыз көшірмені дайындайды (модель керек болса жүктейді). Адам табылмаса фото бұрынғы күйінде қалады.
async function ensureCut(key) {
  const m = media.get(key);
  if (!m || m.cut || m.busy) return;
  m.busy = true;
  try {
    await loadCutout();
    m.cut = cutPerson(m.cv);
    if (!m.cut) {
      for (const p of S.pics) if (p.key === key) p.cut = false;
      toast(t('pic.noperson'));
    }
  } catch {
    for (const p of S.pics) if (p.key === key) p.cut = false;
    toast(t('bg.err'));
  }
  m.busy = false;
}
// Таңдалған фотоның фонын алып тастайды не қайтарады.
export async function togglePicCut() {
  const p = selPic();
  if (!p) return;
  p.cut = !p.cut;
  if (p.cut) await ensureCut(p.key);
}
// Сақтау алдында: фонсыз тұрған фотолардың бәрі дайын болуы керек.
export const prepCuts = () => Promise.all(S.pics.filter((p) => p.cut).map((p) => ensureCut(p.key)));

// time сәтінде көрінетін фотоларды салады (алдын ала көру мен сақтауға ортақ). Салынғандарының орнын қайтарады.
export function drawPics(g, W, H, time) {
  const boxes = [];
  for (const p of S.pics) {
    const m = media.get(p.key);
    if (!m || time < p.start || time >= p.end) continue;
    const w = p.w * W, h = w / m.ar;
    const cx = p.x * W, cy = p.y * H;
    const x = cx - w / 2, y = cy - h / 2;
    g.save();
    let box = { x, y, w, h };
    if (p.shape === 'circle') {
      // Шеңберге суреттің ортасы түседі.
      const r = Math.min(w, h) / 2;
      g.beginPath();
      g.arc(cx, cy, r, 0, Math.PI * 2);
      g.clip();
      box = { x: cx - r, y: cy - r, w: r * 2, h: r * 2 };
    } else if (p.shape === 'round') {
      g.beginPath();
      if (g.roundRect) g.roundRect(x, y, w, h, Math.min(w, h) * 0.12); else g.rect(x, y, w, h);
      g.clip();
    }
    if (p.cut && !m.cut) ensureCut(p.key); // артқа қайтарғаннан кейін не көшірмеде: дайын болғанша түпнұсқасы тұрады
    g.drawImage(p.cut && m.cut ? m.cut : m.cv, x, y, w, h);
    g.restore();
    boxes.push({ pid: p.id, ...box });
  }
  return boxes;
}
