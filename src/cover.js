// Обложка: таңдалған кадр мен тақырыптан сурет жасайды (Instagram-да обложка етіп қоюға). Таймлайнның басындағы батырма ашады.
// Видеоның өзіне түспейді: бөлек JPEG файл. Күйі өз файлында (монтаж емес, тарихқа кірмейді).
import { t } from '../i18n.js';
import { drawText, drawTexts, loadFont } from '../text.js';
import { $, S, T, toast } from './core.js';
import { outSize, placeOf } from './frame.js';
import { makeLookPass } from './look.js';
import { drawPics, prepCuts } from './pics.js';
import { seek, v } from './play.js';
import { drawShade } from './shade.js';
import { subItems } from './subtitles.js';

// Тақырыптың түрлері: обложкада алыстан оқылатындай ірі.
const STYLES = {
  white: { font: 'oswald', color: '#FFFFFF', style: 'outline', size: 0.125, upper: true, track: 0.01 },
  yellow: { font: 'oswald', color: '#FFD400', style: 'outline', size: 0.125, upper: true, track: 0.01 },
  box: { font: 'montserrat', color: '#111111', style: 'box', size: 0.082, upper: true, bg: '#FFFFFF' },
  kino: { font: 'playfair', color: '#FFFFFF', style: 'shadow', size: 0.1, edge: true },
};
// Тақырып профиль торында қиылмайтын жерде тұрады (тік видеоның үсті мен асты 12,5 пайыздан қиылады).
const POS = { top: 0.24, mid: 0.5, low: 0.74 };
const CROP = 0.125;

const c = { title: '', style: 'white', pos: 'low' };
let file = null;
let url = '';

export function resetCover() { c.title = ''; stale(); }

const item = () => ({ text: c.title, x: 0.5, y: POS[c.pos], track: 0, edge: false, bg: null, ...STYLES[c.style] });

// Алдын ала көру: тақырып пен профильде қиылатын жолақтар видео үстіне салынады. px: экранның бір нүктесі кадрда қанша.
export function drawCover(g, W, H, px) {
  if (S.sheet !== 'cover') return;
  if (W / H < 0.7) {
    g.fillStyle = 'rgba(0,0,0,0.45)';
    g.fillRect(0, 0, W, H * CROP);
    g.fillRect(0, H * (1 - CROP), W, H * CROP);
    g.strokeStyle = 'rgba(255,255,255,0.8)';
    g.lineWidth = px;
    g.setLineDash([6 * px, 5 * px]);
    g.beginPath();
    for (const y of [H * CROP, H * (1 - CROP)]) { g.moveTo(0, y); g.lineTo(W, y); }
    g.stroke();
    g.setLineDash([]);
  }
  if (c.title.trim()) drawText(g, W, H, item());
}

function stale() {
  file = null;
  if (url) URL.revokeObjectURL(url);
  url = '';
}

export function fillCover() {
  if ($('cv-title').value !== c.title) $('cv-title').value = c.title;
  $('cv-time').max = Math.max(0.1, S.duration - 0.05).toFixed(2);
  $('cv-time').value = T.scrub;
  for (const b of $('cv-styles').children) b.setAttribute('aria-pressed', String(b.dataset.key === c.style || b.dataset.key === c.pos));
  $('cv-done').hidden = !file;
  $('cv-save').hidden = !!file;
}

// Суретті жасау: кадр, фильтр, фото, градиент, сол сәттегі мәтін, үстіне тақырып. Сақталатын видеоның өлшемімен.
async function render() {
  const { w: W, h: H } = outSize();
  const src = S.srcs.find((s) => s.id === v._sid);
  if (!src || v.readyState < 2) throw new Error('no frame');
  const texts = [...subItems(), ...S.texts.filter((x) => x.text.trim())];
  await Promise.allSettled([loadFont(STYLES[c.style].font), ...texts.map((x) => loadFont(x.font)), prepCuts()]);
  const cv = Object.assign(document.createElement('canvas'), { width: W, height: H });
  const g = cv.getContext('2d', { alpha: false });
  g.fillStyle = '#000';
  g.fillRect(0, 0, W, H);
  const [x, y, w, h] = placeOf(src, v.currentTime);
  g.drawImage(v, x * W, y * H, w * W, h * H);
  const pass = makeLookPass(W, H);
  if (pass) pass(g, cv, T.scrub);
  drawPics(g, W, H, T.scrub);
  drawShade(g, W, H);
  drawTexts(g, W, H, texts, T.scrub);
  if (c.title.trim()) drawText(g, W, H, item());
  const blob = await new Promise((ok) => cv.toBlob(ok, 'image/jpeg', 0.92));
  if (!blob) throw new Error('no image');
  return blob;
}

async function save() {
  $('cv-save').disabled = true;
  try {
    const blob = await render();
    stale();
    const name = `trimo-${(S.name || 'video').replace(/\.[^.]+$/, '')}-cover.jpg`;
    file = new File([blob], name, { type: 'image/jpeg' });
    url = URL.createObjectURL(blob);
    $('cv-img').src = url;
    $('cv-dl').href = url;
    $('cv-dl').download = name;
    $('cv-share').hidden = !(navigator.canShare && navigator.canShare({ files: [file] }));
  } catch (e) {
    console.error(e);
    toast(t('cover.err'));
  }
  $('cv-save').disabled = false;
  if (S.sheet === 'cover') fillCover();
}

export function buildCoverUi() {
  for (const key of [...Object.keys(STYLES), ...Object.keys(POS)]) {
    const b = document.createElement('button');
    b.type = 'button';
    b.dataset.key = key;
    b.dataset.i18n = 'cover.' + key;
    b.addEventListener('click', () => {
      if (STYLES[key]) { c.style = key; loadFont(STYLES[key].font).catch(() => {}); } else c.pos = key;
      stale();
      fillCover();
    });
    $('cv-styles').appendChild(b);
  }
  $('cv-title').addEventListener('input', (e) => { c.title = e.target.value; stale(); fillCover(); });
  $('cv-time').addEventListener('input', (e) => { seek(Number(e.target.value)); stale(); fillCover(); });
  $('cv-save').addEventListener('click', save);
  $('cv-share').addEventListener('click', () => { if (file) navigator.share({ files: [file] }).catch(() => {}); });
  loadFont(STYLES[c.style].font).catch(() => {});
}
