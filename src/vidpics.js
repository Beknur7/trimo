// Видео үстіндегі видео (CapCut-тағы «Наложение»): қабатқа қойылған екінші видео. Таймлайнда фотомен бір жолақта тұрады,
// сол сияқты жылжытылады, үлкейтіледі, пішіні ауысады. Дыбысы қосылмайды. Күйі S.pics ішінде (vid: true), файлы pics.js-тегі media-да.
// Алдын ала көруде өз <video> элементі негізгі видеомен қатар жүреді; сақтауда кадрлары Mediabunny арқылы оқылады.
import { ALL_FORMATS, BlobSource, Input, VideoSampleSink } from '../vendor/mediabunny.min.js';
import { t } from '../i18n.js';
import { S, T, toast } from './core.js';
import { newPicKey, picMedia, putPic } from './pics.js';

// ---------- Қосу ----------

function openVideo(file) {
  return new Promise((ok, bad) => {
    const el = document.createElement('video');
    el.muted = true;
    el.playsInline = true;
    el.preload = 'auto';
    el.onloadeddata = () => ok(el);
    el.onerror = () => bad(new Error('video'));
    el.src = URL.createObjectURL(file);
    el.load();
  });
}

// key кілтімен видеоны жадқа қояды (жаңасы да, сақталған жобадан қайта ашылғаны да).
export async function keepVid(key, file) {
  const el = await openVideo(file);
  putPic(key, { el, file, ar: (el.videoWidth || 16) / (el.videoHeight || 9), dur: el.duration || 0 });
}

// Телефондағы видеоны ашып, сызық тұрған жерге қояды: ұзындығы видеоның өзіндей (таймлайннан аспайды). Ашылмаса false.
export async function addVidFile(file) {
  if (!file) return false;
  const key = newPicKey();
  try {
    await keepVid(key, file);
  } catch {
    toast(t('vid.bad'));
    return false;
  }
  const start = Math.min(T.scrub, Math.max(0, S.duration - 0.3));
  const pic = { id: S.nextId++, key, vid: true, name: file.name.replace(/\.[^.]+$/, '').slice(0, 30), start, end: Math.min(S.duration, start + (picMedia(key).dur || 3)), x: 0.5, y: 0.5, w: 0.5, shape: 'rect', off: 0 };
  S.pics.push(pic);
  S.picSel = pic.id;
  S.tab = 'pic';
  S.sheet = null;
  S.piece = null;
  return true;
}

// ---------- Алдын ала көру ----------

// Жолақтың ішіндегі уақыт → видеоның өз секунды. Жолақ видеодан ұзын болса, соңғы кадр тұрып қалады.
const localOf = (p, m, time) => Math.max(0, Math.min((m.dur || 1e9) - 0.05, time - p.start + (p.off || 0)));

// Қабаттағы видеоларды негізгі видеомен қатар жүргізеді: кадр циклі әр салған сайын шақырады.
export function syncVids(time, playing) {
  for (const p of S.pics) {
    const m = p.vid && picMedia(p.key);
    if (!m) continue;
    const el = m.el;
    if (time < p.start || time >= p.end) { if (!el.paused) el.pause(); continue; }
    const local = localOf(p, m, time);
    if (playing) {
      if (Math.abs(el.currentTime - local) > 0.35) el.currentTime = local;
      if (el.paused && local < (m.dur || 1e9) - 0.1) el.play().catch(() => {});
      el.playbackRate = S.speed || 1;
    } else {
      if (!el.paused) el.pause();
      if (Math.abs(el.currentTime - local) > 0.03) el.currentTime = local;
    }
  }
}

// ---------- Сақтау ----------
// Әр жолақтың өз оқығышы бар: кадрлар ретімен келеді, керек сәтке дейін алға жылжиды. Уақыт кері кетсе (бөлік орны ауысқан), басынан ашылады.

const open = {};   // жолақ id → { input, it, cur, next, ts, done, cv }
let idle = 0;

async function shut(id) {
  const o = open[id];
  if (!o) return;
  delete open[id];
  o.cur?.close();
  o.next?.close();
  try { await o.it.return?.(); } catch { /* жабылып қойған */ }
  o.input.dispose?.();
}

async function frameFor(p, m, local) {
  let o = open[p.id];
  if (!o || local < o.ts - 1e-3) {
    await shut(p.id);
    const input = new Input({ source: new BlobSource(m.file), formats: ALL_FORMATS });
    const vt = await input.getPrimaryVideoTrack();
    const k = Math.min(1, 1280 / Math.max(vt.displayWidth, vt.displayHeight));
    const cv = document.createElement('canvas');
    cv.width = Math.max(2, Math.round(vt.displayWidth * k));
    cv.height = Math.max(2, Math.round(vt.displayHeight * k));
    o = open[p.id] = { input, it: new VideoSampleSink(vt).samples(local)[Symbol.asyncIterator](), cur: null, next: null, ts: -1, done: false, cv };
  }
  let fresh = false;
  while (!o.done) {
    if (!o.next) {
      const r = await o.it.next();
      if (r.done) { o.done = true; break; }
      o.next = r.value;
    }
    if (o.cur && o.next.timestamp > local + 1e-3) break; // келесі кадрдың уақыты әлі келген жоқ
    o.cur?.close();
    o.cur = o.next;
    o.next = null;
    o.ts = o.cur.timestamp;
    fresh = true;
  }
  if (fresh && o.cur) o.cur.draw(o.cv.getContext('2d'), 0, 0, o.cv.width, o.cv.height);
}

// time сәтінде көрінетін қабат видеоларының кадрын дайындайды. Сақтауда әр кадрдың алдында шақырылады.
export async function readVids(time) {
  for (const p of S.pics) {
    const m = p.vid && time >= p.start && time < p.end && picMedia(p.key);
    if (m) await frameFor(p, m, localOf(p, m, time));
  }
  // Сақтау бітсе (не тоқтаса) оқығыштар өзі жабылады.
  clearTimeout(idle);
  idle = setTimeout(() => { for (const id of Object.keys(open)) shut(id); }, 4000);
}

// Салуға: сақтауда дайындалған кадр, алдын ала көруде <video> элементінің өзі.
export const vidSource = (p, m, exporting) => (exporting ? (open[p.id] && open[p.id].ts >= 0 ? open[p.id].cv : null) : (m.el.readyState >= 2 ? m.el : null));
