// Кадр пішіні мен сақтау сапасы. Күйі: S.fmt (null түпнұсқа, 'tall' тік 9:16), S.q (сапа: қысқа жағы пикселмен; null болса өзі таңдайды).
// Тік пішінде жобаның кадры (S.width, S.height) бірінші видеоның биіктігінен алынады, видео оны толтырып тұрады.
import { $, even, S } from './core.js';
import { centreAt } from './follow.js';

const base = () => S.srcs[0];
// Онсыз да тік видеоны тік етудің мәні жоқ.
export const canTall = () => { const s = base(); return !!s && s.width / s.height > 0.6; };

// Жобаның кадр өлшемін пішінге келтіреді: видео ашылғанда, пішін ауысқанда, артқа қайтарғанда.
export function applyFmt() {
  const s = base();
  if (!s) return;
  if (S.fmt === 'tall' && !canTall()) S.fmt = null;
  if (S.fmt === 'tall') {
    S.height = even(s.height);
    S.width = even((s.height * 9) / 16);
  } else {
    S.width = s.width;
    S.height = s.height;
  }
  fillRes();
}

// Видеоның кадр ішіндегі орны: [x, y, ені, биіктігі], бәрі кадрдың үлесімен. local: видеоның өз секунды.
// Түпнұсқа пішінде видео кадрға сыйып тұрады (шеті қара болуы мүмкін); тік пішінде кадрды толтырады да,
// көлденеңінен адамның тұсына жылжиды (follow.js).
export function placeOf(src, local) {
  const cover = S.fmt === 'tall';
  const kx = S.width / src.width, ky = S.height / src.height;
  const k = cover ? Math.max(kx, ky) : Math.min(kx, ky);
  const w = (src.width * k) / S.width, h = (src.height * k) / S.height;
  let x = (1 - w) / 2;
  if (cover && w > 1.001) x = Math.min(0, Math.max(1 - w, 0.5 - centreAt(src, local) * w));
  return [x, (1 - h) / 2, w, h];
}

// ---------- Сапа ----------

const STD = [480, 720, 1080];

// Таңдауға болатын өлшемдер. own: видеоның өз өлшемі (1080-нен үлкен болса 1080).
export function sizes() {
  const short = Math.min(S.width, S.height) || 1080;
  const own = Math.min(short, 1080);
  return [...new Set([...STD, own])].sort((a, b) => a - b).map((q) => {
    const k = q / short;
    // Тік пішін дәл 9:16 шығады (720×1280, 1080×1920): жобаның кадры жұп санға дөңгелектелгендіктен сәл өзгеше.
    const h = S.fmt === 'tall' && q !== own ? even((q * 16) / 9) : even(S.height * k);
    return { q, label: q + 'p', w: even(S.width * k), h, own: q === own };
  });
}

export function outSize() {
  const list = sizes();
  return list.find((x) => x.q === S.q) || list.find((x) => x.own);
}

// Сақталатын видеоның битрейті, бит/сек. Кітапхананың «сапа» деңгейі әр браузерде әртүрлі шығып, 1080p-де түпнұсқадан
// 2–3 есе аз жазатын (сурет жұмсарып кететін), сондықтан сан нақты беріледі. 1080p, 30 к/с, H.264: жеңіл 5, қалыпты 10, жоғары 16 Мбит/с.
// Кіші өлшемде пиксель санына қарай азаяды, 50–60 к/с-та 1,4 есе артады, үнемді кодекте (HEVC, VP9, AV1) кемиді.
const MBPS = { low: 5, max: 16 }, EFF = { hevc: 0.65, vp9: 0.65, av1: 0.5, vp8: 1.2 };
export function bitrateOf(size, fps, codec) {
  const k = Math.pow((size.w * size.h) / (1920 * 1080), 0.9) * (fps > 40 ? 1.4 : 1) * (EFF[codec] || 1);
  return Math.round(((MBPS[S.br] || 10) * 1e3 * k)) * 1e3;
}

// Жоғарғы батырмадағы жазу.
export function fillRes() {
  $('res').textContent = S.width ? (S.fmt === 'tall' ? '9:16 · ' : '') + outSize().label : '';
}
