// What stands between a house and the street in Kumamoto: block walls, clipped hedges, aluminium fences, gateposts, pot plants, gas bottles, garden trees.
import * as THREE from 'three'
import { rng } from '../core/mathx'
import { onApproach } from '../gfx/range'
import { lean } from '../gfx/release'
import { Geo, L, meshOf, type RGB } from '../gfx/solid'
import type { CityMaterials, Front } from './buildings'
import type { Collider } from './collide'
import type { World } from './data'
type P3 = [number, number, number]
const CELL = 96
export function buildYards(w: World, col: Collider, mats: CityMaterials, fronts: Front[]): THREE.Group {
  const group = new THREE.Group(), R = rng(4711), cells = new Map<string, { x: number; z: number; f: ((g: Geo) => void)[] }>(); group.name = 'yards'
  /** Notes down what has to be drawn here; the geometry itself is made when somebody comes by. */
  const at = (x: number, z: number, f: (g: Geo) => void) => { const i = Math.floor(x / CELL), j = Math.floor(z / CELL), k = `${i},${j}`; let c = cells.get(k); if (!c) cells.set(k, c = { x: (i + .5) * CELL, z: (j + .5) * CELL, f: [] }); c.f.push(f) }
  const pick = <T,>(a: readonly T[], r = R) => a[(r() * a.length) | 0], seed = () => R() * 4294967296
  // places that must stay open: footpaths, service lanes, hand-laid lanes, parked cars
  const busy = new Map<number, number[]>(), key = (x: number, z: number) => Math.floor((x + 3000) / 4) * 4096 + Math.floor((z + 3000) / 4), mark = (x: number, z: number, r: number) => { const k = key(x, z), a = busy.get(k); if (a) a.push(x, z, r); else busy.set(k, [x, z, r]) }
  const clear = (x: number, z: number, m = 0) => { for (let i = -4; i <= 4; i += 4) for (let j = -4; j <= 4; j += 4) { const a = busy.get(key(x + i, z + j)); if (a) for (let k = 0; k < a.length; k += 3) if (Math.hypot(a[k] - x, a[k + 1] - z) < a[k + 2] + m) return false } return true }
  w.j.edges.forEach((e, i) => { if (!w.sees(e.p, 30)) return; const p = w.paths[i], drv = !/foot|ped|service|step|path/.test(e.h); if (w.str(e.n) === '子飼商店街') { for (let s = 0; s <= p.length; s += .8) { const q = p.at(s); mark(q[0], q[1], 2.7) } return } if (drv && e.sw > 1) { for (const o of [e.cl + e.sw * .52, -e.cr - e.sw * .52]) for (let s = 0; s <= p.length; s += .8) { const q = p.smoothAt(s, 2); mark(q[0] + q[3] * o, q[1] - q[2] * o, .85) } return } if (drv) { for (const o of [Math.max(.8, e.cl - .75), -Math.max(.8, e.cr - .75)]) for (let s = 0; s <= p.length; s += .7) { const q = p.smoothAt(s, 2); mark(q[0] + q[3] * o, q[1] - q[2] * o, Math.min(s, p.length - s) < 6 ? 1.05 : .6) /* corners are cut on foot */ } return } const r = e.h === 'service' ? 2 : 1.35; for (let s = 0; s <= p.length; s += .8) { const o = p.at(s); mark(o[0], o[1], r) } })
  for (const l of w.lanes) for (let i = 0; i + 3 < l.p.length; i += 2) { const d = Math.hypot(l.p[i + 2] - l.p[i], l.p[i + 3] - l.p[i + 1]); for (let s = 0; s <= d; s += .8) mark(l.p[i] + (l.p[i + 2] - l.p[i]) * s / d, l.p[i + 1] + (l.p[i + 3] - l.p[i + 1]) * s / d, l.half + 1) }
  for (const [x, z, r] of w.j.parked) for (const o of [-1.5, 0, 1.5]) mark(x + Math.sin(r) * o, z + Math.cos(r) * o, 1.35)
  for (const s of w.spots) mark(s.x, s.z, 1.5); for (const [x, z] of w.j.props.bike) mark(x, z, 1); for (const [x, z] of w.j.props.vend) mark(x, z, 1.4)
  const ok = (x: number, z: number) => { const r = w.road(x, z); return r < -.1 && clear(x, z) && w.live(x, z, 4) && w.waterAt(x, z) === null && col.free(x, z, .3, w.heightAt(x, z), 1.4) }
  /** The ground line of a boundary from A to B, in short steps. */
  const line = (ax: number, az: number, bx: number, bz: number, nx: number, nz: number) => {
    const len = Math.hypot(bx - ax, bz - az), n = Math.max(1, Math.round(len / 1.2)), P = (k: number, o: number, y: number): P3 => { const u = k / n; return [ax + (bx - ax) * u + nx * o, y, az + (bz - az) * u + nz * o] }
    return { len, n, P, base: Array.from({ length: n + 1 }, (_, k) => { const p = P(k, 0, 0); return w.heightAt(p[0], p[2]) }) }
  }
  const draw = (g: Geo, ax: number, az: number, bx: number, bz: number, kind: number, tone: RGB, H: number, nx: number, nz: number, sd: number) => {
    const { len, n, P, base } = line(ax, az, bx, bz, nx, nz), R = rng(sd), t = kind === 1 ? .28 : .06, hi = Math.max(...base), flat = hi - Math.min(...base) < .35
    const strip = (o: number, y0: (k: number) => number, y1: (k: number) => number, c: RGB, lay: number) => { for (let k = 0; k < n; k++) { const u0 = len * k / n, u1 = len * (k + 1) / n, a0 = y0(k), a1 = y0(k + 1), b0 = y1(k), b1 = y1(k + 1); g.quad(P(k + 1, o, a1), P(k, o, a0), P(k, o, b0), P(k + 1, o, b1), c, lay, [-u1, a0, -u0, b0]); g.quad(P(k, -o, a0), P(k + 1, -o, a1), P(k + 1, -o, b1), P(k, -o, b0), c, lay, [u0, a0, u1, b0]); g.quad(P(k + 1, o, b1), P(k, o, b0), P(k, -o, b0), P(k + 1, -o, b1), c, lay) } for (const k of [0, n]) { const s = k ? 1 : -1, q = [P(k, s * o, y0(k)), P(k, -s * o, y0(k)), P(k, -s * o, y1(k)), P(k, s * o, y1(k))]; g.quad(q[0], q[1], q[2], q[3], c, lay); g.quad(q[1], q[0], q[3], q[2], c, lay) } }
    const gy = (k: number) => base[k] - .15, top = (k: number) => (flat ? hi : base[k]) + H
    if (kind === 0) { strip(t, gy, top, tone, L.block); strip(t + .02, top, k => top(k) + .05, [tone[0] * 1.06, tone[1] * 1.06, tone[2] * 1.06], L.concrete) }
    else if (kind === 1) { strip(.09, gy, k => base[k] + .18, [.56, .55, .52], L.concrete); const j = Array.from({ length: n + 1 }, () => (R() - .5) * .1); strip(t, k => base[k] + .16, k => base[k] + H + j[k], tone, L.hedge) }
    else if (kind === 2) { const b = (k: number) => (flat ? hi : base[k]) + .42; strip(t, gy, b, [.63, .62, .59], L.block); for (const y of [.12, H - .5]) strip(.012, k => b(k) + y, k => b(k) + y + .04, tone, L.metal); const m = Math.round(len / .14); for (let i = 0; i <= m; i++) { const u = i / m * n, k = Math.min(n - 1, Math.floor(u)), y = b(k) + (b(k + 1) - b(k)) * (u - k), p = P(u, 0, y + .04), dx = (bx - ax) / len * .012, dz = (bz - az) / len * .012; const q: P3[] = [[p[0] - dx, p[1], p[2] - dz], [p[0] + dx, p[1], p[2] + dz], [p[0] + dx, p[1] + H - .44, p[2] + dz], [p[0] - dx, p[1] + H - .44, p[2] - dz]]; g.quad(q[0], q[1], q[2], q[3], tone, L.metal); g.quad(q[1], q[0], q[3], q[2], tone, L.metal) } }
    else { strip(t + .02, gy, top, tone, L.concrete); strip(t + .06, top, k => top(k) + .09, [.3, .31, .34], L.tile) }
  }
  /** One straight run of boundary from A to B, following the ground. */
  const run = (ax: number, az: number, bx: number, bz: number, kind: number, tone: RGB, H: number, nx: number, nz: number) => {
    const { n, P, base } = line(ax, az, bx, bz, nx, nz); for (let k = 0; k < n; k += 2) { const p = P(k, 0, 0), q = P(Math.min(n, k + 2), 0, 0); col.addSeg({ ax: p[0], az: p[2], bx: q[0], bz: q[2], y0: base[k] - 1, y1: base[k] + H }) }
    later(seed(), ax, az, bx, bz, kind, tone, H, nx, nz)
  }
  const later = (sd: number, ax: number, az: number, bx: number, bz: number, kind: number, tone: RGB, H: number, nx: number, nz: number) => at(ax, az, g => draw(g, ax, az, bx, bz, kind, tone, H, nx, nz, sd))
  const post = (x: number, z: number, r: number, H: number, c: RGB, lay: number, box: boolean) => { const y = w.heightAt(x, z), sd = seed(); at(x, z, g => { const R = rng(sd); g.box(x, y - .2, z, .15, H + .35, .15, r, c, lay); g.box(x, y + H + .15, z, .18, .06, .18, r, [c[0] * .8, c[1] * .8, c[2] * .8], L.concrete); const nx = Math.sin(r), nz = Math.cos(r); if (box) { g.box(x + nx * .19, y + .92, z + nz * .19, .11, .26, .06, r, pick([[.62, .09, .08], [.12, .12, .13], [.7, .7, .7], [.16, .3, .2]] as RGB[], R), L.paint, { bottom: true }) } g.box(x + nx * .155, y + 1.24, z + nz * .155, .1, .06, .01, r, [.9, .88, .82], L.plain) }); col.addPost({ x, z, r: .2, y0: y - 1, y1: y + H }) }
  const pot = (x: number, z: number) => { const sd = seed(); at(x, z, g => { const R = rng(sd), y = w.heightAt(x, z), s = .11 + R() * .1, h = .16 + R() * .14, c = pick([[.55, .3, .2], [.6, .58, .54], [.22, .22, .24], [.35, .45, .5]] as RGB[], R); g.cyl(x, y - .02, z, s * .78, s, h, 7, c, L.plain); const gr = pick([[.2, .36, .13], [.28, .42, .16], [.16, .3, .14]] as RGB[], R), H = .2 + R() * .5; g.cyl(x, y + h, z, s * .9, s * (1.3 + R() * .5), H * .55, 6, gr, L.hedge, false); g.cyl(x, y + h + H * .55, z, s * 1.6, s * .4, H * .45, 6, gr, L.hedge); if (R() < .35) { const f = pick([[.85, .25, .4], [.95, .8, .3], [.92, .9, .95], [.7, .4, .75]] as RGB[], R); for (let i = 0; i < 6; i++) { const a = R() * 6.28, q = s * 1.35; g.box(x + Math.cos(a) * q, y + h + H * (.35 + R() * .6), z + Math.sin(a) * q, .03, .05, .03, a, f, L.plain) } } }) }
  for (const f of fronts) {
    if (!w.live((f.ax + f.bx) / 2, (f.az + f.bz) / 2, 6)) continue
    const len = Math.hypot(f.bx - f.ax, f.bz - f.az), tx = (f.bx - f.ax) / len, tz = (f.bz - f.az) / len, u = R(), W = (a: number, o: number): [number, number] => [f.ax + tx * a + f.nx * o, f.az + tz * a + f.nz * o]
    const reach = (a: number) => { // distance from the wall to the edge of the road, 0 when something stands between
      let d = 1; for (; d < 11; d += .6) { const [x, z] = W(a, d); if (w.road(x, z) > -.38) break } if (d >= 11) return 0; for (d -= .6; d < 11; d += .12) { const [x, z] = W(a, d); if (w.road(x, z) > -.38) break } d -= .1; if (d < .3) return 0
      const p = W(a, .15), q = W(a, d), y = w.heightAt(q[0], q[1]) + .8; return col.ray(p[0], y, p[1], q[0], y, q[1]) ? 0 : d }
    const d0 = reach(.3), d1 = reach(len - .3), dm = reach(len / 2), d = [d0, d1, dm].filter(v => v > 0)
    let near = d.length > 0; if (!near) for (const o of [4, 8, 12]) if (w.road(...W(len / 2, o)) > -5) near = true; if (!near) continue // back gardens nobody can look into
    const wallside = () => { // things that stand against the house itself
      if (R() < .34) { const a = .6 + R() * (len - 1.2), [x, z] = W(a, .24); if (ok(...W(a, .5))) at(x, z, g => { const y = w.heightAt(x, z); for (const o of [-.19, .19]) { const X = x + tx * o, Z = z + tz * o; g.cyl(X, y, Z, .165, .165, 1.02, 9, [.72, .72, .7], L.paint); g.cyl(X, y + 1.02, Z, .13, .06, .14, 9, [.68, .68, .66], L.paint) } g.box(x + tx * .5, y + 1.1, z + tz * .5, .13, .3, .07, Math.atan2(f.nx, f.nz), [.75, .76, .74], L.paint, { bottom: true }) }) }
      if (R() < .55) { const n = 2 + ((R() * 5) | 0), a0 = .5 + R() * Math.max(0, len - n * .45 - .6); for (let i = 0; i < n; i++) { const [x, z] = W(a0 + i * .42, .34 + R() * .12); if (a0 + i * .42 < len - .2 && ok(...W(a0 + i * .42, .55))) pot(x, z) } } }
    if (d.length < 2 || Math.min(...d) < .95) { if (u < .8) wallside(); continue }
    if (u > .88) { wallside(); continue }
    const o0 = d0 || dm || d1, o1 = d1 || dm || d0, kind = u < .42 ? 0 : u < .6 ? 1 : u < .78 ? 2 : 3, H = kind === 0 ? pick([1.2, 1.4, 1.6]) : kind === 1 ? 1.1 + R() * .6 : kind === 2 ? 1.15 : 1.5
    const tone: RGB = kind === 0 ? pick([[.66, .65, .62], [.6, .59, .57], [.72, .68, .6], [.55, .55, .54]] as RGB[]) : kind === 1 ? pick([[.2, .33, .12], [.26, .38, .15], [.15, .28, .13]] as RGB[]) : kind === 2 ? pick([[.7, .7, .7], [.25, .2, .17], [.16, .16, .17]] as RGB[]) : pick([[.86, .84, .78], [.76, .7, .6], [.62, .54, .45]] as RGB[])
    // sample the line, leave a gate, keep only stretches that are free
    const ex = .9 + R() * .8, A = -ex, B = len + ex, n = Math.ceil((B - A) / .4), gate = A + (B - A) * (.2 + R() * .6), gw = R() < .3 ? 1.6 : .65, off = (a: number) => o0 + (o1 - o0) * Math.max(-.2, Math.min(1.2, a / len)); let s0 = NaN, prev = NaN; const runs: [number, number][] = []
    for (let i = 0; i <= n; i++) { const a = A + (B - A) * i / n, good = Math.abs(a - gate) > gw && ok(...W(a, off(a))); if (good && isNaN(s0)) s0 = a; if (!good && !isNaN(s0)) { runs.push([s0, prev]); s0 = NaN } prev = a } if (!isNaN(s0)) runs.push([s0, B])
    const r = Math.atan2(f.nx, f.nz), good = runs.filter(q => q[1] - q[0] > .75); if (!good.length) { wallside(); continue }
    for (const [a, b] of good) { const p = W(a, off(a)), q = W(b, off(b)); run(p[0], p[1], q[0], q[1], kind, tone, H, f.nx, f.nz) }
    if (R() < .75) for (const [a, dir] of [[good[0][0], 1], [good[good.length - 1][1], -1]]) if (a < -.3 || a > len + .3) { const D = off(a); if (D > 1.3) { let m = 0; for (let o = D - .35; o > .1; o -= .35) { if (!ok(...W(a + dir * .02, o))) break; m = D - o } if (m > .9) { const p = W(a, D - .06), q = W(a, D - m); run(p[0], p[1], q[0], q[1], kind, tone, H, -tx * dir, -tz * dir) } } }
    for (const m of [-1, 1]) { const a = gate + m * (gw + .02), [x, z] = W(a, off(a)); if (Math.abs(a - gate) < 2 && good.some(q => Math.abs(q[0] - a) < .55 || Math.abs(q[1] - a) < .55) && w.road(x, z) < -.15) post(x, z, r, H + .12, kind === 1 || kind === 2 ? [.66, .65, .62] : tone, kind === 3 ? L.concrete : L.block, m > 0) }
    wallside()
    const D = off(len / 2); if (D > 2 && R() < .5) { const a = R() * len, o = D * .5, [x, z] = W(a, o); if (ok(x, z) && Math.abs(a - gate) > 1.2) w.j.trees.push([x, z, pick([0, 0, 3, 2]), .22 + R() * .16]) }
  }
  for (const c of cells.values()) onApproach(group, c.x, c.z, CELL * .78, 260, () => { const g = new Geo(); for (const f of c.f) f(g); const o = g.build(); return meshOf(o && lean(o), mats.solid) })
  return group
}
