// Asset loading: gz binaries (served raw by GitHub Pages) and image → texture helpers.
import * as THREE from 'three'
export const BASE = import.meta.env.BASE_URL
export type Progress = (label: string, frac: number) => void
let total = 0, done = 0
let onP: Progress = () => {}
export const setProgress = (f: Progress) => { onP = f }
const step = async <T>(label: string, p: Promise<T>): Promise<T> => { total++; const r = await p; done++; onP(label, done / Math.max(total, 1)); return r }
async function get(url: string): Promise<Response> {
  for (let i = 0; ; i++) {
    try { const r = await fetch(BASE + url); if (!r.ok) throw new Error(`${url}: HTTP ${r.status}`); return r }
    catch (e) { if (i >= 2) throw e; await new Promise(r => setTimeout(r, 500 * (i + 1))) }
  }
}
export function fetchBin(url: string): Promise<ArrayBuffer> {
  return step(url, (async () => {
    const buf = await (await get(url)).arrayBuffer(), h = new Uint8Array(buf, 0, 2)
    if (h[0] !== 0x1f || h[1] !== 0x8b) return buf // already decoded by the server
    return new Response(new Blob([buf]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()
  })())
}
export const fetchJson = async <T>(url: string): Promise<T> => JSON.parse(new TextDecoder().decode(await fetchBin(url))) as T
export const loadBitmap = (url: string): Promise<ImageBitmap> => step(url, (async () => createImageBitmap(await (await get(url)).blob(), { premultiplyAlpha: 'none', colorSpaceConversion: 'none' }))())
export function pixels(b: ImageBitmap, x = 0, y = 0, w = b.width, h = b.height, W = w, H = h): Uint8ClampedArray {
  const c = new OffscreenCanvas(W, H), g = c.getContext('2d', { willReadFrequently: true })!
  g.imageSmoothingQuality = 'high'; g.drawImage(b, x, y, w, h, 0, 0, W, H); return g.getImageData(0, 0, W, H).data
}
export interface ArrayOpts { w: number; h: number; layers: number; cols?: number; scale?: number; srgb?: boolean; aniso?: number }
/** Cuts a grid/strip image into a mip-mapped texture array. */
export async function loadArray(url: string, o: ArrayOpts): Promise<THREE.DataArrayTexture> {
  const b = await loadBitmap(url), k = o.scale ?? 1, W = Math.round(o.w * k), H = Math.round(o.h * k), cols = o.cols ?? 1
  const data = new Uint8Array(W * H * 4 * o.layers)
  for (let i = 0; i < o.layers; i++) data.set(pixels(b, (i % cols) * o.w, Math.floor(i / cols) * o.h, o.w, o.h, W, H), i * W * H * 4)
  b.close()
  const t = new THREE.DataArrayTexture(data, W, H, o.layers)
  t.format = THREE.RGBAFormat; t.type = THREE.UnsignedByteType; t.wrapS = t.wrapT = THREE.RepeatWrapping
  t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true
  t.colorSpace = o.srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace; t.anisotropy = o.aniso ?? 8; t.needsUpdate = true
  t.onUpdate = () => { (t.image as { data: Uint8Array | null }).data = null }
  return t
}
export async function loadTex(url: string, o: { srgb?: boolean; repeat?: boolean; aniso?: number; mip?: boolean; flip?: boolean } = {}): Promise<THREE.Texture> {
  const b = await loadBitmap(url), t = new THREE.Texture(b)
  t.flipY = false; t.colorSpace = o.srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace; t.anisotropy = o.aniso ?? 8
  t.wrapS = t.wrapT = o.repeat ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping
  t.generateMipmaps = o.mip !== false; t.minFilter = o.mip === false ? THREE.LinearFilter : THREE.LinearMipmapLinearFilter; t.needsUpdate = true
  return t
}
