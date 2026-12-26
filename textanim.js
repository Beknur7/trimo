// Мәтін анимациясы: кіру, шығу және айналым (CapCut-тағы «Анимация» қойындысы). Экранға да, күйге де тәуелсіз:
// мәтіннің өзі мен уақыт беріледі, сол сәттегі мөлдірлік, жылжу, өлшем, бұрылу қайтарылады. Алдын ала көру мен сақтау ортақ қолданады.

// ---------- Түрлері ----------
// item.anim: { in, out, loop } (әрқайсысы кілт не null). Ұзақтығы мәтіннің ұзындығына қарай өзі шектеледі.

export const ANIM_IN = ['fade', 'up', 'down', 'left', 'zoom', 'pop', 'type', 'words'];
export const ANIM_OUT = ['fade', 'up', 'down', 'zoom'];
export const ANIM_LOOP = ['pulse', 'float', 'shake', 'swing', 'blink'];
export const ANIM_OFF = { in: null, out: null, loop: null };

const clamp01 = (x) => Math.min(1, Math.max(0, x));
const ease = (k) => 1 - (1 - k) ** 3; // соңында баяулайды
const back = (k) => 1 + 2.4 * (k - 1) ** 3 + 1.4 * (k - 1) ** 2; // сәл асып барып қайтады

// k: 0 (әлі кірмеген) … 1 (орнында). s: күй, оған жазады. dx, dy: қаріп биіктігінің үлесі.
const IN = {
  fade(s, k) { s.alpha *= k; },
  up(s, k) { s.alpha *= k; s.dy += (1 - ease(k)) * 0.9; },
  down(s, k) { s.alpha *= k; s.dy -= (1 - ease(k)) * 0.9; },
  left(s, k) { s.alpha *= k; s.dx += (1 - ease(k)) * 2.2; },
  zoom(s, k) { s.alpha *= k; s.scale *= 1.5 - 0.5 * ease(k); },
  pop(s, k) { s.alpha *= Math.min(1, k * 3); s.scale *= Math.max(0.01, back(k)); },
  type(s, k) { s.cut = k; s.unit = 'char'; },
  words(s, k) { s.cut = k; s.unit = 'word'; },
};
// k: 1 (орнында) … 0 (кетіп болды).
const OUT = {
  fade(s, k) { s.alpha *= k; },
  up(s, k) { s.alpha *= k; s.dy -= (1 - ease(k)) * 0.9; },
  down(s, k) { s.alpha *= k; s.dy += (1 - ease(k)) * 0.9; },
  zoom(s, k) { s.alpha *= k; s.scale *= 0.6 + 0.4 * ease(k); },
};
// u: мәтін шыққалы өткен уақыт, секунд.
const LOOP = {
  pulse(s, u) { s.scale *= 1 + 0.06 * Math.sin(u * 5.2); },
  float(s, u) { s.dy += 0.12 * Math.sin(u * 3.1); },
  shake(s, u) { s.dx += 0.05 * Math.sin(u * 37); s.rot += 0.02 * Math.sin(u * 29); },
  swing(s, u) { s.rot += 0.06 * Math.sin(u * 3.6); },
  blink(s, u) { s.alpha *= 0.55 + 0.45 * Math.cos(u * 6.3) ** 2; },
};

// Әріптеп не сөздеп шығатын кіру ұзағырақ созылады: мәтін ұзын болған сайын.
function inTime(item, len) {
  const text = String(item.text || '');
  if (item.anim.in === 'type') return Math.min(len * 0.7, Math.max(0.4, text.length * 0.045));
  if (item.anim.in === 'words') return Math.min(len * 0.7, Math.max(0.4, text.split(/\s+/).length * 0.16));
  return Math.min(0.4, len / 2);
}

// t сәтіндегі күй: { alpha, dx, dy, scale, rot, cut (мәтіннің қанша бөлігі көрінеді, 0..1), unit ('char' не 'word') }. Анимация жоқ болса null.
// cut-ты text.js-тегі drawText қолданады: жолдар толық мәтінмен есептеледі, сосын әр жолдың басы ғана салынады, сонда мәтін секірмейді.
export function animOf(item, t) {
  const a = item.anim;
  if (!a || !(a.in || a.out || a.loop)) return null;
  const len = Math.max(0.05, item.end - item.start);
  const s = { alpha: 1, dx: 0, dy: 0, scale: 1, rot: 0, cut: 1, unit: 'char' };
  if (a.in && IN[a.in]) IN[a.in](s, clamp01((t - item.start) / inTime(item, len)));
  if (a.out && OUT[a.out]) OUT[a.out](s, clamp01((item.end - t) / Math.min(0.3, len / 2)));
  if (a.loop && LOOP[a.loop]) LOOP[a.loop](s, t - item.start);
  s.alpha = clamp01(s.alpha);
  return s;
}
