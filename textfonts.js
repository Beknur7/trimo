// Мәтін қаріптері: тізімі, жүктеу, canvas-қа арналған жазылуы. text.js осыны қайта экспорттайды.
// group: қаріп таңдағыштағы блогы. top: жиі қолданылатындар (24); kz: қазақша жазатын әртүрлі қаріп; bold: жуан, тақырыпқа;
// thin: жіңішке, нәзік; it: курсив. Осы бесеуінде қазақ әріптері толық. ru: орысша блогы; en: тек латын.
// ru: true — қаріп өз блогынан бөлек «Орысша» блогында да көрінеді. Блогы ru, белгісі жоқ қаріптер қазақша жазбайды.
// file: басқа кілттің файлын қолданады (айнымалы қаріптің басқа салмағы). Файлдары fonts/t/<key>.woff2,
// C:\\hf\\trimo-build ішіндегі fonts.py … fonts5.py жасайды; make_kz.py орысша қаріпке қазақ әріптерін құрастырып қосады.
export const FONT_GROUPS = ['top', 'kz', 'bold', 'thin', 'it', 'ru', 'en', 'my']; // 'my': қолданушы өзі қосқан қаріптер (src/myfonts.js)
export const FONTS = [
  { key: 'montserrat', name: 'Montserrat', weight: 800, group: 'top' },
  { key: 'montblack', name: 'Montserrat Black', weight: 900, group: 'top' },
  { key: 'jostkz', name: 'Jost', weight: 700, group: 'top' },
  { key: 'jostx', name: 'Jost ExtraBold', weight: 800, group: 'top' },
  { key: 'oswald', name: 'Oswald', weight: 600, group: 'top' },
  { key: 'inter', name: 'Inter', weight: 700, group: 'top' },
  { key: 'interblack', name: 'Inter Black', weight: 900, group: 'top' },
  { key: 'golos', name: 'Golos', weight: 700, group: 'top' },
  { key: 'rubik', name: 'Rubik', weight: 700, group: 'top' },
  { key: 'rubikblack', name: 'Rubik Black', weight: 900, group: 'top' },
  { key: 'onest', name: 'Onest', weight: 700, group: 'top' },
  { key: 'nunitoblack', name: 'Nunito Black', weight: 900, group: 'top' },
  { key: 'ptsans', name: 'PT Sans', weight: 700, group: 'top' },
  { key: 'sourcesans', name: 'Source Sans', weight: 700, group: 'top' },
  { key: 'rubikmono', name: 'Rubik Mono', weight: 400, group: 'top' },
  { key: 'playfair', name: 'Playfair', weight: 700, range: '400 900', group: 'top' },
  { key: 'lora', name: 'Lora', weight: 600, range: '400 700', group: 'top' },
  { key: 'alegreya', name: 'Alegreya', weight: 700, group: 'top' },
  { key: 'caveat', name: 'Caveat', weight: 700, group: 'top' },
  { key: 'lobster', name: 'Lobster', weight: 400, group: 'top' },
  { key: 'pacifico', name: 'Pacifico', weight: 400, group: 'top' },
  { key: 'comfortaa', name: 'Comfortaa', weight: 700, range: '300 700', group: 'top' },
  { key: 'yeseva', name: 'Yeseva', weight: 400, group: 'top' },
  { key: 'robotoslab', name: 'Roboto Slab', weight: 700, group: 'top' },
  { key: 'raleway', name: 'Raleway', weight: 700, group: 'kz' },
  { key: 'nunito', name: 'Nunito', weight: 700, group: 'kz' },
  { key: 'opensans', name: 'Open Sans', weight: 700, group: 'kz' },
  { key: 'robotocond', name: 'Roboto Condensed', weight: 700, group: 'kz' },
  { key: 'exo2', name: 'Exo 2', weight: 700, group: 'kz' },
  { key: 'plex', name: 'IBM Plex', weight: 600, group: 'kz' },
  { key: 'philosopher', name: 'Philosopher', weight: 700, group: 'kz' },
  { key: 'forum', name: 'Forum', weight: 400, group: 'kz' },
  { key: 'poiret', name: 'Poiret One', weight: 400, group: 'kz' },
  { key: 'cormorant', name: 'Cormorant', weight: 700, group: 'kz' },
  { key: 'ebgaramond', name: 'EB Garamond', weight: 600, group: 'kz' },
  { key: 'literata', name: 'Literata', weight: 600, group: 'kz' },
  { key: 'prata', name: 'Prata', weight: 400, group: 'kz' },
  { key: 'badscript', name: 'Bad Script', weight: 400, group: 'kz' },
  { key: 'kurale', name: 'Kurale', weight: 400, group: 'kz' },
  { key: 'manrope', name: 'Manrope', weight: 700, group: 'kz', ru: true },
  { key: 'neucha', name: 'Neucha', weight: 400, group: 'kz', ru: true },
  { key: 'bonanova', name: 'Bona Nova', weight: 400, group: 'kz', ru: true },
  { key: 'vollkorn', name: 'Vollkorn', weight: 700, group: 'kz' },
  { key: 'ptserif', name: 'PT Serif', weight: 400, group: 'kz' },
  { key: 'unbounded', name: 'Unbounded', weight: 600, group: 'bold', ru: true },
  { key: 'unboundedblack', name: 'Unbounded Black', weight: 900, group: 'bold' },
  { key: 'dela', name: 'Dela Gothic', weight: 400, group: 'bold', ru: true },
  { key: 'alumni', name: 'Alumni Sans', weight: 600, group: 'bold', ru: true },
  { key: 'alumniblack', name: 'Alumni Black', weight: 900, group: 'bold' },
  { key: 'robotocondblack', name: 'Roboto Cond Black', weight: 900, group: 'bold' },
  { key: 'opensanscond', name: 'Open Sans Cond', weight: 800, group: 'bold' },
  { key: 'plexcond', name: 'Plex Condensed', weight: 700, group: 'bold' },
  { key: 'oswaldbold', name: 'Oswald Bold', weight: 700, group: 'bold' },
  { key: 'golosblack', name: 'Golos Black', weight: 900, group: 'bold' },
  { key: 'onestblack', name: 'Onest Black', weight: 900, group: 'bold' },
  { key: 'ralewayblack', name: 'Raleway Black', weight: 900, group: 'bold' },
  { key: 'exo2black', name: 'Exo 2 Black', weight: 900, group: 'bold' },
  { key: 'sourcesansblack', name: 'Source Sans Black', weight: 900, group: 'bold' },
  { key: 'playfairblack', file: 'playfair', name: 'Playfair Black', weight: 900, range: '400 900', group: 'bold' },
  { key: 'robotoslabblack', name: 'Roboto Slab Black', weight: 900, group: 'bold' },
  { key: 'alegreyablack', name: 'Alegreya Black', weight: 900, group: 'bold' },
  { key: 'bonanovabold', name: 'Bona Nova Bold', weight: 700, group: 'bold' },
  { key: 'montlight', name: 'Montserrat Light', weight: 300, group: 'thin' },
  { key: 'interlight', name: 'Inter Light', weight: 300, group: 'thin' },
  { key: 'ralewaylight', name: 'Raleway Light', weight: 300, group: 'thin' },
  { key: 'oswaldlight', name: 'Oswald Light', weight: 300, group: 'thin' },
  { key: 'comfortaalight', file: 'comfortaa', name: 'Comfortaa Light', weight: 300, range: '300 700', group: 'thin' },
  { key: 'robotoslablight', name: 'Roboto Slab Light', weight: 300, group: 'thin' },
  { key: 'cormorantlight', name: 'Cormorant Light', weight: 300, group: 'thin' },
  { key: 'amatic', name: 'Amatic SC', weight: 700, group: 'thin', ru: true },
  { key: 'russo', name: 'Russo One', weight: 400, group: 'ru' },
  { key: 'tenor', name: 'Tenor Sans', weight: 400, group: 'ru' },
  { key: 'kelly', name: 'Kelly Slab', weight: 400, group: 'ru' },
  { key: 'oranienbaum', name: 'Oranienbaum', weight: 400, group: 'ru' },
  { key: 'bonanova-i', name: 'Bona Nova Italic', weight: 400, group: 'ru' },
  { key: 'marck', name: 'Marck Script', weight: 400, group: 'ru' },
  { key: 'pattaya', name: 'Pattaya', weight: 400, group: 'ru' },
  { key: 'greatvibes', name: 'Great Vibes', weight: 400, group: 'ru' },
  { key: 'montserrat-i', name: 'Montserrat', weight: 700, group: 'it' },
  { key: 'inter-i', name: 'Inter', weight: 600, group: 'it' },
  { key: 'rubik-i', name: 'Rubik', weight: 600, group: 'it' },
  { key: 'raleway-i', name: 'Raleway', weight: 600, group: 'it' },
  { key: 'nunito-i', name: 'Nunito', weight: 700, group: 'it' },
  { key: 'opensans-i', name: 'Open Sans', weight: 600, group: 'it' },
  { key: 'exo2-i', name: 'Exo 2', weight: 600, group: 'it' },
  { key: 'philosopher-i', name: 'Philosopher', weight: 700, group: 'it' },
  { key: 'playfair-i', name: 'Playfair', weight: 700, range: '400 900', group: 'it' },
  { key: 'lora-i', name: 'Lora', weight: 600, range: '400 700', group: 'it' },
  { key: 'cormorant-i', name: 'Cormorant', weight: 600, group: 'it' },
  { key: 'ebgaramond-i', name: 'EB Garamond', weight: 500, group: 'it' },
  { key: 'literata-i', name: 'Literata', weight: 500, group: 'it' },
  { key: 'vollkorn-i', name: 'Vollkorn', weight: 600, group: 'it' },
  { key: 'ptserif-i', name: 'PT Serif', weight: 400, group: 'it' },
  { key: 'bebas', name: 'Bebas Neue', weight: 400, group: 'en' },
  { key: 'poppins', name: 'Poppins', weight: 700, group: 'en' },
  { key: 'anton', name: 'Anton', weight: 400, group: 'en' },
  { key: 'outfit', name: 'Outfit', weight: 700, group: 'en' },
  { key: 'spacegrotesk', name: 'Space Grotesk', weight: 700, group: 'en' },
  { key: 'syne', name: 'Syne', weight: 700, group: 'en' },
  { key: 'archivoblack', name: 'Archivo Black', weight: 400, group: 'en' },
  { key: 'righteous', name: 'Righteous', weight: 400, group: 'en' },
  { key: 'dmserif', name: 'DM Serif', weight: 400, group: 'en' },
  { key: 'abril', name: 'Abril Fatface', weight: 400, group: 'en' },
  { key: 'cinzel', name: 'Cinzel', weight: 700, group: 'en' },
  { key: 'bangers', name: 'Bangers', weight: 400, group: 'en' },
  { key: 'marker', name: 'Marker', weight: 400, group: 'en' },
  { key: 'dancing', name: 'Dancing Script', weight: 700, group: 'en' },
  { key: 'satisfy', name: 'Satisfy', weight: 400, group: 'en' },
];

