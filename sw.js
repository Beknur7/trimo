// Trimo қабығын сақтайды: интернет жоқта да ашылады.
// Әрқашан алдымен желіден алады, сондықтан жаңарту бірден келеді.
const CACHE = 'trimo-v5';
const SHELL = [
  './', 'index.html', 'styles.css', 'app.js', 'detect.js', 'retake.js', 'text.js', 'subs.js', 'sub-worker.js',
  'vendor/mediabunny.min.js', 'fonts/Onest-VF.ttf', 'fonts/Lora-VF.ttf',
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
    fetch(req)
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
