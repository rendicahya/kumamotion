// Asset loading: data files kept in the browser's cache storage, gz binaries (served raw by GitHub Pages) and image → texture helpers.
import * as THREE from 'three'
import { pixels, type Cut, type Part } from './pixels'
export const BASE = import.meta.env.BASE_URL
/** File → content hash and size, filled in at build time; empty while developing. */
declare const __ASSETS__: Record<string, [string, number]>
const LIST = __ASSETS__, SHELF = 'kumamotion-assets', keyOf = (url: string) => BASE + url + (LIST[url] ? '?v=' + LIST[url][0] : '')
// GitHub Pages lets a browser keep files for ten minutes only and forgets them all at every release. Storing them by content hash means each is downloaded once.
const shelf: Promise<Cache | null> = typeof caches === 'undefined' || !Object.keys(LIST).length ? Promise.resolve(null) : caches.open(SHELF).catch(() => null)
export type Progress = (got: number, all: number) => void
let onP: Progress = () => {}, got = 0, net = false, all = Object.values(LIST).reduce((a, v) => a + v[1], 0)
/** Reports bytes received, only when something really has to be downloaded. */
export const setProgress = (f: Progress) => { onP = f }
const count = (n: number) => { got += n; if (net && all) onP(got, all) }
const sha = async (b: ArrayBuffer) => [...new Uint8Array(await crypto.subtle.digest('SHA-256', b))].map(v => v.toString(16).padStart(2, '0')).join('').slice(0, 16)
async function download(url: string, cache: RequestCache): Promise<ArrayBuffer> {
  const r = await fetch(keyOf(url), { cache }); if (!r.ok) throw new Error(`${url}: HTTP ${r.status}`); if (!r.body || !LIST[url]) return r.arrayBuffer()
  net = true; const parts: Uint8Array<ArrayBuffer>[] = [], rd = r.body.getReader(); let n = 0
  try { for (;;) { const { done, value } = await rd.read(); if (done) break; parts.push(value); n += value.length; count(value.length) } } catch (e) { count(-n); throw e }
  return new Blob(parts).arrayBuffer()
}
async function get(url: string): Promise<Blob> {
  const m = LIST[url], c = await shelf
  if (m && c) try { const hit = await c.match(keyOf(url)); if (hit) { const b = await hit.blob(); if (b.size === m[1]) { count(m[1]); return b } } } catch { /* unreadable: download again */ }
  for (let i = 0; ; i++) {
    try {
      const b = await download(url, i ? 'reload' : 'default'); if (!m || !globalThis.crypto?.subtle) return new Blob([b])
      const ok = await sha(b) === m[0]; if (!ok && i < 2) { count(-b.byteLength); throw new Error(`${url}: incomplete`) }
      if (ok && c) c.put(keyOf(url), new Response(b)).catch(() => { /* storage full or refused: play without it */ }); return new Blob([b])
    } catch (e) { if (i >= 2) throw e; await new Promise(r => setTimeout(r, 500 * (i + 1))) }
  }
}
const pending = new Map<string, Promise<Blob>>()
const pull = (url: string) => { let p = pending.get(url); if (!p) { p = get(url); p.catch(() => pending.delete(url)); pending.set(url, p) } return p }
/** The Tsūjun valley: fetched when someone goes there, or quietly once the game runs. */
const AFAR = ['data/tsujun.bin', 'tex/tsujun.webp', 'tex/tsujun_m.webp', 'tex/tsujun_f.webp']
/** Files that the chosen graphics setting has no use for, or not yet. */
export const unused = (half: boolean, lite: boolean, part: boolean) => [...AFAR, ...(half && !part ? ['lite/map.webp'] : []), ...(half ? ['tex/inside.webp', 'data/splatA.webp', 'data/ortho.webp', 'tex/mat_a.webp', 'tex/shop_a.webp', 'tex/avatars.webp'] : Object.keys(LIST).filter(u => u.startsWith('lite/'))), ...(lite ? ['tex/signs.webp', 'tex/mall.webp', 'tex/veh.webp', 'tex/mat_n.webp', 'tex/fac_n.webp'] : half ? ['lite/signs.webp', 'lite/mall.webp', 'lite/veh.webp'] : [])]
/** Asks for every data file straight away, the ones the city is built from first, instead of one stage at a time. */
export function prefetch(skip: string[] = []) { for (const u of skip) all -= LIST[u]?.[1] ?? 0; for (const u of ['data/world.bin', 'data/height.bin', 'data/water.bin', 'data/splatA.webp', 'lite/splatA.webp']) if (!skip.includes(u)) void pull(u); for (const u of Object.keys(LIST)) if (!skip.includes(u)) void pull(u) }
/** Lets go of the raw files once the game runs. */
export const letGo = () => pending.clear()
/** Fetches what is still missing for playing without a connection. */
export async function rest() { const c = await shelf; if (c) for (const u of AFAR) try { if (!await c.match(keyOf(u))) await get(u) } catch { return } }
/** Everything is stored that this graphics setting needs. */
export async function stored(skip: string[]): Promise<boolean> { const c = await shelf; if (!c) return false; try { const has = new Set((await c.keys()).map(k => k.url)), no = new Set(skip.filter(u => !AFAR.includes(u))); return Object.keys(LIST).every(u => no.has(u) || has.has(new URL(keyOf(u), location.href).href)) } catch { return false } }
/** Drops stored files that a newer release has replaced. */
export async function tidy() { const c = await shelf; if (!c) return; try { const keep = new Set(Object.keys(LIST).map(u => new URL(keyOf(u), location.href).href)); for (const k of await c.keys()) if (!keep.has(k.url)) await c.delete(k) } catch { /* nothing to tidy */ } }
export async function fetchBin(url: string): Promise<ArrayBuffer> {
  const b = await pull(url), h = new Uint8Array(await b.slice(0, 2).arrayBuffer())
  if (h[0] !== 0x1f || h[1] !== 0x8b) return b.arrayBuffer() // already decoded by the server
  return new Response(b.stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()
}
export const fetchJson = async <T>(url: string): Promise<T> => JSON.parse(new TextDecoder().decode(await fetchBin(url))) as T
// A phone unpacks one picture at a time: several large ones at once are more than its memory holds.
let slim = false, lane: Promise<unknown> = Promise.resolve()
export const goSlim = () => { slim = true }
const alone = <T>(f: () => Promise<T>): Promise<T> => { if (!slim) return f(); const p = lane.then(f, f); lane = p.catch(() => { /* reported to whoever asked */ }); return p }
/** Width and height of a WebP file, read from its header. */
async function dims(b: Blob): Promise<[number, number]> { const v = new DataView(await b.slice(0, 32).arrayBuffer()), k = v.getUint8(15); if (k === 0x58) return [(v.getUint32(24, true) & 0xffffff) + 1, (v.getUint32(27, true) & 0xffffff) + 1]; if (k === 0x4c) { const q = v.getUint32(21, true); return [(q & 0x3fff) + 1, (q >> 14 & 0x3fff) + 1] } return [v.getUint16(26, true) & 0x3fff, v.getUint16(28, true) & 0x3fff] }
export async function loadBitmap(url: string, w?: number, part?: Part): Promise<ImageBitmap> {
  const f = await pull(url), o: ImageBitmapOptions = { premultiplyAlpha: 'none', colorSpaceConversion: 'none', ...(w ? { resizeWidth: w, resizeQuality: 'high' as const } : {}) }; if (!part) return alone(() => createImageBitmap(f, o))
  const [W, H] = await dims(f); return alone(() => createImageBitmap(f, Math.round(part[0] * W), Math.round(part[1] * H), Math.round(part[2] * W), Math.round(part[3] * H), o))
}
// Large images are unpacked by a few workers, so the city can go on being built meanwhile.
const crew: { w: Worker; n: number }[] = []; let ticket = 0; const waiting = new Map<number, { ok: (d: Uint8Array<ArrayBuffer>) => void; no: (e: Error) => void }>()
function hire() {
  const free = crew.find(c => !c.n); if (free) return free; if (crew.length >= Math.min(4, Math.max(1, (navigator.hardwareConcurrency || 4) - 1))) return crew.reduce((a, b) => a.n <= b.n ? a : b)
  const c = { w: new Worker(new URL('./image.worker.ts', import.meta.url), { type: 'module' }), n: 0 }; crew.push(c)
  c.w.onmessage = (e: MessageEvent<{ id: number; data?: Uint8Array<ArrayBuffer>; err?: string }>) => { const { id, data, err } = e.data, q = waiting.get(id); waiting.delete(id); c.n--; if (data) q?.ok(data); else q?.no(new Error(err)) }
  c.w.onerror = e => { for (const q of waiting.values()) q.no(new Error(e.message || 'image worker')); waiting.clear() }; return c
}
const cut = async (url: string, o: Cut): Promise<Uint8Array<ArrayBuffer>> => { const blob = await pull(url); return alone(() => { if (typeof OffscreenCanvas === 'undefined') return pixels(blob, o); const c = hire(), id = ++ticket; c.n++; return new Promise((ok, no) => { waiting.set(id, { ok, no }); c.w.postMessage({ id, blob, o }) }) }) }
export const dismiss = () => { for (const c of crew) c.w.terminate(); crew.length = 0 }
/** Raw RGB of an image or of a part of it. */
export const loadPixels = (url: string, part?: Part, scale?: number) => cut(url, { rgb: true, part, scale })
export interface ArrayOpts { w: number; h: number; layers: number; cols?: number; scale?: number; /** take the ready-made half-size file */ half?: boolean; srgb?: boolean; aniso?: number }
/** Cuts a grid/strip image into a mip-mapped texture array. */
export async function loadArray(url: string, o: ArrayOpts): Promise<THREE.DataArrayTexture> {
  const k = o.scale ?? 1, W = Math.round(o.w * k), H = Math.round(o.h * k), f = o.half ? 2 : 1, t = new THREE.DataArrayTexture(await cut(o.half ? url.replace(/^\w+/, 'lite') : url, { w: o.w / f, h: o.h / f, layers: o.layers, cols: o.cols ?? 1, W, H }), W, H, o.layers)
  t.format = THREE.RGBAFormat; t.type = THREE.UnsignedByteType; t.wrapS = t.wrapT = THREE.RepeatWrapping
  t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true
  t.colorSpace = o.srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace; t.anisotropy = o.aniso ?? 8; t.needsUpdate = true
  t.onUpdate = () => { (t.image as { data: Uint8Array | null }).data = null }
  return t
}
export async function loadTex(url: string, o: { srgb?: boolean; repeat?: boolean; aniso?: number; mip?: boolean; flip?: boolean; w?: number; part?: Part } = {}): Promise<THREE.Texture> {
  const b = await loadBitmap(url, o.w, o.part), t = new THREE.Texture(b)
  t.flipY = false; t.colorSpace = o.srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace; t.anisotropy = o.aniso ?? 8
  t.wrapS = t.wrapT = o.repeat ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping
  t.generateMipmaps = o.mip !== false; t.minFilter = o.mip === false ? THREE.LinearFilter : THREE.LinearMipmapLinearFilter; t.needsUpdate = true
  t.onUpdate = () => b.close() // the graphics card has its own copy now
  return t
}
