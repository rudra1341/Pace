// Pace offline helper. Keeps a copy of the app and its icon font on the phone,
// so Pace opens instantly even with no signal.
// - The page: served from the saved copy, then refreshed in the background.
//   If a newer version was found, the page is told and offers to reload.
// - Icon font and the PDF / Excel readers (pinned CDN files): saved the first time they load.
const C = 'pace-v1';
const ICONS = 'https://cdn.jsdelivr.net/npm/@tabler/icons-webfont@3/dist/';
const LIBS = ['https://cdn.jsdelivr.net/', 'https://cdnjs.cloudflare.com/'];

self.addEventListener('install', e => {
  self.skipWaiting();
  e.waitUntil(caches.open(C).then(c => Promise.all(
    ['./', ICONS + 'tabler-icons.min.css', ICONS + 'fonts/tabler-icons.woff2'].map(u => c.add(u).catch(() => {}))
  )));
});

self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));

self.addEventListener('fetch', e => {
  const r = e.request;
  if (r.method !== 'GET') return;
  if (r.mode === 'navigate') { e.respondWith(page(e)); return; }
  if (LIBS.some(o => r.url.startsWith(o))) e.respondWith(lib(r));
});

async function page(e) {
  const c = await caches.open(C), hit = await c.match('./');
  const net = fetch(e.request.url, { cache: 'no-cache' }).then(async res => {
    if (res.ok && res.type === 'basic') {
      const body = await res.clone().text(), old = hit ? await hit.clone().text() : null;
      await c.put('./', res.clone());
      if (old !== null && old !== body) (await self.clients.matchAll()).forEach(x => x.postMessage('updated'));
    }
    return res;
  }).catch(() => null);
  if (hit) { e.waitUntil(net); return hit; }
  return (await net) || new Response('Pace is offline and has not been saved on this device yet. Open it once with internet.', { status: 503, headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
}

async function lib(r) {
  const c = await caches.open(C), hit = await c.match(r, { ignoreSearch: true });
  if (hit) return hit;
  const res = await fetch(r);
  if (res.ok || res.type === 'opaque') c.put(r, res.clone());
  return res;
}