const byKey = new Map(FONTS.map((f) => [f.key, f]));
export const family = (key) => 'Trimo ' + key;
export function cssFont(key, px) {
  const f = byKey.get(key) || FONTS[0];
  return `${f.weight} ${px}px "${family(f.key)}", system-ui, sans-serif`;
}

const loading = new Map();
// Қолданушының өз қарпі: файлының байттары жадта тұрады, кілті 'u-…', блогы 'my'. Тізімге қосу мен алуды src/myfonts.js сұрайды.
const userData = new Map();
export function addUserFont(f, data) {
  if (byKey.has(f.key)) return byKey.get(f.key);
  const font = { ...f, group: 'my' };
  FONTS.push(font);
  byKey.set(font.key, font);
  userData.set(font.key, data);
  return font;
}
export function removeUserFont(key) {
  if (!userData.has(key)) return;
  FONTS.splice(FONTS.indexOf(byKey.get(key)), 1);
  byKey.delete(key);
  userData.delete(key);
  loading.delete(key);
  for (const face of [...document.fonts]) if (face.family.replace(/"/g, '') === family(key)) document.fonts.delete(face);
}
export function loadFont(key) {
  const f = byKey.get(key);
  if (!f) return Promise.resolve();
  if (!loading.has(key)) {
    const from = userData.has(key) ? userData.get(key) : `url(fonts/t/${f.file || key}.woff2) format("woff2")`;
    const face = new FontFace(family(key), from, { weight: f.range || String(f.weight), display: 'swap' });
    const p = face.load().then((loaded) => { document.fonts.add(loaded); }).catch((e) => {
      loading.delete(key);
      throw e;
    });
    loading.set(key, p);
  }
  return loading.get(key);
}
// Қаріп осы блокта көрсетіле ме.
export const inGroup = (f, group) => f.group === group || (group === 'ru' && !!f.ru);
// Бір блоктың қаріптері: блок ашылғанда ғана жүктеледі, сонда жүзден аса файл бірден тартылмайды.
export function loadGroup(group) {
  return Promise.allSettled(FONTS.filter((f) => inGroup(f, group)).map((f) => loadFont(f.key)));
}
