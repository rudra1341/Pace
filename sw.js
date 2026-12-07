// Pace offline helper. Keeps a copy of the app and its icon font on the phone.
// - The page: the latest version from the internet when online (waiting at most 3 seconds),
//   otherwise the saved copy, so Pace always opens, even with no signal.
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
  const c = await caches.open(C);
  const net = fetch(e.request.url, { cache: 'no-cache' }).then(res => {
    if (res.ok && res.type === 'basic') c.put('./', res.clone());
    return res;
  });
  try {
    const res = await Promise.race([net, new Promise(ok => setTimeout(() => ok(null), 3000))]);
    if (res) return res;
  } catch (_) { /* offline: use the saved copy */ }
  const hit = await c.match('./');
  if (hit) { e.waitUntil(net.catch(() => {})); return hit; }
  try { return await net; } catch (_) {
    return new Response('Pace is offline and has not been saved on this device yet. Open it once with internet.', { status: 503, headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
  }
}

async function lib(r) {
  const c = await caches.open(C), hit = await c.match(r, { ignoreSearch: true });
  if (hit) return hit;
  const res = await fetch(r);
  if (res.ok || res.type === 'opaque') c.put(r, res.clone());
  return res;
}
