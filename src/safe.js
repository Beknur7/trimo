// Reels қауіпсіз аймағы: Instagram-ның батырмалары мен жазулары жауып қалатын жерлерді видео үстінен көрсетеді.
// Тек алдын ала көруде салынады, сақталған видеоға түспейді. Екі түрі бар, батырма кезекпен ауыстырады.
import { S } from './core.js';

let mode = 0; // 0 өшірулі, 1 сызықты рамка, 2 сары рамка

export const safeMode = () => mode;
// Аймақ тек тік (9:16) видеоға келеді: көлденең видеоны Instagram ортаға қояды, оны ештеңе жаппайды.
const tall = () => S.width > 0 && S.width / S.height < 0.6;

// Келесі түрі. Тік емес видеода қосылмайды, сонда false қайтарады.
export function nextSafe() {
  if (!tall()) { mode = 0; return false; }
  mode = (mode + 1) % 3;
  return true;
}

// 1-түр: лента. Шеттері сызылған, ортасында екі бағыттаушы сызық, оң жақта Instagram батырмаларының орны.
function lines(g, w, h, px) {
  const L = 0.049 * w, R = 0.953 * w, T = 0.0685 * h, B = 0.806 * h;
  g.save();
  g.beginPath();
  g.rect(0, 0, w, h);
  g.rect(L, T, R - L, B - T);
  g.clip('evenodd');
  g.fillStyle = 'rgba(0,0,0,0.28)';
  g.fillRect(0, 0, w, h);
  g.strokeStyle = 'rgba(236,190,70,0.85)';
  g.lineWidth = 1.2 * px;
  g.beginPath();
  const step = 0.034 * w;
  for (let c = -h; c < w; c += step) { g.moveTo(c, h); g.lineTo(c + h, 0); }
  g.stroke();
  g.restore();

  g.strokeStyle = 'rgba(236,190,70,0.95)';
  g.lineWidth = 1.5 * px;
  g.beginPath();
  for (const x of [L, R]) { g.moveTo(x, 0); g.lineTo(x, h); }
  for (const y of [T, B]) { g.moveTo(0, y); g.lineTo(w, y); }
  g.stroke();
  g.strokeStyle = 'rgba(40,150,255,0.9)';
  g.beginPath();
  g.moveTo(w / 2, 0); g.lineTo(w / 2, h);
  g.moveTo(0, h / 2); g.lineTo(w, h / 2);
  g.stroke();

  // Ұнату, пікір, жіберу батырмаларының орны.
  const x = 0.908 * w, r = 0.03 * w;
  g.lineJoin = 'round';
  for (const pass of [['rgba(0,0,0,0.45)', 4], ['#FFFFFF', 1.8]]) {
    g.strokeStyle = pass[0];
    g.lineWidth = pass[1] * px;
    let y = 0.585 * h;
    g.beginPath();
    g.moveTo(x, y + r);
    g.bezierCurveTo(x - r * 2.1, y - r * 0.3, x - r * 0.8, y - r * 1.5, x, y - r * 0.45);
    g.bezierCurveTo(x + r * 0.8, y - r * 1.5, x + r * 2.1, y - r * 0.3, x, y + r);
    g.stroke();
    y = 0.681 * h;
    g.beginPath();
    g.arc(x, y, r, Math.PI * 0.2, Math.PI * 2.05);
    g.lineTo(x + r * 1.15, y + r * 1.05);
    g.closePath();
    g.stroke();
    y = 0.778 * h;
    g.beginPath();
    g.moveTo(x - r, y - r * 0.8);
    g.lineTo(x + r, y - r * 0.8);
    g.lineTo(x - r * 0.1, y + r);
    g.lineTo(x - r * 0.3, y - r * 0.1);
    g.closePath();
    g.stroke();
  }
}

// 2-түр: қатаң рамка. Сары жерге мәтін қойылмайды; оң жақ төменгі ойық батырмалардың орны.
function strict(g, w, h, px) {
  const L = 0.072 * w, R = 0.926 * w, T = 0.115 * h, B = 0.804 * h, NX = 0.822 * w, NY = 0.622 * h;
  const shape = () => {
    g.moveTo(L, T); g.lineTo(R, T); g.lineTo(R, NY); g.lineTo(NX, NY); g.lineTo(NX, B); g.lineTo(L, B);
    g.closePath();
  };
  g.beginPath();
  g.rect(0, 0, w, h);
  shape();
  g.fillStyle = 'rgba(255,244,120,0.42)';
  g.fill('evenodd');
  g.beginPath();
  shape();
  g.strokeStyle = 'rgba(255,244,120,0.95)';
  g.lineWidth = 1.5 * px;
  g.stroke();
}

// g кадр өлшемімен (w, h) тұр; px экранның бір нүктесі кадрда қанша екенін береді.
export function drawSafe(g, w, h, px) {
  if (!mode || !tall()) return;
  g.save();
  if (mode === 1) lines(g, w, h, px); else strict(g, w, h, px);
  g.restore();
}
