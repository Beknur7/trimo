// Сақтау: видео кадрының үстіне түсетін қабаттар бір жерде (фото мен қабат видеосы, градиент, мәтін, trimo белгісі).
// export.js 250 жолға тіреліп тұр: жаңа қабат осы жерге қосылады.
import { drawTexts } from '../text.js';
import { S } from './core.js';
import { drawMark } from './mark.js';
import { drawPics, vidFrames } from './pics.js';
import { drawShade, shadeAt } from './shade.js';

// at: таймлайн уақыты; texts: сақталатын мәтіндер мен субтитр жолдары.
export async function paintLayers(g, w, h, at, texts) {
  if (S.pics.length) { await vidFrames(at); drawPics(g, w, h, at, true); }
  drawShade(g, w, h, shadeAt(at));
  if (texts.length) drawTexts(g, w, h, texts, at);
  drawMark(g, w, h);
}
