// Asset loading: data files kept in the browser's cache storage, gz binaries (served raw by GitHub Pages) and image → texture helpers.
import * as THREE from 'three'
import { pixels, type Cut, type Part } from './pixels'
import { tileName, tilesBeyond, tilesOf, type Crop } from './tiles'
export const BASE = import.meta.env.BASE_URL
/** File → content hash and size, filled in at build time; empty while developing. */
declare const __ASSETS__: Record<string, [string, number]>
const LIST = __ASSETS__, SHELF = 'kumamotion-assets', keyOf = (url: string) => BASE + url + (LIST[url] ? '?v=' + LIST[url][0] : '')
// GitHub Pages lets a browser keep files for ten minutes only and forgets them all at every release. Storing them by content hash means each is downloaded once.
const shelf: Promise<Cache | null> = typeof caches === 'undefined' || !Object.keys(LIST).length ? Promise.resolve(null) : caches.open(SHELF).catch(() => null)
export type Progress = (got: number, all: number) => void
let onP: Progress = () => {}, got = 0, net = false, all = 0
/** Reports bytes received, only when something really has to be downloaded. */
export const setProgress = (f: Progress) => { onP = f }
const count = (url: string, n: number) => { if (!first.has(url)) return; got += n; if (net && all) onP(got, all) }
const sha = async (b: ArrayBuffer) => [...new Uint8Array(await crypto.subtle.digest('SHA-256', b))].map(v => v.toString(16).padStart(2, '0')).join('').slice(0, 16)
async function download(url: string, cache: RequestCache): Promise<ArrayBuffer> {
  const r = await fetch(keyOf(url), { cache }); if (!r.ok) throw new Error(`${url}: HTTP ${r.status}`); if (!r.body || !LIST[url]) return r.arrayBuffer()
  net ||= first.has(url); const parts: Uint8Array<ArrayBuffer>[] = [], rd = r.body.getReader(); let n = 0
  try { for (;;) { const { done, value } = await rd.read(); if (done) break; parts.push(value); n += value.length; count(url, value.length) } } catch (e) { count(url, -n); throw e }
  return new Blob(parts).arrayBuffer()
}
/** Files known to be stored. */
const kept = new Set<string>()
async function get(url: string): Promise<Blob> {
  const m = LIST[url], c = await shelf
  if (m && c) try { const hit = await c.match(keyOf(url)); if (hit) { const b = await hit.blob(); if (b.size === m[1]) { count(url, m[1]); kept.add(url); return b } } } catch { /* unreadable: download again */ }
  for (let i = 0; ; i++) {
    try {
      const b = await download(url, i ? 'reload' : 'default'); if (!m || !globalThis.crypto?.subtle) return new Blob([b])
      const ok = await sha(b) === m[0]; if (!ok && i < 2) { count(url, -b.byteLength); throw new Error(`${url}: incomplete`) }
      if (ok && c) c.put(keyOf(url), new Response(b)).then(() => kept.add(url)).catch(() => { /* storage full or refused: play without it */ }); return new Blob([b])
    } catch (e) { if (i >= 2) throw e; await new Promise(r => setTimeout(r, 500 * (i + 1))) }
  }
}
const pending = new Map<string, Promise<Blob>>()
export const pull = (url: string) => { let p = pending.get(url); if (!p) { p = get(url); p.catch(() => pending.delete(url)); pending.set(url, p) } return p }
/** The Tsūjun valley: fetched when someone goes there, or quietly once the game runs. */
const AFAR = ['data/tsujun.bin', 'tex/tsujun.webp', 'tex/tsujun_m.webp', 'tex/tsujun_f.webp']
/** Pictures the game can begin without: lettering, the rooms behind the windows, relief and the view from the air. */
const LATE = ['data/ortho.webp', 'lite/ortho.webp', 'tex/mat_n.webp', 'tex/stores.webp', 'tex/inside.webp', 'tex/mall.webp', 'lite/mall.webp', 'tex/parks.webp', 'tex/gyomu.webp'], sq = (half: boolean, part: boolean) => half && part
/** Files that the chosen graphics setting never has a use for. A phone takes the ground in squares, a computer whole. */
export const unused = (half: boolean, lite: boolean, part: boolean) => { const all = Object.keys(LIST), not = new Set([...(half && !part ? ['lite/map.webp'] : []), ...(half ? ['tex/inside.webp', 'data/splatA.webp', 'data/splatB.webp', 'data/ortho.webp', 'tex/mat_a.webp', 'tex/shop_a.webp', 'tex/avatars.webp'] : all.filter(u => u.startsWith('lite/') && !(part && u === 'lite/map.webp'))), ...(lite ? ['tex/signs.webp', 'tex/mall.webp', 'tex/veh.webp', 'tex/mat_n.webp', 'tex/mat_n-s.webp', 'tex/fac_n.webp'] : half ? ['lite/signs.webp', 'lite/mall.webp', 'lite/veh.webp'] : []), ...(sq(half, part) ? ['data/height.bin', 'data/water.bin', 'lite/splatA.webp', 'lite/splatB.webp', 'lite/ortho.webp'] : all.filter(u => u.startsWith('tile/'))), ...(part ? ['tex/ortho-s.webp'] : [])]); return all.filter(u => not.has(u)) }
/** What has to be here before the game can begin, and everything else this setting uses, in the order it is fetched afterwards. */
export function plan(half: boolean, lite: boolean, c: Crop | null): { first: string[]; then: string[] } {
  const no = new Set(unused(half, lite, !!c)), own = new Set(c ? ['tile/rough.bin', ...tilesOf(c).map(t => tileName(...t))] : []), need = Object.keys(LIST).filter(u => !no.has(u)), wait = (u: string) => AFAR.includes(u) || LATE.includes(u) && !(c && u === 'data/ortho.webp') || u.startsWith('tile/') && !own.has(u), head = ['data/world.bin', ...own, 'data/height.bin', 'data/water.bin', 'data/splatA.webp', 'lite/splatA.webp']
  return { first: [...head.filter(u => need.includes(u)), ...need.filter(u => !wait(u) && !head.includes(u))], then: [...LATE.filter(u => need.includes(u) && wait(u)), ...(c ? tilesBeyond(c).filter(u => need.includes(u)) : []), ...AFAR.filter(u => need.includes(u))] }
}
let first = new Set<string>(), then: string[] = [], gate: Promise<unknown> = Promise.resolve()
/** Asks for every file the game cannot begin without straight away, instead of one stage at a time. */
export function prefetch(half: boolean, lite: boolean, c: Crop | null) { const p = plan(half, lite, c); first = new Set(p.first); then = p.then; all = p.first.reduce((a, u) => a + LIST[u][1], 0); gate = Promise.allSettled(p.first.map(pull)); void shelf.then(c => c?.keys()).then(l => { const has = new Set(l?.map(k => k.url)); for (const u of Object.keys(LIST)) if (has.has(new URL(keyOf(u), location.href).href)) kept.add(u) }).catch(() => { /* nothing stored */ }) }
/** Whether a part of the city could be loaded without a connection. */
export const reachable = (c: Crop) => navigator.onLine || tilesOf(c).every(t => { const u = tileName(...t); return !LIST[u] || kept.has(u) })
const have = async (url: string) => { const c = await shelf; try { return !LIST[url] || !!c && !!await c.match(keyOf(url)) } catch { return false } }, swaps: Promise<unknown>[] = []
/** Runs when everything urgent is here, one after another so that no frame has to take in two large pictures; without a connection it tries again later. */
let turn: Promise<unknown> = Promise.resolve(); function swap(f: () => Promise<void>) { swaps.push((async () => { await gate; for (let i = 0; i < 20; i++) try { const p = turn.then(f); turn = p.then(() => new Promise(r => setTimeout(r, 250)), () => { /* told below */ }); await p; return } catch { await lull() } })()) }
const lull = () => new Promise<void>(r => { setTimeout(r, 20000); addEventListener('online', () => r(), { once: true }) })
const late = async () => { for (let n = -1; n !== swaps.length;) { n = swaps.length; await Promise.all(swaps) } }
/** Once the game runs: lets go of the raw files, and fetches what is still missing for the rest of the city and for playing without a connection. */
export async function rest() {
  for (const u of first) pending.delete(u); await late(); pending.clear(); const c = await shelf; if (!c) return; const l = [...then], lane = async () => { for (let u; (u = l.shift());) for (let i = 0; i < 90 && !await have(u); i++) try { await get(u) } catch { await lull() /* no connection just now */ } }; await Promise.all([lane(), lane()])
}
/** Everything is stored that this graphics setting needs. */
export async function stored(half: boolean, lite: boolean, part: boolean): Promise<boolean> { const c = await shelf; if (!c) return false; try { const has = new Set((await c.keys()).map(k => k.url)), no = new Set(unused(half, lite, part)); return Object.keys(LIST).every(u => no.has(u) || has.has(new URL(keyOf(u), location.href).href)) } catch { return false } }
/** Drops stored files that a newer release has replaced. */
export async function tidy() { const c = await shelf; if (!c) return; try { const keep = new Set(Object.keys(LIST).map(u => new URL(keyOf(u), location.href).href)); for (const k of await c.keys()) if (!keep.has(k.url)) await c.delete(k) } catch { /* nothing to tidy */ } }
export const fetchBin = async (url: string) => unzip(await pull(url))
export async function unzip(b: Blob): Promise<ArrayBuffer> {
  const h = new Uint8Array(await b.slice(0, 2).arrayBuffer())
  if (h[0] !== 0x1f || h[1] !== 0x8b) return b.arrayBuffer() // already decoded by the server
  return new Response(b.stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()
}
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
/** Sends the workers home, after the last of the late pictures. */
export const dismiss = async () => { await late(); for (const c of crew) c.w.terminate(); crew.length = 0 }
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
/** The same as loadArray, but the game can begin with a tiny stand-in; the real one takes its place when everything more urgent is here. */
export async function lateArray(url: string, o: ArrayOpts, stand: string, size: number): Promise<THREE.DataArrayTexture> {
  if (await have(url)) return loadArray(url, o); const t = await loadArray(stand, { ...o, w: size, h: size, scale: 1 }), k = o.scale ?? 1, W = Math.round(o.w * k), H = Math.round(o.h * k)
  swap(async () => { const data = await cut(url, { w: o.w, h: o.h, layers: o.layers, cols: o.cols ?? 1, W, H }); t.dispose(); t.image = { data, width: W, height: H, depth: o.layers }; t.needsUpdate = true }); return t
}
/** And for a single picture: a small copy of it, or plain grey, until then. */
export async function lateTex(url: string, o: TexOpts = {}, stand?: string): Promise<THREE.Texture> {
  if (await have(url)) return loadTex(url, o); const t = stand ? await loadTex(stand, o) : texOf(new ImageData(new Uint8ClampedArray([150, 148, 142, 255]), 1, 1), o)
  swap(async () => { const b = await loadBitmap(url, o.w, o.part); t.dispose(); t.image = b; t.onUpdate = () => b.close(); t.needsUpdate = true }); return t
}
export interface TexOpts { srgb?: boolean; repeat?: boolean; aniso?: number; mip?: boolean; flip?: boolean; w?: number; part?: Part }
export async function loadTex(url: string, o: TexOpts = {}): Promise<THREE.Texture> { return texOf(await loadBitmap(url, o.w, o.part), o) }
export function texOf(b: ImageBitmap | ImageData, o: TexOpts = {}): THREE.Texture {
  const t = new THREE.Texture(b)
  t.flipY = false; t.colorSpace = o.srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace; t.anisotropy = o.aniso ?? 8
  t.wrapS = t.wrapT = o.repeat ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping
  t.generateMipmaps = o.mip !== false; t.minFilter = o.mip === false ? THREE.LinearFilter : THREE.LinearMipmapLinearFilter; t.needsUpdate = true
  t.onUpdate = () => { if ('close' in b) b.close() } // the graphics card has its own copy now
  return t
}
