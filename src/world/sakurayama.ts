// Sakurayama Shrine in Kurokami 5-chome, where 123 men of the Shinpuren rising of 1876 are buried: gravel approach under ginkgos, torii, small hall, rows of grave stones, the parish graveyard along the lane.
// Position and planting follow the aerial photo. The hall, the torii and the exact rows cannot be seen from above, so their look is a plausible small shrine, not a survey.
import * as THREE from 'three'
import { rng } from '../core/mathx'
import { ranged } from '../gfx/range'
import { Geo, L, meshOf, type RGB } from '../gfx/solid'
import { SIGN, SignGeo, type CityMaterials } from './buildings'
import { Frame } from './castle'
import type { Collider } from './collide'
import type { World } from './data'
import type { LampSpot } from './lightmap'
type P3 = [number, number, number]
const STONE: RGB = [.6, .59, .55], MOSS: RGB = [.42, .43, .37], WOOD: RGB = [.34, .25, .18], DARK: RGB = [.2, .15, .11], WHITE: RGB = [.88, .87, .82]
const GATE: [number, number] = [2468, -1066.5], HALL: [number, number] = [2372, -1075.5]
/** Survey boxes under the trees that are really tree crowns, and the hall modelled here. */
export const inSakurayama = (x: number, z: number): boolean => x > 2328 && x < 2388 && z > -1090 && z < -1066
export function prepareSakurayama(w: World): void {
  // the laser survey measured tree tops here instead of roofs
  for (const b of w.j.buildings) { const l = b.p[0].l[0], x = l[0] / 100, z = l[1] / 100; if (x > 2328 && x < 2472 && z > -1095 && z < -1022) for (const p of b.p) if (p.t - p.g > 9) p.t = p.g + 5.4 }
  const T = w.j.trees; for (let i = T.length - 1; i >= 0; i--) { const [x, z] = T[i]; if (x > 2362 && x < 2476 && z > -1094 && z < -1058) T.splice(i, 1) }
  const R = rng(1885); for (let x = 2384; x < 2458; x += 7.4) T.push([x + R(), -1061 + R() * .8, 1, .74 + R() * .2]); for (let x = 2404; x < 2466; x += 11) T.push([x + R() * 2, -1080.6 + R(), R() < .5 ? 0 : 2, .7 + R() * .25])
  for (const [x, z] of [[2364, -1089], [2361.5, -1068.5], [2371, -1091], [2380, -1063.5]]) T.push([x, z, 0, 1.05 + R() * .2])
  const off = (q: number[]) => !(q[0] > 2362 && q[0] < 2470 && q[1] > -1094 && q[1] < -1060); w.j.props.bike = w.j.props.bike.filter(off); w.j.props.vend = w.j.props.vend.filter(off)
}
export function buildSakurayama(w: World, col: Collider, mats: CityMaterials, decal: THREE.Material): { group: THREE.Group; lamps: LampSpot[] } {
  const group = new THREE.Group(), lamps: LampSpot[] = [], g = new Geo(), s = new SignGeo(), D = new Geo(), R = rng(123), H = (x: number, z: number) => w.heightAt(x, z); group.name = 'sakurayama'
  const patch = (x0: number, z0: number, x1: number, z1: number, c: RGB, up = .035) => { const n = Math.ceil((x1 - x0) / 1.5), m = Math.ceil((z1 - z0) / 1.5), o = D.verts; for (let j = 0; j <= m; j++) for (let i = 0; i <= n; i++) { const x = x0 + (x1 - x0) * i / n, z = z0 + (z1 - z0) * j / m; D.p.push(x, H(x, z) + up, z); D.n.push(0, 1, 0); D.u.push(x, z); D.c.push(...c); D.l.push(L.gravel) } for (let j = 0; j < m; j++) for (let i = 0; i < n; i++) { const p = o + j * (n + 1) + i, q = p + n + 1; D.i.push(p, q, q + 1, p, q + 1, p + 1) } }
  patch(2380, -1069.5, 2472, -1063.8, [.55, .53, .48]); patch(2404, -1078.6, 2466, -1069.5, [.44, .43, .4]); patch(2362, -1084, 2381, -1064.5, [.58, .55, .5], .04)
  const EAST = Math.PI / 2
  const torii = (x: number, z: number, span: number, h: number, t: number) => { const f = new Frame(g, x, z, EAST), y = H(x, z); for (const m of [-1, 1]) { const p = f.p(m * span / 2, 0, 0), q = H(p[0], p[2]); g.cyl(p[0], q - .3, p[2], t * 1.4, t * 1.25, .6, 16, STONE, L.concrete); g.rod([p[0], q, p[2]], f.p(m * (span / 2 - .03 * h), y + h, 0), t, STONE, L.concrete, 16); col.addPost({ x: p[0], z: p[2], r: t * 1.3, y0: q - 1, y1: q + h }) }
    const b = (yy: number, hw: number, hh: number, hd: number, c: RGB) => { const p = f.p(0, yy, 0); g.box(p[0], yy, p[2], hw, hh, hd, f.r, c, L.concrete, { bottom: true }) }; b(y + h, span / 2 + h * .17, t * 1.1, t * .85, STONE); b(y + h + t * 1.1, span / 2 + h * .19, t * .7, t * 1.15, MOSS); b(y + h * .76, span / 2 + h * .09, t * 1.2, t * .45, STONE); return f }
  torii(GATE[0] - 6, GATE[1], 4.6, 4.6, .25); torii(2388, GATE[1] - 1.2, 3.8, 4, .21)
  { // name pillar at the entrance
    const f = new Frame(g, GATE[0] - 1.5, GATE[1] + 4.2, EAST), y = H(f.x, f.z); g.box(f.x, y - .3, f.z, .5, .65, .5, f.r, MOSS, L.granite); g.box(f.x, y + .35, f.z, .23, 2.6, .23, f.r, STONE, L.granite); const p = f.p(0, 0, .236); s.rect(p[0], y + 1.75, p[2], .38, 1.9, f.s, f.c, SIGN.name.sakurayama, .1); col.addPost({ x: f.x, z: f.z, r: .5, y0: y - 1, y1: y + 3 }) }
  for (let x = 2394; x < 2458; x += 12.5) for (const m of [-1, 1]) { // stone lanterns
    const z = -1066.7 + m * 3.5, y = H(x, z); g.cyl(x, y - .2, z, .34, .3, .42, 6, MOSS, L.granite); g.cyl(x, y + .22, z, .12, .11, .85, 10, STONE, L.granite); g.cyl(x, y + 1.07, z, .16, .3, .14, 6, STONE, L.granite); g.box(x, y + 1.21, z, .15, .28, .15, 0, [.9, .8, .55], L.glow); for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) g.box(x + a * .16, y + 1.2, z + b * .16, .045, .3, .045, 0, STONE, L.granite); g.cyl(x, y + 1.5, z, .42, .1, .26, 6, MOSS, L.granite); g.cyl(x, y + 1.76, z, .07, .03, .16, 6, STONE, L.granite); col.addPost({ x, z, r: .3, y0: y - 1, y1: y + 1.9 }); if (m > 0) lamps.push({ x, z, r: 4, c: [1, .8, .5], i: .4 }) }
  { // the hall: raised timber room, white plaster, tiled hip-and-gable roof, steps and offertory box
    const f = new Frame(g, HALL[0], HALL[1] + 1, EAST), y = Math.max(H(HALL[0] + 5, HALL[1]), H(HALL[0], HALL[1])) + .12, hw = 4.2, hd = 3.4, F = y + .62, bx = (a: number, v: number, b: number, ha: number, h: number, hb: number, c: RGB, lay: number) => { const p = f.p(a, v, b); g.box(p[0], v, p[2], ha, h, hb, f.r, c, lay, { bottom: true }) }
    bx(0, y - 1.2, 0, hw + .9, 1.25, hd + .9, STONE, L.granite); bx(0, F - .16, .1, hw + .7, .16, hd + .8, WOOD, L.wood); for (const a of [-1, -.34, .34, 1]) for (const b of [-1, 0, 1]) bx(a * hw, y, b * hd, .11, 3.7, .11, WOOD, L.wood); bx(0, F, -.1, hw - .04, 2.95, hd - .06, WHITE, L.plaster)
    for (const a of [-2.8, 0, 2.8]) { bx(a, F, hd - .1, 1.28, 2.3, .05, DARK, L.wood); for (let i = -5; i <= 5; i++) bx(a + i * .23, F + .7, hd - .04, .022, 1.55, .03, WOOD, L.wood) } bx(0, F + 2.35, hd - .02, hw + .15, .18, .09, WOOD, L.wood); bx(0, F + 3, 0, hw + .2, .2, hd + .2, WOOD, L.wood)
    for (let i = 0; i < 3; i++) bx(0, y - .05, hd + 1.9 - i * .34, 1.5, .2 * (i + 1), .34, STONE, L.granite); bx(0, F, hd + .45, .6, .55, .26, WOOD, L.wood); bx(0, F + .5, hd + .45, .64, .06, .3, DARK, L.wood); g.rod(f.p(0, F + 2.9, hd + .35), f.p(0, F + 1, hd + .35), .035, [.8, .74, .58], L.plain, 7)
    const E0 = F + 3.05, Rg = F + 5.2, ew = hw + 1.45, ed = hd + 1.6, T: RGB = [.27, .285, .31], P = (a: number, v: number, b: number): P3 => f.p(a, v, b), rw = hw * .72, mid = (Rg - E0) * .42 + E0, mb = ed * .5
    for (const m of [1, -1]) { const q = (a: P3, b: P3, c: P3, d: P3) => m > 0 ? g.quad(a, b, c, d, T, L.tile) : g.quad(b, a, d, c, T, L.tile); q(P(-ew, E0, m * ed), P(ew, E0, m * ed), P(rw + .9, mid, m * mb), P(-rw - .9, mid, m * mb)); q(P(-rw - .9, mid, m * mb), P(rw + .9, mid, m * mb), P(rw + .9, Rg, 0), P(-rw - .9, Rg, 0)); const e = m * ew, u = m * (rw + .9); if (m > 0) g.quad(P(e, E0, ed), P(e, E0, -ed), P(u, mid, -mb), P(u, mid, mb), T, L.tile); else g.quad(P(e, E0, -ed), P(e, E0, ed), P(u, mid, mb), P(u, mid, -mb), T, L.tile); const a = P(u - m * .25, mid, mb * .94), b = P(u - m * .25, mid, -mb * .94), c = P(u - m * .25, Rg - .08, 0); if (m > 0) g.tri(a, b, c, WHITE, L.plaster); else g.tri(b, a, c, WHITE, L.plaster) }
    g.quad(P(-ew, E0, -ed), P(ew, E0, -ed), P(ew, E0, ed), P(-ew, E0, ed), DARK, L.wood); g.box(f.p(0, 0, 0)[0], Rg - .08, f.p(0, 0, 0)[2], rw + 1, .32, .17, f.r, [.22, .235, .26], L.tile)
    const c = [[-hw, -hd], [hw, -hd], [hw, hd], [-hw, hd]].map(([a, b]) => f.p(a, 0, b)); c.forEach((p, i) => { const q = c[(i + 1) % 4]; col.addSeg({ ax: p[0], az: p[2], bx: q[0], bz: q[2], y0: y - 2, y1: y + 6 }) }); const o = f.p(0, 0, hd + 2); lamps.push({ x: o[0], z: o[2], r: 8, c: [1, .84, .6], i: .7 }); const v = f.p(0, 0, hd + 3.2); w.spots.push({ x: v[0], z: v[2], nx: -f.s, nz: -f.c, tram: true }) }
  // the 123: three blocks of equal small stones, all alike
  const grave = (x: number, z: number, h: number, t: number, c: RGB, base: boolean, r: number) => { const y = H(x, z); if (base) { g.box(x, y - .3, z, t * 2.1, .48, t * 2.1, r, [c[0] * .92, c[1] * .92, c[2] * .9], L.granite); g.box(x, y + .18, z, t * 1.45, .2, t * 1.45, r, c, L.granite) } g.box(x, y + (base ? .38 : -.2), z, t, h, t, r, c, L.granite) }
  let n = 0; for (let k = 0; n < 123; k++) { const row = k % 5, i = Math.floor(k / 5), x = 2383 + i * .78, z = -1091.6 + row * 1.75; grave(x, z, .74, .13, [.5 + R() * .08, .5 + R() * .07, .45 + R() * .06], false, (R() - .5) * .05); n++ }
  col.addSeg({ ax: 2382.4, az: -1084, bx: 2402.6, bz: -1084, y0: H(2392, -1084) - 1, y1: H(2392, -1084) + .8 }); for (let x = 2382.4; x < 2403; x += 1.7) { const y = H(x, -1083.7); g.box(x, y - .2, -1083.7, .07, .9, .07, 0, STONE, L.granite) } g.box(2392.5, H(2392.5, -1083.7) + .52, -1083.7, 10.1, .08, .05, 0, STONE, L.granite, { bottom: true })
  { const x = 2399.5, z = -1080.8, y = H(x, z); g.box(x, y - .3, z, .95, .75, .7, 0, MOSS, L.dry); g.box(x, y + .45, z, .62, 2.3, .16, 0, [.36, .37, .37], L.granite); col.addPost({ x, z, r: .8, y0: y - 1, y1: y + 2.7 }); w.spots.push({ x, z: z + 2.4, nx: 0, nz: -1, tram: true }) }
  // family graves along the lane
  for (let x = 2406.5; x < 2466; x += 2.1) for (const z of [-1090.6, -1087.9, -1085.2]) { if (R() < .16 || z < -1090.6 + (x - 2413) * .11) continue; const v = .4 + R() * .28; grave(x + (R() - .5) * .3, z + (R() - .5) * .3, .62 + R() * .35, .15, R() < .25 ? [.2, .2, .215] : [v, v, v * .97], true, z < -1088 ? 0 : (R() - .5) * .06); if (R() < .35) { const y = H(x, z); g.cyl(x + .34, y + .1, z + .34, .045, .05, .16, 6, [.6, .6, .6], L.metal); g.cyl(x + .34, y + .24, z + .34, .03, .13, .26, 5, [.25, .42, .18], L.hedge) } }
  col.addSeg({ ax: 2405.5, az: -1083.9, bx: 2467, bz: -1083.9, y0: H(2436, -1084) - 1, y1: H(2436, -1084) + .7 })
  { const f = new Frame(g, 2410, -1064, 0), y = H(2410, -1064); void f; g.box(2410, y + .36, -1063.9, .8, .06, .2, 0, WOOD, L.wood, { bottom: true }); for (const m of [-.6, .6]) g.box(2410 + m, y - .1, -1063.9, .05, .46, .16, 0, STONE, L.concrete); w.seats.push([2410, y, -1063.9, Math.PI]) }
  w.lanes.push({ p: [2472, -1066.6, 2430, -1066.6, 2386, -1067.6, 2380.5, -1073], half: 1.1, join: 'street', w: .25 })
  for (const m of [meshOf(g.build(), mats.solid), meshOf(s.build(), mats.sign, false)]) if (m) group.add(ranged(m, 420)); const m = meshOf(D.build(), decal, false); if (m) group.add(m)
  return { group, lamps }
}
