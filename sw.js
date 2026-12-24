// Trimo қабығын сақтайды: интернет жоқта да ашылады.
// Әрқашан алдымен желіден алады, сондықтан жаңарту бірден келеді.
const CACHE = 'trimo-v3';
const SHELL = [
  './', 'index.html', 'styles.css', 'app.js', 'detect.js', 'retake.js', 'text.js',
  'vendor/mediabunny.min.js', 'fonts/Onest-VF.ttf', 'fonts/Lora-VF.ttf',
  'icons/icon.svg', 'icons/icon-192.png', 'manifest.webmanifest',
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== self.location.origin) return;
  e.respondWith(
    fetch(req)
      .then((res) => {
        if (res.ok) {
          const copy = res.clone();
          caches.open(CACHE).then((c) => c.put(req, copy));
        }
        return res;
      })
      .catch(() => caches.match(req, { ignoreSearch: true }).then((hit) => hit || caches.match('index.html'))),
  );
});
