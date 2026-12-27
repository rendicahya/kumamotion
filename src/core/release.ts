// New releases never touch a game that is running: moving to another part of the city stays on the release it was started with. The next opening of the game brings the new one, or the button in the pause menu.
const dom = typeof document !== 'undefined', SHELL = 'kumamotion-shell', EVERY = 3e5
/** Name of the main script, different for every release; empty while developing. */
const me = import.meta.env.PROD && dom ? document.querySelector<HTMLScriptElement>('script[type=module][src*="/assets/"]')?.getAttribute('src') ?? '' : ''
const tag = me.replace(/^.*\/|\.js$/g, ''), page = dom ? location.pathname : '/', kept = dom && /[?&]go=/.test(location.search)
if (dom && /[?&](go|new)=/.test(location.search)) history.replaceState(null, '', page + location.hash)
/** Loads the page again without changing the release. */
export function again(): void { if (tag) location.replace(`${page}?go=${tag}${location.hash}`); else location.reload() }
/** A start from the copy has failed, for instance because the browser has thrown away a file only the old release had: true when the newest one is loaded instead. */
export function giveIn(): boolean { if (!kept) return false; location.replace(`${page}?new=${Date.now()}${location.hash}`); return true }
/** Puts this release aside, once the game runs. */
export async function keep(): Promise<void> {
  if (!tag || !('serviceWorker' in navigator) || typeof caches === 'undefined') return
  try {
    await navigator.serviceWorker.register('./sw.js'); const c = await caches.open(SHELL), at = new URL(`${page}?go=${tag}`, location.href).href; if (await c.match(at)) return
    const r = await fetch(page, { cache: 'force-cache' }), html = await r.text(); if (!html.includes(me)) return // a newer one came out while this one was loading
    const files = (JSON.parse(document.getElementById('shell')?.textContent ?? '[]') as string[]).map(f => new URL(f, location.href).href)
    await Promise.all(files.map(async f => { if (await c.match(f)) return; const q = await fetch(f, { cache: 'force-cache' }); if (!q.ok) throw new Error(f); await c.put(f, q) }))
    await c.put(at, new Response(html, { headers: { 'content-type': 'text/html; charset=utf-8' } })); const all = new Set([at, ...files]); for (const k of await c.keys()) if (!all.has(k.url)) await c.delete(k)
  } catch { /* no storage: the next part then comes from the newest release */ }
}
let last = 0, fresh = false
/** Whether a newer release is out. Asked only while the game is paused. */
export async function newer(): Promise<boolean> {
  if (!tag || fresh || Date.now() - last < EVERY) return fresh; last = Date.now()
  try { const r = await fetch(`${page}?look=${last}`, { cache: 'no-store' }), h = r.ok ? await r.text() : ''; fresh = h.includes('id="shell"') && !h.includes(me) } catch { /* offline */ } return fresh
}
