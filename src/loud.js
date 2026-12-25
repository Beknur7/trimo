// Дауыс қаттылығын теңестіру: сөйлеген жерлердің орташа деңгейі видео ашылғанда жиналған деректен (src.db) өлшенеді
// де, әлеуметтік желіге лайық деңгейге келтіріледі. Тізбектің соңындағы шектегіш дыбысты шектен шығармайды.
import { S } from './core.js';

const TARGET = -18; // дБ (орташа қуат); шамамен −16 LUFS

let memo = { key: '', db: TARGET };

// Жобадағы сөздің орташа деңгейі (дБ). Тыныш жерлер есепке кірмейді.
export function speechDb() {
  const key = S.srcs.map((s) => s.id).join();
  if (memo.key !== key) {
    let sum = 0, n = 0;
    for (const s of S.srcs) {
      const th = s.levels.floor + s.levels.range * 0.5;
      for (let i = 0; i < s.db.length; i++) {
        if (s.db[i] > th) { sum += Math.pow(10, s.db[i] / 10); n++; }
      }
    }
    memo = { key, db: n ? 10 * Math.log10(sum / n) : TARGET };
  }
  return memo.db;
}

// level (0..100): қаншалықты теңестіреміз. Қайтаратыны: күшейту еселігі.
export function levelGain(level) {
  const need = Math.max(-12, Math.min(20, TARGET - speechDb()));
  return Math.pow(10, (need * ((level || 0) / 100)) / 20);
}
