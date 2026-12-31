// The game's own files, put aside so that it opens without a connection, and the watch for new releases.
// New releases never touch a game that is running: moving to another part of the city stays on the release it was started with. The next opening of the game brings the new one, or the button in the menu.
import { touch } from './screen'
/** Pictures of the loading screen, filled in at build time. */
declare const __LOAD__: string[]
const dom = typeof document !== 'undefined', SHELL = 'kumamotion-shell', EVERY = 1e4
/** Name of the main script, different for every release; empty while developing. */
const me = import.meta.env.PROD && dom ? document.querySelector<HTMLScriptElement>('script[type=module][src*="/assets/"]')?.getAttribute('src') ?? '' : ''
const tag = me.replace(/^.*\/|\.js$/g, ''), page = dom ? location.pathname : '/', kept = dom && /[?&]go=/.test(location.search)
if (dom && /[?&](go|new)=/.test(location.search)) history.replaceState(null, '', page + location.hash)
/** Loads the page again without changing the release. */
export function again(): void { if (tag) location.replace(`${page}?go=${tag}${location.hash}`); else location.reload() }
/** A start from the copy has failed, for instance because the browser has thrown away a file only the old release had: true when the newest one is loaded instead. */
export function giveIn(): boolean { if (!kept) return false; location.replace(`${page}?new=${Date.now()}${location.hash}`); return true }
/** Loads the newest release. */
export function renew(): void { location.replace(`${page}?new=${Date.now()}${location.hash}`) }
const able = () => !!tag && 'serviceWorker' in navigator && typeof caches !== 'undefined', copy = () => new URL(`${page}?go=${tag}`, location.href).href
/** This release has been put aside. */
export async function held(): Promise<boolean> { try { return able() && !!await (await caches.open(SHELL)).match(copy()) } catch { return false } }
/** Puts this release aside, once the game runs. Until that is done the one before stays, together with its data: 'late' when this one has been replaced already and cannot be kept. */
export async function keep(): Promise<'kept' | 'late' | 'failed'> {
  if (!able()) return 'kept'
  try {
    await navigator.serviceWorker.register('./sw.js'); const c = await caches.open(SHELL), at = copy(); if (await c.match(at)) return 'kept'
    let html = ''; for (const cache of ['force-cache', 'no-cache'] as const) { html = await (await fetch(page, { cache })).text(); if (html.includes(me)) break } // the browser may still remember the page of the release before
    if (!html.includes(me)) return 'late' // a newer one came out while this one was loading
    const files = (JSON.parse(document.getElementById('shell')?.textContent ?? '[]') as string[]).map(f => new URL(f, location.href).href)
    await Promise.all(files.map(async f => { if (await c.match(f)) return; const q = await fetch(f, { cache: 'force-cache' }); if (!q.ok) throw new Error(f); await c.put(f, q) }))
    const pics = ['icon.svg', ...__LOAD__.filter(f => /-s\.webp$/.test(f) === touch.on).map(f => 'load/' + f)].map(f => new URL(f, location.href).href); await Promise.all(pics.map(async f => { try { const q = await fetch(`${f}?of=${tag}`, { cache: 'no-cache' }) /* asked for like this it does not come from the copy itself */; if (q.ok) await c.put(f, q) } catch { /* the loading screen does without */ } }))
    await c.put(at, new Response(html, { headers: { 'content-type': 'text/html; charset=utf-8' } })); const all = new Set([at, ...files, ...pics]); for (const k of await c.keys()) if (!all.has(k.url)) await c.delete(k); return 'kept'
  } catch { return 'failed' /* no storage: the next part then comes from the newest release */ }
}
let fresh = false, busy = false
/** A newer release is out. */
export const newer = () => fresh
/** The answer names a release, and not this one. */
export const other = (answer: string, mine: string) => /^index-[\w-]+$/.test(answer.trim()) && answer.trim() !== mine
/** Asks every ten seconds whether a newer release is out, as long as the game is on the screen and there is a connection, and tells once. Loading it is left to the player. */
export function watch(found: () => void): void {
  if (!tag) return
  const ask = async () => { if (fresh || busy || document.hidden || !navigator.onLine) return; busy = true; try { const r = await fetch(`./version.txt?at=${Date.now()}`, { cache: 'no-store', signal: AbortSignal.timeout(8000) }); if (r.ok && other(await r.text(), tag)) { fresh = true; clearInterval(timer); found() } } catch { /* no connection just now */ } finally { busy = false } }
  const timer = setInterval(() => void ask(), EVERY); document.addEventListener('visibilitychange', () => void ask()); addEventListener('online', () => void ask()); void ask()
}
