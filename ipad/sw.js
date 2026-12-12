/* Artysh offline copy for the Home Screen app.
   The app opens from this copy straight away (also with no internet) and quietly fetches any newer version,
   which is used from the next launch. The bundled text fonts (fonts/) are saved in the background after the first launch. */
const VERSION = 'artysh-7-ipad-1';
const APP = ['./', './index.html', './fonts/fonts.css', './manifest.webmanifest', './apple-touch-icon.png', './icon-192.png', './icon-512.png', './icon-maskable-512.png'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(VERSION).then(c => c.addAll(APP)).then(() => self.skipWaiting()));
});
async function keepFonts() { // every bundled font file, a few at a time; ones already kept are skipped
  const c = await caches.open(VERSION), css = await (await c.match('./fonts/fonts.css') || await fetch('./fonts/fonts.css')).text();
  const urls = [...new Set([...css.matchAll(/url\("([^"]+)"\)/g)].map(m => './fonts/' + m[1]))];
  for (let i = 0; i < urls.length; i += 6) await Promise.all(urls.slice(i, i + 6).map(async u => { if (!(await c.match(u))) { try { const r = await fetch(u); if (r.ok) await c.put(u, r); } catch (_) { /* next launch */ } } }));
}
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== VERSION && k !== 'artysh-fonts').map(k => caches.delete(k)))).then(() => self.clients.claim()).then(() => keepFonts().catch(() => {})));
});
self.addEventListener('message', e => { if (e.data === 'keepFonts') e.waitUntil(keepFonts().catch(() => {})); });
self.addEventListener('fetch', e => {
  const req = e.request; if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.hostname === 'fonts.googleapis.com' || url.hostname === 'fonts.gstatic.com') { // fonts: from the copy, else the internet
    e.respondWith(caches.open('artysh-fonts').then(async c => {
      const hit = await c.match(req); if (hit) return hit;
      const res = await fetch(req); if (res.ok || res.type === 'opaque') c.put(req, res.clone()); return res;
    }));
    return;
  }
  if (url.origin !== self.location.origin) return;
  if (/\.woff2$/.test(url.pathname)) { // bundled fonts never change within a version: from the copy, else fetch and keep
    e.respondWith(caches.open(VERSION).then(async c => { const hit = await c.match(req); if (hit) return hit; const res = await fetch(req); if (res.ok) c.put(req, res.clone()); return res; }));
    return;
  }
  e.respondWith(caches.open(VERSION).then(async c => { // the app: from the copy at once, refreshed in the background
    const key = req.mode === 'navigate' ? './index.html' : req;
    const hit = await c.match(key, { ignoreSearch: req.mode === 'navigate' });
    const fresh = fetch(req, { cache: 'no-cache' }).then(res => { if (res.ok && res.type === 'basic') c.put(key, res.clone()); return res; }).catch(() => null);
    if (hit) { e.waitUntil(fresh); return hit; }
    return (await fresh) || new Response('Artysh is offline and has not been saved on this device yet.', { status: 503, headers: { 'Content-Type': 'text/plain' } });
  }));
});
