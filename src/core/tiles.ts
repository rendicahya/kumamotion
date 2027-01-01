// The city cut into squares, for phones: which of them the part around the player needs, and how one is stored. tools/23-pack.mjs writes them, so nothing here may need the browser.
import GRID from '../data/grid.json' with { type: 'json' }
export { GRID }
/** Side of a square in metres, and how many pixels of each picture come to one metre. */ export const TILE = 512, FINE = { road: 1, land: .5, photo: .625 } as const
/** The part of the city that is held: its first column and row, its side, and the size of the whole grid. */
export interface Crop { i0: number; j0: number; M: number; N: number; NZ: number }
const clamp = (v: number, a: number, b: number) => v < a ? a : v > b ? b : v
/** The square of the grid around a point. */
export function crop(o: { x: number; z: number; size: number }, g: { x0: number; z0: number; nx: number; nz: number; s: number } = GRID): Crop {
  const N = g.nx, NZ = g.nz, M = Math.min(N, NZ, Math.round(o.size / g.s / 192) * 192), at = (c: number, max: number) => clamp(Math.round((c / g.s - M / 2) / 64) * 64, 0, max - M); return { i0: at(o.x - g.x0, N), j0: at(o.z - g.z0, NZ), M, N, NZ }
}
export const tileName = (i: number, j: number) => `tile/${i}-${j}.bin`
/** The squares a part of the city touches: their column and row. */
export function tilesOf(c: Crop): [number, number][] { const l: [number, number][] = []; for (let j = Math.floor(c.j0 / TILE); j * TILE < c.j0 + c.M; j++) for (let i = Math.floor(c.i0 / TILE); i * TILE < c.i0 + c.M; i++) l.push([i, j]); return l }
/** All others, those nearest to the middle of that part first. */
export function tilesBeyond(c: Crop): string[] {
  const own = new Set(tilesOf(c).map(t => tileName(...t))), x = (c.i0 + c.M / 2) / TILE - .5, y = (c.j0 + c.M / 2) / TILE - .5, l: [number, string][] = []; for (let j = 0; j * TILE < c.NZ; j++) for (let i = 0; i * TILE < c.N; i++) if (!own.has(tileName(i, j))) l.push([Math.hypot(i - x, j - y), tileName(i, j)]); return l.sort((a, b) => a[0] - b[0]).map(q => q[1])
}
/** Several files in one: how many, the length of each, then the files. */
export function bundle(l: Uint8Array[]): Uint8Array { const n = l.length, o = new Uint8Array(4 + 4 * n + l.reduce((a, b) => a + b.length, 0)), v = new DataView(o.buffer); v.setUint32(0, n, true); let p = 4 + 4 * n; l.forEach((b, i) => { v.setUint32(4 + 4 * i, b.length, true); o.set(b, p); p += b.length }); return o }
export async function unbundle(b: Blob): Promise<Blob[]> { const n = new DataView(await b.slice(0, 4).arrayBuffer()).getUint32(0, true), v = new DataView(await b.slice(4, 4 + 4 * n).arrayBuffer()), o: Blob[] = []; let p = 4 + 4 * n; for (let i = 0; i < n; i++) { const e = p + v.getUint32(4 * i, true); o.push(b.slice(p, e)); p = e } return o }
