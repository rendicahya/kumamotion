// Kokai junction, where Japan's first scramble crossing was laid out in the late 1960s: coloured road surfaces, the hatched median, cycle lanes, the police box and the memorial stone.
// Paint follows the aerial photo. The stone was unveiled in 2024 as a four-sided pillar about 1.1 m tall; where on the junction it stands is a guess, and so is the look of the police box.
import * as THREE from 'three'
import { Geo, L, meshOf, type RGB } from '../gfx/solid'
import { ranged } from '../gfx/range'
import { SIGN, SignGeo, type CityMaterials } from './buildings'
import { Frame } from './castle'
import type { Collider } from './collide'
import type { World } from './data'
import type { LampSpot } from './lightmap'
export const inScramble = (name: string): boolean => /子飼交番/.test(name)
export function buildScramble(w: World, col: Collider, mats: CityMaterials, decal: THREE.Material): { group: THREE.Group; lamps: LampSpot[] } {
  const group = new THREE.Group(), lamps: LampSpot[] = [], D = new Geo(), g = new Geo(), s = new SignGeo(), Q = w.j.inter.find(q => q.s); group.name = 'scramble'; if (!Q) return { group, lamps }
  /** Convex quad draped over the road, corners in order. */
  const patch = (a: number[], b: number[], c: number[], d: number[], k: RGB, lay: number, up = .011) => { const n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 1.5)), m = Math.max(1, Math.ceil(Math.hypot(d[0] - a[0], d[1] - a[1]) / 1.5)), o = D.verts; for (let j = 0; j <= m; j++) for (let i = 0; i <= n; i++) { const u = i / n, v = j / m, x = (a[0] * (1 - u) + b[0] * u) * (1 - v) + (d[0] * (1 - u) + c[0] * u) * v, z = (a[1] * (1 - u) + b[1] * u) * (1 - v) + (d[1] * (1 - u) + c[1] * u) * v; D.p.push(x, w.groundAt(x, z) + up, z); D.n.push(0, 1, 0); D.u.push(x, z); D.c.push(...k); D.l.push(lay) } const flip = (b[0] - a[0]) * (d[1] - a[1]) - (b[1] - a[1]) * (d[0] - a[0]) > 0; for (let j = 0; j < m; j++) for (let i = 0; i < n; i++) { const p = o + j * (n + 1) + i, q = p + n + 1; if (flip) D.i.push(p, q, q + 1, p, q + 1, p + 1); else D.i.push(p, q + 1, q, p, p + 1, q + 1) } }
  const RED: RGB = [.43, .3, .27], BLUE: RGB = [.33, .46, .53], WH: RGB = [.95, .95, .93]
  for (const [x, z, a, b, r] of [[1235.7, -757, 1.7, 1.6, 0], [1251, -757, 3, 1.6, 0], [1260.9, -748.8, 1.6, 1.6, .4]]) { const c = Math.cos(r), q = Math.sin(r), f = (u: number, v: number) => [x + c * u + q * v, z - q * u + c * v]; patch(f(-a, -b), f(a, -b), f(a, b), f(-a, b), RED, L.asphalt) }
  // the arm towards the bridge
  const arm = w.j.edges.map((e, i) => ({ e, p: w.paths[i] })).filter(q => q.e.h === 'tertiary' && q.e.nl === 4 && q.p.nearest(Q.c[0], Q.c[1]).d < 45 && q.p.at(0)[0] > 1255), at = (p: typeof arm[0]['p'], d: number, o: number) => { const q = p.smoothAt(d, 3); return [q[0] + q[3] * o, q[1] - q[2] * o] }
  for (const { e, p } of arm) { const end = p.at(1e9), first = Math.hypot(end[0] - Q.c[0], end[1] - Q.c[1]) < 2, lane = (d0: number, d1: number, o0: number, o1: number) => { for (let d = d0; d < d1 - .1; d += 3) { const b = Math.min(d1, d + 3); patch(at(p, d, o0), at(p, d, o1), at(p, b, o1), at(p, b, o0), BLUE, L.asphalt) } }
    if (first) lane(3, 13, -e.cr + .35, -e.cr + 1.75); else { lane(1, p.length - 1, e.cl - 2.2, e.cl - .4); lane(1, p.length - 1, -e.cr + .4, -e.cr + 2.1) }
    if (first) { const L1 = p.length - 16; for (const o of [-.75, .75]) for (let d = 0; d < L1; d += 3) patch(at(p, d, o - .07), at(p, d, o + .07), at(p, Math.min(L1, d + 3), o + .07), at(p, Math.min(L1, d + 3), o - .07), WH, L.plain, .013); for (let d = .6; d < L1 - 1.4; d += 1.25) patch(at(p, d, -.68), at(p, d + .38, -.68), at(p, d + 1.38, .68), at(p, d + 1, .68), WH, L.plain, .013) } }
  // memorial stone
  { const f = new Frame(g, 1242.4, -745.2, .5), y = w.groundAt(f.x, f.z); g.box(f.x, y - .2, f.z, .42, .3, .42, f.r, [.62, .61, .58], L.granite); g.box(f.x, y + .1, f.z, .16, 1.02, .16, f.r, [.24, .245, .255], L.concrete); g.cyl(f.x, y + 1.12, f.z, .225, .02, .06, 4, [.24, .245, .255], L.concrete, false); for (let i = 0; i < 4; i++) { const p = f.side(i, 0, .166, y + .62), a = f.r + i * Math.PI / 2; s.rect(p[0], p[1], p[2], .235, .94, Math.sin(a), Math.cos(a), SIGN.name[i & 1 ? 'scrambleY' : 'scrambleV'], .1) } col.addPost({ x: f.x, z: f.z, r: .42, y0: y - 1, y1: y + 1.1 }); w.spots.push({ x: f.p(0, 0, 1.5)[0], z: f.p(0, 0, 1.5)[2], nx: -f.s, nz: -f.c, tram: true }) }
  // police box
  { const f = new Frame(g, 1248.4, -773.6, -.03), y = w.groundAt(1248.4, -767) + .12, hw = 6.2, hd = 4.6, H = 3.5, WALL: RGB = [.83, .8, .74], DK: RGB = [.2, .21, .23], bx = (a: number, v: number, b: number, ha: number, h: number, hb: number, c: RGB, lay: number, bottom = false) => { const p = f.p(a, y + v, b); g.box(p[0], p[1], p[2], ha, h, hb, f.r, c, lay, { bottom }) }
    bx(0, -.8, 0, hw + .1, .84, hd + .1, [.56, .55, .52], L.concrete); bx(0, 0, -.1, hw, H, hd - .1, WALL, L.wall); bx(0, H, 0, hw + .15, .55, hd + .15, [.36, .38, .42], L.metal); bx(-1.2, 2.72, hd + .75, 2.6, .14, .85, [.36, .38, .42], L.metal, true); for (const a of [-3.6, 1.2]) bx(a, 0, hd + 1.45, .06, 2.72, .06, DK, L.metal)
    bx(-1.2, 0, hd - .02, 2.2, 2.6, .05, [.14, .18, .2], L.glass); for (const a of [-3.4, -2.3, -1.2, -.1, 1]) bx(a, 0, hd, .035, 2.6, .06, [.75, .76, .76], L.metal); for (const v of [0, 2.05, 2.56]) bx(-1.2, v, hd, 2.2, .06, .06, [.75, .76, .76], L.metal, true); for (const a of [-4.9, 3.4]) { bx(a, .95, hd - .02, a < 0 ? .75 : 1.5, 1.35, .04, [.14, .18, .2], L.glass, true); bx(a, .9, hd + .02, a < 0 ? .82 : 1.57, .06, .08, [.75, .76, .76], L.metal, true) } bx(-1.2, 2.4, hd - .3, 2, .05, .1, [1, .97, .9], L.glow, true)
    { const p = f.p(-1.2, y + 3.16, hd + .06); s.rect(p[0], p[1], p[2], 3.2, .6, f.s, f.c, SIGN.name.koban, .7) } { const p = f.p(2, y + 2.95, hd + .3); g.cyl(p[0], p[1], p[2], .17, .13, .26, 12, [1, .1, .07], L.glow); bx(2, 2.88, hd + .14, .04, .06, .2, DK, L.metal, true); lamps.push({ x: p[0], z: p[2], r: 4, c: [1, .2, .15], i: .5 }) }
    const c = [[-hw, -hd], [hw, -hd], [hw, hd], [-hw, hd]].map(([a, b]) => f.p(a, 0, b)); c.forEach((p, i) => { const q = c[(i + 1) % 4]; col.addSeg({ ax: p[0], az: p[2], bx: q[0], bz: q[2], y0: y - 2, y1: y + H }) }); const l = f.p(-1.2, 0, hd + 1.6); lamps.push({ x: l[0], z: l[2], r: 8, c: [1, .96, .88], i: .8 }); const o = f.p(-3.2, 0, hd + .7); w.posts.push({ x: o[0], z: o[2], yaw: f.r }) }
  for (const m of [meshOf(g.build(), mats.solid), meshOf(s.build(), mats.sign, false)]) if (m) group.add(ranged(m, 380)); const m = meshOf(D.build(), decal, false); if (m) group.add(m)
  return { group, lamps }
}
