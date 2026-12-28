// .cube файлын (түс кестесі, 3D LUT: монтаждағы «пресет» файлдарының ортақ пішімі) оқиды. Экранға да, күйге де тәуелсіз.
// Қайтарады: { n, data }. data: Uint8Array, текстура ретімен: ені n*n, биіктігі n; нүкте (x = қызыл + көк*n, y = жасыл), әрқайсысы 3 байт.
// 33-тен үлкен кесте 33-ке кішірейтіледі: текстура кез келген телефонға сыяды, айырмасы көзге көрінбейді. Жарамсыз файлда null.

const MAX_N = 33;

export function parseCube(text) {
  let n = 0;
  const vals = [];
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || line[0] === '#') continue;
    const parts = line.split(/\s+/);
    const head = parts[0].toUpperCase();
    if (head === 'LUT_3D_SIZE') n = parseInt(parts[1], 10);
    else if (head === 'LUT_1D_SIZE') return null; // бір өлшемді кесте түсті толық сипаттамайды
    else if (/^[-+.\d]/.test(head) && parts.length >= 3) vals.push(Number(parts[0]), Number(parts[1]), Number(parts[2]));
  }
  if (!(n >= 2 && n <= 129) || vals.length !== n * n * n * 3 || vals.some(Number.isNaN)) return null;
  // Файлдағы реті: қызыл ең жылдам ауысады, сосын жасыл, сосын көк.
  const at = (r, g, b, c) => vals[(r + g * n + b * n * n) * 3 + c];
  const m = Math.min(n, MAX_N), k = (n - 1) / (m - 1);
  const data = new Uint8Array(m * m * m * 3);
  for (let b = 0; b < m; b++) for (let g = 0; g < m; g++) for (let r = 0; r < m; r++) {
    const fr = r * k, fg = g * k, fb = b * k;
    const r0 = Math.min(n - 2, Math.floor(fr)), g0 = Math.min(n - 2, Math.floor(fg)), b0 = Math.min(n - 2, Math.floor(fb));
    const tr = fr - r0, tg = fg - g0, tb = fb - b0;
    const o = (g * m * m + b * m + r) * 3;
    for (let c = 0; c < 3; c++) {
      // Сегіз көрші нүктенің арасынан алынады.
      const x00 = at(r0, g0, b0, c) * (1 - tr) + at(r0 + 1, g0, b0, c) * tr, x10 = at(r0, g0 + 1, b0, c) * (1 - tr) + at(r0 + 1, g0 + 1, b0, c) * tr;
      const x01 = at(r0, g0, b0 + 1, c) * (1 - tr) + at(r0 + 1, g0, b0 + 1, c) * tr, x11 = at(r0, g0 + 1, b0 + 1, c) * (1 - tr) + at(r0 + 1, g0 + 1, b0 + 1, c) * tr;
      const v = (x00 * (1 - tg) + x10 * tg) * (1 - tb) + (x01 * (1 - tg) + x11 * tg) * tb;
      data[o + c] = Math.round(Math.min(1, Math.max(0, v)) * 255);
    }
  }
  return { n: m, data };
}
