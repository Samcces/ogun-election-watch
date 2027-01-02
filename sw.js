// Opens the site at once, even on a weak network or with none.
const C = 'ogun-watch-4';
const FILES = ['./', 'index.html', 'style.css', 'app.js', 'data.js?v=1', 'config.js', 'font.woff2', 'icon.svg', 'manifest.webmanifest'];
// These never change under the same name, so the saved copy is used straight away.
const FIXED = /\/(data\.js|font\.woff2|icon\.svg)$/;
self.addEventListener('install', e => { self.skipWaiting(); e.waitUntil(caches.open(C).then(c => c.addAll(FILES.map(f => new Request(f, { cache: 'no-cache' }))))); });
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(x => x.startsWith('ogun-watch-') && x !== C).map(x => caches.delete(x)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin || !u.href.startsWith(self.registration.scope)) return;
  const net = async c => { const r = await fetch(e.request, { cache: 'no-cache' }); if (r.ok) await c.put(e.request, r.clone()); return r; };
  const answer = caches.open(C).then(async c => {
    const have = await c.match(e.request);
    if (have && FIXED.test(u.pathname)) return have;
    const fresh = net(c);
    if (!have) return fresh;
    // The newest version if it comes quickly, otherwise the saved one while the new one is stored for next time.
    e.waitUntil(fresh.catch(() => {}));
    return Promise.race([fresh.catch(() => have), new Promise(r => setTimeout(() => r(have), 1500))]);
  });
  e.respondWith(answer);
});
