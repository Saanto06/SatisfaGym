// Service worker: guarda la app para que abra sin conexión.
// IMPORTANTE: al publicar una versión nueva, cambia VERSION aquí y en js/app.js.
const VERSION = '0.3.0';
const CACHE = `gym-${VERSION}`;

const ARCHIVOS = [
  './',
  './index.html',
  './manifest.webmanifest',
  './css/style.css',
  './js/app.js',
  './js/db.js',
  './js/estado.js',
  './js/entreno.js',
  './js/datos.js',
  './js/logic.js',
  './js/pdf.js',
  './js/fotos.js',
  './js/sonido.js',
  './js/ejercicios.js',
  './icons/icon-180.png',
  './icons/icon-192.png',
  './icons/icon-512.png',
];

self.addEventListener('install', (e) => {
  // No hace skipWaiting: la versión nueva espera a que el usuario pulse "Actualizar".
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(ARCHIVOS)));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    (async () => {
      for (const clave of await caches.keys()) {
        if (clave.startsWith('gym-') && clave !== CACHE) await caches.delete(clave);
      }
      await self.clients.claim();
    })()
  );
});

self.addEventListener('message', (e) => {
  if (e.data && e.data.tipo === 'SKIP_WAITING') self.skipWaiting();
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  e.respondWith(
    (async () => {
      const cache = await caches.open(CACHE);
      const guardado = await cache.match(req, { ignoreSearch: true });
      if (guardado) return guardado;
      try {
        const res = await fetch(req);
        // Las imágenes de ejercicios se guardan al verlas la primera vez.
        if (res.ok && url.pathname.includes('/img/')) cache.put(req, res.clone());
        return res;
      } catch (err) {
        if (req.mode === 'navigate') {
          const inicio = await cache.match('./index.html');
          if (inicio) return inicio;
        }
        throw err;
      }
    })()
  );
});
