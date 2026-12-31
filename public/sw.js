// Opens the game without a connection, and keeps a running game on the release it was started with. The page puts its release aside once the game runs (src/core/release.ts); the city's data has a store of its own (src/core/assets.ts).
// Opening the game asks the network first, so it always brings the newest release; the copy steps in when there is no answer. Loading the next part of the city (?go=…) and the files belonging to a release come from the copy.
const SHELL = 'kumamotion-shell', HOME = new URL(registration.scope).pathname, PATIENCE = 6000
addEventListener('install', () => skipWaiting())
addEventListener('activate', e => e.waitUntil(clients.claim()))
addEventListener('fetch', e => {
  const u = new URL(e.request.url); if (e.request.method !== 'GET' || u.origin !== location.origin || !u.pathname.startsWith(HOME)) return
  const f = u.pathname.slice(HOME.length); u.hash = ''
  if (e.request.mode === 'navigate') { if (f === '' || f === 'index.html') e.respondWith(open(e.request, u)) } else if (/^(assets|load)\/|^icon\.svg$/.test(f)) e.respondWith(caches.open(SHELL).then(c => c.match(u.href)).catch(() => undefined).then(r => r ?? fetch(e.request)))
})
/** The page put aside, whichever release it is. */
async function copy() { try { const c = await caches.open(SHELL), k = (await c.keys()).find(k => new URL(k.url).searchParams.has('go')); return k && await c.match(k) } catch { return undefined } }
async function open(req, u) {
  if (u.searchParams.has('go')) try { const r = await (await caches.open(SHELL)).match(u.href); if (r) return r } catch { /* no storage */ }
  const mine = await copy(), net = fetch(u.href, { cache: 'no-cache' }); if (!mine) return net.catch(() => fetch(req))
  // a connection that is there but does not answer must not keep anyone waiting
  try { const r = await Promise.race([net, new Promise((_, no) => setTimeout(() => no(new Error('slow')), PATIENCE))]); return r.ok ? r : mine } catch { net.catch(() => {}); return mine }
}
