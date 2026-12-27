// World data schema + spatial queries (terrain height, surface type, bridges).
import * as THREE from 'three'
import { fetchBin, fetchJson, loadBitmap, loadPixels } from '../core/assets'
import { Path, clamp, pointInPoly } from '../core/mathx'
import type { Rail } from './rail'
export interface Edge { a: number; b: number; h: string; o: number; n: number; p: number[]; nl: number; cl: number; cr: number; sw: number; l: number; r: number; br: number; cv: number; d: number }
export interface Bridge { pts: [number, number, number][]; l: number; r: number; sw: number; foot: number; major: number; name: string }
export interface Prism { t: number; g: number; c: [number, number, number]; l: number[][] }
export interface Building { u: number; s: number; f: number; n: number; p: Prism[] }
export interface Signal { it: number; e: number; end: 0 | 1; d: number; t: [number, number]; l: number; big: number }
export interface Stop { n: string; en: string; ref?: string; p: [number, number] }
export interface WorldJson {
  x0: number; z0: number; x1: number; z1: number; nx: number; nz: number; s: number; live: [number, number, number, number][]; strs: string[]; nodes: [number, number][]; edges: Edge[]; bridges: Bridge[]
  arcades: { l: number[]; t: number }[]; arcLines: { n: string; p: number[]; l: number; r: number }[]
  inter: { c: [number, number]; r: number; /** scramble crossing */ s?: 1; /** its corners, where people wait */ k?: [number, number][] }[]; signals: Signal[]; curbs: number[][]; eline: number[][]
  marks: { cw: { c: [number, number]; t: [number, number]; w: number; d: number; s: number }[]; stop: number[][]; tomare: number[][]; dash: number[][]; center: number[][] }
  far: { t: number; g: number; l: number[] }[]; trees: [x: number, z: number, kind: number, scale: number, y?: number, yaw?: number][]
  props: { pole: number[][][]; lamp: number[][]; vend: number[][]; bus: number[][]; bike: number[][]; sign: number[][]; guard: number[][] }
  parked: number[][]; /** x, z, height of the bed, 1 on a bridge */ rail: { fuji: number[]; kiku: number[]; yard: number[][]; cross: { n?: string; p: [number, number] }[] }; tram: { e: number[]; w: number[]; be: number[]; bw: number[]; spur: [number[], number[]]; stops: Stop[] }; buildings: Building[]
}
interface BridgeRt extends Bridge { path: Path; ys: number[]; box: [number, number, number, number] }
/** Walkable floor above the terrain: a terrace, a stair or a footbridge. */
export interface Deck { l: number[]; y: (x: number, z: number) => number; box: [number, number, number, number] }
export class World {
  readonly decks: Deck[] = []; private over = new Map<number, { b: BridgeRt[]; d: Deck[] }>() // what spans each 16 m cell
  private span(box: Deck['box'], f: (c: { b: BridgeRt[]; d: Deck[] }) => void) { for (let i = Math.floor(box[0] / 16); i <= Math.floor(box[2] / 16); i++) for (let j = Math.floor(box[1] / 16); j <= Math.floor(box[3] / 16); j++) { const k = (i + 512) * 1024 + j + 512; let c = this.over.get(k); if (!c) this.over.set(k, c = { b: [], d: [] }); f(c) } }
  /** ground and water level in whole centimetres, one value per metre; water is 0 where it is dry */ readonly h: Int16Array; readonly wy: Int16Array; readonly paths: Path[]; readonly bridges: BridgeRt[]
  splat!: Uint8Array // carriageway sdf (R), road (G), tram bed (B)
  /** texels of it per metre */ private fine = 2
  splatBmp!: ImageBitmap
  constructor(readonly j: WorldJson, height: ArrayBuffer, water: ArrayBuffer) {
    const n = j.nx, dec = (b: ArrayBuffer) => { const s = new Int16Array(b), o = new Int16Array(n * j.nz); for (let y = 0; y < j.nz; y++) { let v = 0; for (let x = 0; x < n; x++) { v = ((v + s[y * n + x]) << 16) >> 16; o[y * n + x] = v } } return o }
    this.h = dec(height); this.wy = dec(water); this.paths = j.edges.map(e => new Path(e.p))
    this.bridges = j.bridges.map(b => { const f = b.pts.flatMap(p => [p[0], p[1]]), m = Math.max(b.l, b.r) + 1; const xs = b.pts.map(p => p[0]), zs = b.pts.map(p => p[1]); return { ...b, path: new Path(f), ys: b.pts.map(p => p[2]), box: [Math.min(...xs) - m, Math.min(...zs) - m, Math.max(...xs) + m, Math.max(...zs) + m] } }); for (const b of this.bridges) this.span(b.box, c => c.b.push(b))
  }
  static async load(half = false): Promise<World> {
    const [j, h, w, s, px] = await Promise.all([fetchJson<WorldJson>('data/world.bin'), fetchBin('data/height.bin'), fetchBin('data/water.bin'), loadBitmap(half ? 'lite/splatA.webp' : 'data/splatA.webp'), loadPixels(half ? 'lite/splatA.webp' : 'data/splatA.webp')])
    const wd = new World(j, h, w); wd.splatBmp = s; wd.splat = px; wd.fine = half ? 1 : 2; return wd
  }
  /** Hand-laid footpaths (terraces, stairs, park paths) for the walking network, benches to sit on, and places where people stop. */
  readonly lanes: { p: number[]; half: number; join: boolean | 'street' ; /** crowd weight */ w?: number}[] = []; readonly seats: [x: number, y: number, z: number, yaw: number][] = []; readonly posts: { x: number; z: number; yaw: number; /** sits on a picnic sheet, in spring only */ floor?: boolean }[] = [] /* people who keep a stall */; rails: Rail[] = []; readonly spots: { x: number; z: number; nx: number; nz: number; tram: boolean }[] = []
  addDeck(l: number[], y: number | ((x: number, z: number) => number)) {
    const b: Deck['box'] = [1e9, 1e9, -1e9, -1e9]; for (let i = 0; i < l.length; i += 2) { b[0] = Math.min(b[0], l[i]); b[1] = Math.min(b[1], l[i + 1]); b[2] = Math.max(b[2], l[i]); b[3] = Math.max(b[3], l[i + 1]) }
    const d: Deck = { l, y: typeof y === 'number' ? () => y : y, box: b }; this.decks.push(d); this.span(b, c => c.d.push(d))
  }
  /** Inside the built-up area, m metres from its edge. */
  live(x: number, z: number, m = 0) { for (const [a, b, c, d] of this.j.live) if (x > a + m && z > b + m && x < c - m && z < d - m) return true; return false }
  /** Nearest point of the built-up area. */
  keepIn(p: { x: number; z: number }, m: number) { if (this.live(p.x, p.z, m)) return; let bd = 1e9, bx = p.x, bz = p.z; for (const [a, b, c, d] of this.j.live) { const x = clamp(p.x, a + m, c - m), z = clamp(p.z, b + m, d - m), D = Math.hypot(x - p.x, z - p.z); if (D < bd) { bd = D; bx = x; bz = z } } p.x = bx; p.z = bz }
  private grid(A: Int16Array, x: number, z: number): number {
    const { nx: n, nz, s, x0, z0 } = this.j, fx = clamp((x - x0) / s - .5, 0, n - 1.001), fz = clamp((z - z0) / s - .5, 0, nz - 1.001), i = fx | 0, j = fz | 0, u = fx - i, v = fz - j, k = j * n + i
    return ((A[k] * (1 - u) + A[k + 1] * u) * (1 - v) + (A[k + n] * (1 - u) + A[k + n + 1] * u) * v) / 100
  }
  heightAt(x: number, z: number): number { return this.grid(this.h, x, z) }
  /** Water surface height or null when dry. */
  waterAt(x: number, z: number): number | null { const { nx: n, nz, s, x0, z0 } = this.j, i = Math.floor((x - x0) / s), j = Math.floor((z - z0) / s); if (i < 0 || j < 0 || i >= n || j >= nz) return null; const v = this.wy[j * n + i]; return v === 0 ? null : v / 100 }
  /** Walkable/drivable height; bridge decks win when the query is above (or not far below) them. */
  groundAt(x: number, z: number, y = 1e9): number {
    let g = this.heightAt(x, z); const o = this.over.get((Math.floor(x / 16) + 512) * 1024 + Math.floor(z / 16) + 512); if (!o) return g
    for (const b of o.b) {
      if (x < b.box[0] || z < b.box[1] || x > b.box[2] || z > b.box[3]) continue
      const { d, s } = b.path.nearest(x, z); if (d > Math.max(b.l, b.r)) continue
      if (s <= .01 || s >= b.path.length - .01) continue
      const o = b.path.at(s), side = (x - o[0]) * o[3] - (z - o[1]) * o[2]; if (side > b.l || side < -b.r) continue
      const i = b.path.seg(s), t = (s - b.path.acc[i]) / (b.path.acc[i + 1] - b.path.acc[i] || 1), dy = b.ys[i] + (b.ys[i + 1] - b.ys[i]) * t
      if (y > dy - 1.6) g = Math.max(g, dy)
    }
    for (const d of o.d) { const b = d.box; if (x < b[0] || z < b[1] || x > b[2] || z > b[3] || !pointInPoly(x, z, d.l)) continue; const dy = d.y(x, z); if (y > dy - .9) g = Math.max(g, dy) }
    return g
  }
  normalAt(x: number, z: number, out = new THREE.Vector3(), y = 1e9): THREE.Vector3 { const e = .8; return out.set(this.groundAt(x - e, z, y) - this.groundAt(x + e, z, y), 2 * e, this.groundAt(x, z - e, y) - this.groundAt(x, z + e, y)).normalize() }
  private sdf(c: number, x: number, z: number): number {
    const J = this.j; if (this.fine === 1) { const A = this.splat, m = J.nx, fx = clamp((x - J.x0) / J.s - .5, 0, m - 1.001), fz = clamp((z - J.z0) / J.s - .5, 0, J.nz - 1.001), i = fx | 0, j = fz | 0, u = fx - i, v = fz - j, k = (j * m + i) * 3 + c, d = m * 3; return (((A[k] * (1 - u) + A[k + 3] * u) * (1 - v) + (A[k + d] * (1 - u) + A[k + d + 3] * u) * v) - 127.5) / 127.5 * 6 }
    const m = J.nx * 2, i = clamp(Math.floor((x - J.x0) / J.s * 2), 0, m - 1), j = clamp(Math.floor((z - J.z0) / J.s * 2), 0, J.nz * 2 - 1); return (this.splat[(j * m + i) * 3 + c] - 127.5) / 127.5 * 6 }
  /** Metres inside (+) / outside (−) the carriageway, clamped to ±6. */
  carriage(x: number, z: number) { return this.sdf(0, x, z) }
  road(x: number, z: number) { return this.sdf(1, x, z) }
  tramBed(x: number, z: number) { return this.sdf(2, x, z) }
  inArcade(x: number, z: number): boolean { return this.j.arcades.some(a => pointInPoly(x, z, a.l)) }
  str(i: number) { return i >= 0 ? this.j.strs[i] : '' }
}
