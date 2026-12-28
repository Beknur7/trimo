// Trimo қабығын сақтайды: интернет жоқта да ашылады.
// Әрқашан алдымен желіден алады, сондықтан жаңарту бірден келеді.
const CACHE = 'trimo-v42';
const SHELL = [
  './', 'index.html', 'styles.css', 'app.js', 'detect.js', 'retake.js', 'text.js', 'textfonts.js', 'textanim.js', 'subs.js', 'sub-worker.js', 'i18n.js',
  'src/core.js', 'src/open.js', 'src/editor.js', 'src/play.js', 'src/timeline.js', 'src/tllanes.js', 'src/joins.js', 'src/transui.js', 'src/mark.js', 'keys.js', 'src/keyui.js', 'cube.js', 'src/mystore.js', 'src/myfonts.js', 'src/mylooks.js', 'src/sure.js', 'src/sheetdrag.js', 'src/colorpick.js', 'src/exportdraw.js', 'src/bands.js', 'src/layerui.js', 'src/textui.js', 'src/vidpics.js', 'src/packs.js', 'src/packui.js', 'src/automontage.js', 'src/projects.js', 'src/gap.js', 'src/pieces.js', 'src/tools.js',
  'src/subtitles.js', 'src/overlay.js', 'src/export.js', 'src/history.js', 'src/shell.js', 'src/clips.js', 'src/audiofit.js', 'src/fontpick.js', 'src/copy.js', 'src/dragpiece.js', 'src/tour.js', 'src/shade.js', 'src/grade.js', 'src/look.js', 'src/lookui.js', 'src/voice.js', 'src/sound.js', 'src/soundplay.js', 'src/soundmix.js', 'src/soundui.js', 'src/selbar.js', 'src/pics.js', 'src/fx.js', 'src/fxui.js', 'src/stretch.js', 'src/cutout.js', 'src/stab.js', 'src/safe.js', 'src/sink.js', 'src/frame.js', 'src/follow.js', 'src/outui.js', 'src/cover.js', 'src/loud.js', 'denoise-worklet.js', 'src/bgui.js', 'src/thumbs.js', 'src/exportaudio.js',
  'vendor/mediabunny.min.js', 'fonts/Onest-VF.woff2',
  'icons/icon.svg', 'icons/icon-192.png', 'manifest.webmanifest',
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      // Тек өзіміздің ескі кэшті өшіреміз. Тану моделінің кэшіне тимейміз.
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith('trimo-') && k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

// Бұл екі тақырып браузерге бірнеше ядроны қатар қолдануға рұқсат береді.
// Онсыз сөзді тану төрт есе баяу жүреді. GitHub Pages тақырып қоя алмайды, сондықтан осында қосамыз.
function isolate(res) {
  if (!res || res.status === 0) return res;
  const h = new Headers(res.headers);
  h.set('Cross-Origin-Opener-Policy', 'same-origin');
  h.set('Cross-Origin-Embedder-Policy', 'require-corp');
  return new Response(res.body, { status: res.status, statusText: res.statusText, headers: h });
}

// Браузердің өз кэшінен ескі файл келмесін: әр файлды серверден сұрап тексереміз (өзгермесе, қайта жүктелмейді).
// Әйтпесе жаңартудан кейін жаңа бет пен ескі скрипт араласып, қосымша ашылмай қалуы мүмкін.
function fresh(req) {
  try { return fetch(new Request(req, { cache: 'no-cache' })); } catch { return fetch(req); }
}

self.addEventListener('fetch', (e) => {
  const req = e.request;
  const url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== self.location.origin) return;
  // Үлкен файлдарды (тану моделі) тану кітапханасының өзі сақтайды, біз тек өткіземіз.
  if (url.pathname.includes('/models/') || url.pathname.includes('/vendor/ort/')) {
    e.respondWith(fetch(req).then(isolate));
    return;
  }
  e.respondWith(
    fresh(req)
      .then((res) => {
        if (res.ok) {
          const copy = res.clone();
          caches.open(CACHE).then((c) => c.put(req, copy));
        }
        return isolate(res);
      })
      .catch(() => caches.match(req, { ignoreSearch: true }).then((hit) => hit || caches.match('index.html')).then(isolate)),
  );
});
