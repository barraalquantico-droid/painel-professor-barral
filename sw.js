/* Funciona sem internet depois da primeira visita */
const CACHE = 'painel-barral-v5';
const ARQUIVOS = ['./', 'index.html', 'css/app.css', 'js/dados.js', 'js/treinos.js', 'js/db.js', 'js/util.js', 'js/ficha.js', 'js/folha.js', 'js/app.js',
  'vendor/jspdf.umd.min.js', 'vendor/pdf.min.js', 'vendor/pdf.worker.min.js', 'vendor/xlsx.mini.min.js',
  'fonts/Nunito-Regular.ttf', 'fonts/Nunito-Bold.ttf', 'fonts/Nunito-BoldItalic.ttf', 'fonts/Nunito-ExtraBold.ttf', 'fonts/Caveat.ttf',
  'img/logo-professor-barral.png', 'img/icon-192.png', 'img/icon-512.png', 'manifest.webmanifest'];
self.addEventListener('install', e => e.waitUntil(caches.open(CACHE).then(c => c.addAll(ARQUIVOS)).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  // rede primeiro (para receber atualizações), cache se estiver sem internet
  e.respondWith(fetch(e.request).then(r => { const c = r.clone(); caches.open(CACHE).then(k => k.put(e.request, c)); return r; }).catch(() => caches.match(e.request, { ignoreSearch: true })));
});
