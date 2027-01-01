// World data schema + spatial queries (terrain height, surface type, bridges).
import * as THREE from 'three'
import { fetchBin, loadBitmap, loadPixels, pull, unzip } from '../core/assets'
import { Path, clamp, pointInPoly } from '../core/mathx'
import { readGrid, readGround, readPatch, unpackWorld } from '../core/pack'
import { mosaic, type Part } from '../core/pixels'
import { FINE, TILE, crop, tileName, tilesOf, unbundle, type Crop } from '../core/tiles'
import { ZONES, meet, type Box } from './zones'
import type { Rail } from './rail'
export interface Edge { a: number; b: number; h: string; o: number; n: number; p: number[]; nl: number; cl: number; cr: number; sw: number; l: number; r: number; br: number; cv: number; d: number }
export interface Bridge { pts: [number, number, number][]; l: number; r: number; sw: number; foot: number; major: number; name: string }
export interface Prism { t: number; g: number; c: [number, number, number]; l: number[][] }
export interface Building { /** place in the full list, which its looks are drawn from */ i?: number; u: number; s: number; f: number; n: number; p: Prism[] }
export interface Signal { it: number; e: number; end: 0 | 1; d: number; t: [number, number]; l: number; big: number }
export interface Stop { n: string; en: string; ref?: string; p: [number, number] }
/** Height, water and roads of the whole city at 4 m; o: where in a cell its height was taken. */
interface Wide { h: Int16Array; wy: Int16Array; s: Uint8Array; n: number; m: number; o: number }
/** The ground of the loaded part, put together from its squares. */
interface Ground { h: Int16Array; wy: Int16Array; wide: Wide }
export interface WorldJson {
  x0: number; z0: number; x1: number; z1: number; nx: number; nz: number; s: number; live: [number, number, number, number][]; strs: string[]; nodes: [number, number][]; edges: Edge[]; bridges: Bridge[]
  arcades: { l: number[]; t: number; /** indoors: lowest and highest floor it covers */ y?: [number, number] }[]; arcLines: { n: string; p: number[]; l: number; r: number }[]
  inter: { c: [number, number]; r: number; /** scramble crossing */ s?: 1; /** its corners, where people wait */ k?: [number, number][] }[]; signals: Signal[]; curbs: number[][]; eline: number[][]
  marks: { cw: { c: [number, number]; t: [number, number]; w: number; d: number; s: number }[]; stop: number[][]; tomare: number[][]; dash: number[][]; center: number[][] }
  far: { t: number; g: number; l: number[] }[]; trees: [x: number, z: number, kind: number, scale: number, y?: number, yaw?: number][]
  props: { pole: number[][][]; lamp: number[][]; vend: number[][]; bus: number[][]; bike: number[][]; sign: number[][]; guard: number[][] }
  parked: number[][]; /** x, z, height of the bed, 1 on a bridge */ rail: { fuji: number[]; kiku: number[]; yard: number[][]; /** the two tracks of the JR Hohi line, one and the same outside the station */ hohi: number[][]; cross: { n?: string; p: [number, number] }[] }; tram: { e: number[]; w: number[]; be: number[]; bw: number[]; spur: [number[], number[]]; stops: Stop[] }; buildings: Building[]
}
interface BridgeRt extends Bridge { path: Path; ys: number[]; box: [number, number, number, number] }
/** Walkable floor above the terrain: a terrace, a stair or a footbridge. */
export interface Deck { l: number[]; y: (x: number, z: number) => number; box: [number, number, number, number] }
/** Everything east of this line belongs to a place far outside the city that is laid down beside it. */
export const AFAR = 5500, /** and here is the middle of the valley of Tsūjun Bridge */ VX = 7000
export interface Annex { x0: number; z0: number; x1: number; z1: number; n: number; /** heights and water in centimetres, one value per metre */ h: Int16Array; wy: Int16Array; /** how loud the water is there */ roar?: (x: number, z: number) => number; /** trees close by */ green?: (x: number, z: number) => number; /** within the walls of a house */ inside?: (x: number, z: number) => boolean }
export class World {
  annex: Annex | null = null
  /** bicycles and motorcycles in the parts of the city that are not loaded */ bikesAfar: [number, number][] = []; motosAfar: [number, number][] = []
  readonly decks: Deck[] = []; private over = new Map<number, { b: BridgeRt[]; d: Deck[] }>() // what spans each 16 m cell
  private span(box: Deck['box'], f: (c: { b: BridgeRt[]; d: Deck[] }) => void) { for (let i = Math.floor(box[0] / 16); i <= Math.floor(box[2] / 16); i++) for (let j = Math.floor(box[1] / 16); j <= Math.floor(box[3] / 16); j++) { const k = (i + 512) * 1024 + j + 512; let c = this.over.get(k); if (!c) this.over.set(k, c = { b: [], d: [] }); f(c) } }
  /** ground and water level in whole centimetres, one value per metre; water is 0 where it is dry */ readonly h: Int16Array; readonly wy: Int16Array; readonly paths: Path[]; readonly bridges: BridgeRt[]
  splat!: Uint8Array // carriageway sdf (R), road (G), tram bed (B)
  /** texels of it per metre */ private fine = 2; /** the half-size ground maps are in use */ get half() { return this.fine === 1 }
  splatBmp!: ImageBitmap
  /** the part that is loaded, on a phone; null: all of it */ readonly win: Box | null = null; /** corners of the whole city */ readonly full: { x0: number; z0: number; x1: number; z1: number }; /** height, water and roads of the whole city at 4 m, for what goes on beyond the loaded part */ private wide: Wide | null = null; /** the land between the roads and the view from the air, where they came in squares */ land?: ImageBitmap; photo?: ImageBitmap
  constructor(readonly j: WorldJson, height: ArrayBuffer | Ground, water?: ArrayBuffer, c?: Crop) {
    const n = j.nx, i0 = c?.i0 ?? 0, j0 = c?.j0 ?? 0, N = c?.N ?? n, NZ = c?.NZ ?? j.nz, wn = N >> 2, wm = NZ >> 2, ground = (b: ArrayBuffer, w: Int16Array | null) => { const o = new Int16Array(n * j.nz); readGround(b, (y, r) => { if (y >= j0 && y < j0 + j.nz) o.set(r.subarray(i0, i0 + n), (y - j0) * n); if (w && !(y & 3)) for (let x = 0, k = (y >> 2) * wn; x < N; x += 4) w[k++] = r[x] }); return o }, dec = (b: ArrayBuffer, w: Int16Array | null) => { const s = new Int16Array(b), o = new Int16Array(n * j.nz); for (let y = 0; y < NZ; y++) { const row = y >= j0 && y < j0 + j.nz ? (y - j0) * n - i0 : -1e9; if (row < -1e8 && (!w || y & 3)) continue; let v = 0; for (let x = 0; x < N; x++) { v = ((v + s[y * N + x]) << 16) >> 16; if (row > -1e8 && x >= i0 && x < i0 + n) o[row + x] = v; if (w && !(y & 3) && !(x & 3)) w[(y >> 2) * wn + (x >> 2)] = v } } return o }
    this.full = { x0: j.x0 - i0 * j.s, z0: j.z0 - j0 * j.s, x1: j.x0 + (N - i0) * j.s, z1: j.z0 + (NZ - j0) * j.s }; const whole = height instanceof ArrayBuffer; if (c) { this.win = [j.x0, j.z0, j.x1, j.z1]; this.wide = !whole ? height.wide : { h: new Int16Array(wn * wm), wy: new Int16Array(wn * wm), s: new Uint8Array(0), n: wn, m: wm, o: .125 } }
    this.h = whole ? ground(height, this.wide?.h ?? null) : height.h; this.wy = whole ? dec(water!, this.wide?.wy ?? null) : height.wy; this.paths = j.edges.map(e => new Path(e.p))
    this.bridges = j.bridges.map(b => { const f = b.pts.flatMap(p => [p[0], p[1]]), m = Math.max(b.l, b.r) + 1; const xs = b.pts.map(p => p[0]), zs = b.pts.map(p => p[1]); return { ...b, path: new Path(f), ys: b.pts.map(p => p[2]), box: [Math.min(...xs) - m, Math.min(...zs) - m, Math.max(...xs) + m, Math.max(...zs) + m] } }); for (const b of this.bridges) this.span(b.box, c => c.b.push(b))
  }
  /** which share of the ground maps to load */ part?: Part
  /** Loads the city, or only the square of it around a point. */
  static async load(half = false, sq?: { x: number; z: number; size: number }): Promise<World> {
    const A = half ? 'lite/splatA.webp' : 'data/splatA.webp', j = unpackWorld<WorldJson>(await fetchBin('data/world.bin')), c = sq && narrow(j, sq), part: Part | undefined = c && [c.i0 / c.N, c.j0 / c.NZ, j.nx / c.N, j.nz / c.NZ]
    j.props.bike = withMotos(j.props.bike)
    if (c && half) { const q = await squares(c), wd = new World(j, q.ground, undefined, c); wd.splatBmp = q.road; wd.splat = q.sdf; wd.land = q.land; wd.photo = q.photo; wd.fine = 1; thin(wd); return wd }
    const [h, w] = await Promise.all([fetchBin('data/height.bin'), fetchBin('data/water.bin')]), wd = new World(j, h, w, c), [s, px] = await Promise.all([loadBitmap(A, undefined, part), loadPixels(A, part)]); wd.splatBmp = s; wd.splat = px; wd.fine = half ? 1 : 2; wd.part = part
    if (wd.wide) { wd.wide.s = await loadPixels(A, undefined, half ? .25 : .125); thin(wd) } return wd
  }
  /** Whether a point lies in the loaded part, m metres from its edge. */
  here(x: number, z: number, m = 0) { if (x > AFAR) return !!this.annex; const b = this.win; return !b || x > b[0] + m && z > b[1] + m && x < b[2] - m && z < b[3] - m }
  /** Whether anything of a line does. */
  sees(p: ArrayLike<number>, m = 0, st = 2) { if (!this.win) return true; for (let i = 0; i < p.length; i += st) if (this.here(p[i], p[i + 1], -m)) return true; return false }
  /** Metres to the nearest edge of the loaded part behind which the city goes on. */
  rim(x: number, z: number) { if (x > AFAR) return 1e9; const b = this.win, f = this.full; return b ? Math.min(b[0] > f.x0 + 1 ? x - b[0] : 1e9, b[1] > f.z0 + 1 ? z - b[1] : 1e9, b[2] < f.x1 - 1 ? b[2] - x : 1e9, b[3] < f.z1 - 1 ? b[3] - z : 1e9) : 1e9 }
  /** Hand-laid footpaths (terraces, stairs, park paths) for the walking network, benches to sit on, and places where people stop. */
  readonly lanes: { p: number[]; half: number; join: boolean | 'street' ; /** the stairs up to the roof garden */ roof?: boolean; /** joined to the streets at its far end too */ both?: boolean; /** crowd weight */ w?: number; /** strolled on, but never part of a route */ aside?: boolean; /** indoors, on one of several storeys: height of each point */ y?: number[]}[] = []; readonly seats: [x: number, y: number, z: number, yaw: number][] = []; readonly posts: { /** a visitor of the lantern nights */ fest?: boolean; x: number; z: number; yaw: number; /** height, where storeys lie above it */ y?: number; /** on a chair */ sit?: boolean; /** sits on a picnic sheet, in spring only */ floor?: boolean }[] = [] /* people who keep a stall */; rails: Rail[] = []; readonly spots: { x: number; z: number; nx: number; nz: number; tram: boolean }[] = []
  /** Turns nobody makes, from one street into another: across a median or against a slip road. */ readonly noTurn: [number, number][] = []
  /** Pavements laid by hand along a mapped street, in place of the ones derived from its width; `ride`: a cycle path; `node`: where its ends connect, if not at those of the street. */ readonly foot = new Map<number, { p: number[]; half: number; w: number; ride?: true; node?: [number, number] }[]>()
  /** Bridges built by hand: the box they lie in and the height of the road, null beside it. */ readonly spans: { box: Box; y: (x: number, z: number) => number | null }[] = []
  /** Moving stairs: outline, height, metres per second along x and z. */ readonly belts: { l: number[]; y: (x: number, z: number) => number; vx: number; vz: number; /** a playground slide: down it goes, sitting, faster and faster; on a bent one the way to go depends on the place */ slide?: true | ((x: number, z: number) => [number, number]) }[] = []
  addDeck(l: number[], y: number | ((x: number, z: number) => number)) {
    const b: Deck['box'] = [1e9, 1e9, -1e9, -1e9]; for (let i = 0; i < l.length; i += 2) { b[0] = Math.min(b[0], l[i]); b[1] = Math.min(b[1], l[i + 1]); b[2] = Math.max(b[2], l[i]); b[3] = Math.max(b[3], l[i + 1]) }
    const d: Deck = { l, y: typeof y === 'number' ? () => y : y, box: b }; this.decks.push(d); this.span(b, c => c.d.push(d))
  }
  /** Inside the built-up area, m metres from its edge. */
  live(x: number, z: number, m = 0) { if (x > AFAR) { const q = this.annex; return !!q && x > q.x0 + m && z > q.z0 + m && x < q.x1 - m && z < q.z1 - m } return this.here(x, z, m) && this.city(x, z, m) }
  /** The same, loaded or not. */
  city(x: number, z: number, m = 0) { for (const [a, b, c, d] of this.j.live) if (x > a + m && z > b + m && x < c - m && z < d - m) return true; return false }
  /** Nearest point of the built-up area. */
  keepIn(p: { x: number; z: number }, m: number) { const Q = this.annex; if (Q && p.x > AFAR) { p.x = clamp(p.x, Q.x0 + m, Q.x1 - m); p.z = clamp(p.z, Q.z0 + m, Q.z1 - m); return } if (this.live(p.x, p.z, m)) return; let bd = 1e9, bx = p.x, bz = p.z; const W = this.win ?? [-1e9, -1e9, 1e9, 1e9]; for (const r of this.j.live) { const a = Math.max(r[0], W[0]), b = Math.max(r[1], W[1]), c = Math.min(r[2], W[2]), d = Math.min(r[3], W[3]); if (c - a < 2 * m || d - b < 2 * m) continue; const x = clamp(p.x, a + m, c - m), z = clamp(p.z, b + m, d - m), D = Math.hypot(x - p.x, z - p.z); if (D < bd) { bd = D; bx = x; bz = z } } p.x = bx; p.z = bz }
  /** Kerbside kept free of hedges and guard pipes, where walkers keep to a narrow line: x, z, radius. */ readonly bare: [number, number, number][] = []
  /** Ceilings low enough to get between the camera and the player. */ readonly ceilings: { l: number[]; y: number }[] = []
  /** Evens out what a vanished building left behind in the survey of the ground. */
  level(x0: number, z0: number, x1: number, z1: number, lo: number, hi: number) { const { nx, nz, s } = this.j, a = Math.max(0, Math.floor((x0 - this.j.x0) / s)), b = Math.min(nx - 1, Math.floor((x1 - this.j.x0) / s)), c = Math.max(0, Math.floor((z0 - this.j.z0) / s)), d = Math.min(nz - 1, Math.floor((z1 - this.j.z0) / s)); for (let j = c; j <= d; j++) for (let i = a; i <= b; i++) { const k = j * nx + i; this.h[k] = Math.min(hi * 100, Math.max(lo * 100, this.h[k])) } }
  /** The survey of the ground with the roads that cross rivers laid over it: what the light of street lamps falls on. */
  topped(): Int16Array<ArrayBuffer> {
    const o = this.h.slice(), { nx, nz, s, x0, z0 } = this.j, over = (b: Box, y: (x: number, z: number) => number | null) => { for (let j = Math.max(0, Math.floor((b[1] - z0) / s)); j <= Math.min(nz - 1, (b[3] - z0) / s); j++) for (let i = Math.max(0, Math.floor((b[0] - x0) / s)); i <= Math.min(nx - 1, (b[2] - x0) / s); i++) { const v = y(x0 + (i + .5) * s, z0 + (j + .5) * s), k = j * nx + i; if (v !== null && v * 100 > o[k] + 250) o[k] = Math.round(v * 100) } }
    for (const b of this.bridges) if (!b.foot && b.l > 0) over(b.box, (x, z) => { const { d, s } = b.path.nearest(x, z); if (d > Math.max(b.l, b.r)) return null; const i = b.path.seg(s), q = b.path.at(s), e = (x - q[0]) * q[3] - (z - q[1]) * q[2], t = (s - b.path.acc[i]) / (b.path.acc[i + 1] - b.path.acc[i] || 1); return e > b.l || e < -b.r ? null : b.ys[i] + (b.ys[i + 1] - b.ys[i]) * t })
    for (const p of this.spans) over(p.box, p.y); return o
  }
  heightAt(x: number, z: number): number {
    if (x > AFAR) { const q = this.annex; if (!q) return 0; const n = q.n, A = q.h, a = clamp(x - q.x0, 0, n - 1.001), b = clamp(z - q.z0, 0, n - 1.001), i = a | 0, j = b | 0, u = a - i, v = b - j, k = j * n + i; return ((A[k] * (1 - u) + A[k + 1] * u) * (1 - v) + (A[k + n] * (1 - u) + A[k + n + 1] * u) * v) / 100 }
    const far = this.wide && !this.here(x, z), { x0, z0 } = far ? this.full : this.j, A = far ? this.wide!.h : this.h, n = far ? this.wide!.n : this.j.nx, nz = far ? this.wide!.m : this.j.nz, s = this.j.s * (far ? 4 : 1), o = far ? this.wide!.o : .5, fx = clamp((x - x0) / s - o, 0, n - 1.001), fz = clamp((z - z0) / s - o, 0, nz - 1.001), i = fx | 0, j = fz | 0, u = fx - i, v = fz - j, k = j * n + i
    return ((A[k] * (1 - u) + A[k + 1] * u) * (1 - v) + (A[k + n] * (1 - u) + A[k + n + 1] * u) * v) / 100
  }
  /** Water surface height or null when dry. */
  waterAt(x: number, z: number): number | null { if (x > AFAR) { const q = this.annex, i = q ? Math.round(x - q.x0) : -1, j = q ? Math.round(z - q.z0) : -1; if (!q || i < 0 || j < 0 || i >= q.n || j >= q.n) return null; const v = q.wy[j * q.n + i]; return v ? v / 100 : null } if (this.wide && !this.here(x, z)) { const { n, m, wy } = this.wide, F = this.full, i = Math.floor((x - F.x0) / this.j.s / 4), k = Math.floor((z - F.z0) / this.j.s / 4), v = i < 0 || k < 0 || i >= n || k >= m ? 0 : wy[k * n + i]; return v === 0 ? null : v / 100 } const { nx: n, nz, s, x0, z0 } = this.j, i = Math.floor((x - x0) / s), j = Math.floor((z - z0) / s); if (i < 0 || j < 0 || i >= n || j >= nz) return null; const v = this.wy[j * n + i]; return v === 0 ? null : v / 100 }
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
    if (x > AFAR) return -6
    const J = this.j; if (this.wide?.s.length && !this.here(x, z)) { const { n, m, s } = this.wide, F = this.full; return (s[(clamp(Math.floor((z - F.z0) / J.s / 4), 0, m - 1) * n + clamp(Math.floor((x - F.x0) / J.s / 4), 0, n - 1)) * 3 + c] - 127.5) / 127.5 * 6 }
    if (this.fine === 1) { const A = this.splat, m = J.nx, fx = clamp((x - J.x0) / J.s - .5, 0, m - 1.001), fz = clamp((z - J.z0) / J.s - .5, 0, J.nz - 1.001), i = fx | 0, j = fz | 0, u = fx - i, v = fz - j, k = (j * m + i) * 3 + c, d = m * 3; return (((A[k] * (1 - u) + A[k + 3] * u) * (1 - v) + (A[k + d] * (1 - u) + A[k + d + 3] * u) * v) - 127.5) / 127.5 * 6 }
    const m = J.nx * 2, i = clamp(Math.floor((x - J.x0) / J.s * 2), 0, m - 1), j = clamp(Math.floor((z - J.z0) / J.s * 2), 0, J.nz * 2 - 1); return (this.splat[(j * m + i) * 3 + c] - 127.5) / 127.5 * 6 }
  /** Metres inside (+) / outside (−) the carriageway, clamped to ±6. */
  carriage(x: number, z: number) { return this.sdf(0, x, z) }
  road(x: number, z: number) { return this.sdf(1, x, z) }
  tramBed(x: number, z: number) { return this.sdf(2, x, z) }
  inArcade(x: number, z: number, y?: number): boolean { return this.j.arcades.some(a => (!a.y || y !== undefined && y > a.y[0] - .5 && y < a.y[1] + 3) && pointInPoly(x, z, a.l)) }
  str(i: number) { return i >= 0 ? this.j.strs[i] : '' }
}
/** What the fourth value of a bicycle stand says when a motorcycle stands there. */
export const MOTO = 2
/** Puts a motorcycle at the end of some rows of bicycles, in place of those it leaves no room for. The same ones every time, whichever part of the city is loaded. */
export function withMotos(bikes: number[][]): number[][] {
  const cells = new Map<string, number[][]>(), at = (x: number, z: number) => Math.floor(x / 2) + ',' + Math.floor(z / 2), gone = new Set<number[]>(); for (const b of bikes) { const k = at(b[0], b[1]), c = cells.get(k); if (c) c.push(b); else cells.set(k, [b]) }
  const near = (b: number[], r: number) => { const o: number[][] = []; for (const i of [-2, 0, 2]) for (const k of [-2, 0, 2]) for (const q of cells.get(at(b[0] + i, b[1] + k)) ?? []) if (q !== b && Math.hypot(q[0] - b[0], q[1] - b[1]) < r) o.push(q); return o }
  return bikes.map(b => { const h = Math.abs(Math.round(b[0] * 10) * 73856093 ^ Math.round(b[1] * 10) * 19349663) % 8; if (h || gone.has(b)) return b; const l = near(b, 1); if (l.length > 1 || l.some(q => gone.has(q) || q[3] === MOTO)) return b; for (const q of near(b, .8)) gone.add(q); return [b[0], b[1], b[2], MOTO] }).filter(b => !gone.has(b))
}
/** Narrows the description of the world to a square around a point. */
function narrow(j: WorldJson, o: { x: number; z: number; size: number }): Crop { const c = crop(o, j); j.x0 += c.i0 * j.s; j.z0 += c.j0 * j.s; j.x1 = j.x0 + c.M * j.s; j.z1 = j.z0 + c.M * j.s; j.nx = j.nz = c.M; return c }
/** Fetches the squares around the player and lays them side by side. */
async function squares(c: Crop): Promise<{ ground: Ground; road: ImageBitmap; sdf: Uint8Array; land: ImageBitmap; photo: ImageBitmap }> {
  const M = c.M, T = tilesOf(c), [all, ...own] = await Promise.all(['tile/rough.bin', ...T.map(t => tileName(...t))].map(async u => unbundle(await pull(u)))), steps = (b: ArrayBuffer, n: number) => { const s = new Int16Array(b); for (let i = 0; i < s.length; i++) if (i % n) s[i] += s[i - 1]; return s }
  const r = readGrid(await unzip(all[0])), { n, m } = r, s3 = readGrid(await unzip(all[2])).h, s = new Uint8Array(n * m * 3); for (let k = 0; k < n * m; k++) for (let q = 0; q < 3; q++) s[k * 3 + q] = clamp(s3[q * n * m + k], 0, 255)
  const wide: Wide = { h: r.h, wy: steps(await unzip(all[1]), n), s, n, m, o: .5 }, h = new Int16Array(M * M), wy = new Int16Array(M * M)
  for (let k = 0; k < T.length; k++) { const X = T[k][0] * TILE, Y = T[k][1] * TILE, w = Math.min(TILE, c.N - X), a = Math.max(0, c.i0 - X), e = Math.min(w, c.i0 + M - X), put = (o: Int16Array, y: number, l: Int16Array) => { const q = Y + y - c.j0; if (q >= 0 && q < M) o.set(l.subarray(a, e), q * M + X + a - c.i0) }; readPatch(await unzip(own[k][0]), { c: r.h, n, m, x: X, y: Y }, (y, l) => put(h, y, l)); const W = steps(await unzip(own[k][1]), w); for (let y = 0; y * w < W.length; y++) put(wy, y, W.subarray(y * w, y * w + w)) }
  const lay = (i: number, k: number, rgb = false) => mosaic(T.map((t, q) => ({ b: own[q][i], x: (t[0] * TILE - c.i0) * k, y: (t[1] * TILE - c.j0) * k })), M * k, rgb), road = await lay(2, FINE.road, true), land = await lay(3, FINE.land), photo = await lay(4, FINE.photo)
  return { ground: { h, wy, wide }, road: road.pic, sdf: road.rgb, land: land.pic, photo: photo.pic }
}
/** Drops what stands outside the loaded part; the houses just beyond it stay as plain blocks. Streets and junctions keep their numbers. */
function thin(w: World): void {
  const away = (moto: boolean) => w.j.props.bike.filter(q => (q[3] === MOTO) === moto && !w.here(q[0], q[1], -20)).map(([x, z]): [number, number] => [x, z]); w.bikesAfar = away(false); w.motosAfar = away(true)
  const J = w.j, z = Object.values(ZONES).filter(b => meet(b, w.win!)), kept = (x: number, y: number) => w.here(x, y) || z.some(b => x > b[0] && y > b[1] && x < b[2] && y < b[3]), REACH = 560
  const near: Building[] = [], far = J.far.filter(f => w.here(f.l[0] / 10, f.l[1] / 10, -900)); J.buildings.forEach((b, i) => { b.i = i; const l = b.p[0].l[0], x = l[0] / 100, y = l[1] / 100; if (kept(x, y)) near.push(b); else if (w.here(x, y, -REACH)) for (const p of b.p) far.push({ t: p.t, g: p.g, l: p.l[0].filter((_, k) => k % 4 < 2).map(v => v / 10) }) }); J.buildings = near; J.far = far
  const pt = (m: number) => (q: readonly [number, number, ...unknown[]] | number[]) => w.here(q[0], q[1], -m), ln = (l: number[]) => w.sees(l, 30), P = J.props; J.trees = J.trees.filter(pt(240)); J.curbs = J.curbs.filter(ln); J.eline = J.eline.filter(ln); J.parked = J.parked.filter(pt(20)); for (const k of ['stop', 'tomare', 'dash', 'center'] as const) J.marks[k] = J.marks[k].filter(ln); J.marks.cw = J.marks.cw.filter(c => w.here(c.c[0], c.c[1], -40))
  P.pole = P.pole.map(l => l.filter(pt(60))).filter(l => l.length); for (const k of ['lamp', 'vend', 'bus', 'bike', 'sign', 'guard'] as const) P[k] = P[k].filter(pt(20))
}
