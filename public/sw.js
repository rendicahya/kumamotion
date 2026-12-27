// Keeps a running game on the release it was started with. Loading the next part of the city (?go=…) and the scripts belonging to it come from the copy the page has put aside; everything else goes to the network as usual.
const SHELL = 'kumamotion-shell'
addEventListener('install', () => skipWaiting())
addEventListener('activate', e => e.waitUntil(clients.claim()))
addEventListener('fetch', e => {
  const u = new URL(e.request.url); if (e.request.method !== 'GET' || u.origin !== location.origin || !(e.request.mode === 'navigate' ? u.searchParams.has('go') : u.pathname.includes('/assets/'))) return
  u.hash = ''; e.respondWith(caches.open(SHELL).then(c => c.match(u.href)).catch(() => undefined).then(r => r ?? fetch(e.request)))
})
