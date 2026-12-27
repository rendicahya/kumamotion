// Kumamoto Masjid and Islamic Center in Kurokami 5-chome: a white three-storey block with balconies, a glazed single-storey front with a green dome and two little turrets, and a glass stair tower.
// Street-level photo services do not reach this lane. Shape and position follow the map and the aerial photo, the west front follows two published photos; the other sides are plain guesses.
import * as THREE from 'three'
import { rng } from '../core/mathx'
import { ranged } from '../gfx/range'
import { Geo, L, meshOf, type RGB } from '../gfx/solid'
import { SIGN, SignGeo, type CityMaterials } from './buildings'
import type { Collider } from './collide'
import type { World } from './data'
import { block, Face, type P2, type P3 } from './face'
import { bicycle } from './kokai'
import type { LampSpot } from './lightmap'
const WHITE: RGB = [.88, .875, .85], CONC: RGB = [.6, .58, .53], BROWN: RGB = [.2, .13, .1], RUST: RGB = [.34, .15, .11], GREEN: RGB = [.02, .3, .16], TAN: RGB = [.7, .5, .33], DARK: RGB = [.12, .12, .13]
export const inMasjid = (n: string): boolean => /Kumamoto Masjid/.test(n)
const NW: P2 = [2246.6, -978], SW: P2 = [2247.9, -965.8], MNW: P2 = [2249.6, -978.05], MSW: P2 = [2251.2, -965], MSE: P2 = [2263.8, -966.9], MNE: P2 = [2262.2, -979.5]
export function prepareMasjid(w: World): void {
  const off = (x: number, z: number) => !(x > 2243.5 && x < 2265.5 && z > -981 && z < -957), T = w.j.trees, P = w.j.props; for (let i = T.length - 1; i >= 0; i--) if (!off(T[i][0], T[i][1])) T.splice(i, 1); P.vend = P.vend.filter(v => off(v[0], v[1])); P.bike = P.bike.filter(v => off(v[0], v[1]))
}
/** Upper half of an ellipsoid with smooth shading. */
function dome(g: Geo, x: number, y: number, z: number, r: number, h: number, c: RGB, n = 28, m = 9) {
  const P = (i: number, j: number): [P3, P3] => { const a = i / n * 6.2832, b = j / m * Math.PI / 2, s = Math.cos(b), v = Math.sin(b), N = new THREE.Vector3(Math.cos(a) * s / r, v / h, Math.sin(a) * s / r).normalize(); return [[x + Math.cos(a) * s * r, y + v * h, z + Math.sin(a) * s * r], [N.x, N.y, N.z]] }
  for (let j = 0; j < m; j++) for (let i = 0; i < n; i++) { const q = [P(i + 1, j), P(i, j), P(i, j + 1), P(i + 1, j + 1)]; g.quadN(q.map(k => k[0]) as [P3, P3, P3, P3], q.map(k => k[1]) as [P3, P3, P3, P3], [0, 0, 1, 0, 1, 1, 0, 1], c, L.paint) }
}
export function buildMasjid(w: World, col: Collider, mats: CityMaterials, decal: THREE.Material): { group: THREE.Group; lamps: LampSpot[] } {
  const group = new THREE.Group(), lamps: LampSpot[] = [], g = new Geo(), n = new Geo(), d = new Geo(), s = new SignGeo(), R = rng(552), H = (x: number, z: number) => w.heightAt(x, z), F = H(2245, -969) + .95, B = 19.2, S = SIGN.name; group.name = 'masjid'
  const sign = (q: Face, u: number, y: number, a: number, h: number, k: string, o = .02, glow = .3) => { const p = q.P(u, y, o); s.rect(p[0], p[1], p[2], a, h, q.nx, q.nz, S[k], glow) }
  const west = (q: Face) => q.nx < -.9
  // ================================================================ the three storeys: open balconies to the west under a wide white band with the name
  const TOP = F + 9.5
  block(g, col, [MNW, MSW, MSE, MNE], B, TOP - .25, [.45, .46, .47], q => {
    const l = q.len; if (west(q)) {
      const lv = [F + 3.15, F + 6.15]; q.cut(0, l, B, F + 8.75, lv.map(y => [.35, l - .3, y, y + 2.45]), WHITE, L.plain, 1.25)
      for (const y of lv) { const back = -1.25; q.q(.35, l - .3, y, y + 2.45, back, WHITE, L.plain); for (let i = 0; i < 4; i++) { const u = .75 + i * (l - .8) / 4; q.pane(u, u + 2.1, y + .05, y + 2.1, { d: back + .03, n: 2, frame: BROWN, R, cur: .7, lit: .5 }); if (i) q.bar(u - .32, u - .26, y, y + 1.9, back, -.12, WHITE, L.paint) }
        for (const v of [.12, 1.02]) q.bar(.35, l - .3, y + v, y + v + .05, -.09, -.04, BROWN, L.paint); for (let u = .5; u < l - .35; u += .16) q.bar(u, u + .022, y + .12, y + 1.02, -.08, -.055, BROWN, L.paint) ; q.bar(0, l, y - .22, y, 0, .06, WHITE, L.plain) }
      q.bar(-.1, l + .1, F + 8.75, TOP + .15, 0, .4, WHITE, L.plain); q.bar(-.14, l + .14, TOP + .15, TOP + .22, -.2, .45, BROWN, L.metal); sign(q, l / 2 - .5, F + 9.24, 9.6, .8, 'masjidJ', .42); return }
    const m = Math.max(2, Math.round(l / 3.1)), h = [0, 1, 2].flatMap(k => Array.from({ length: m }, (_, i): [number, number, number, number] => { const u = l * (i + .5) / m; return [u - .8, u + .8, F + .9 + k * 3.05, F + 2.2 + k * 3.05] })); q.cut(0, l, B, TOP, h, WHITE, L.plain, .14); for (const p of h) { q.pane(p[0], p[1], p[2], p[3], { n: 2, frame: [.4, .36, .32], R, cur: .6, lit: .35 }); q.bar(p[0] - .05, p[1] + .05, p[2] - .06, p[2], 0, .07, [.6, .6, .58], L.metal) }
    for (const k of [1, 2]) q.bar(0, l, F - .1 + k * 3.05, F - .02 + k * 3.05, 0, .03, [.74, .73, .7], L.plain); q.bar(-.04, l + .04, TOP - .02, TOP + .1, -.2, .06, [.5, .5, .5], L.metal); q.bar(0, l, B, F - .1, 0, .05, CONC, L.concrete)
  })
  // ================================================================ the glazed front with the dome
  const RT = F + 4.05, E = block; E(g, col, [NW, SW, MSW, MNW], B, RT - .3, [.62, .62, .6], q => {
    const l = q.len, front = west(q); if (q.nx > .9) return; q.q(0, l, B, F, .06, CONC, L.concrete); q.bar(0, l, F - .06, F, 0, .12, CONC, L.concrete)
    if (!front) { q.cut(0, l, F, RT, l > 2 && q.nz > 0 ? [[.7, 2.3, F + .9, F + 2.1]] : [], WHITE, L.plain, .1); if (q.nz > 0) q.pane(.7, 2.3, F + .9, F + 2.1, { d: -.09, frame: DARK, R, cur: 0, lit: 1 }); q.bar(-.05, l + .05, RT - .02, RT + .06, -.15, .06, BROWN, L.metal); return }
    const D = 1.15, u0 = 2.2, u1 = l - .12, v1 = F + 2.55; q.cut(0, l, F, RT, [[u0, u1, F, v1]], WHITE, L.plain, D, WHITE)
    q.q(u0, u1, F, v1, -D, WHITE, L.plain); q.q(u0, u0 + 2.1, F, v1, -D + .01, TAN, L.plain); q.q(u0 + 4.6, u0 + 6.3, F + 1.55, v1, -D + .01, TAN, L.plain); { const a = u0 + 2.25, b = u0 + 4.3; q.q(a, b, F, F + 2.2, -D + .02, [.05, .06, .05], L.glass); for (const [m, e] of [[a, a + .75], [b - .75, b]]) q.q(m, e, F + .5, F + 2.15, -D + .03, [.12, .36, .16], L.plain); for (const u of [a, (a + b) / 2, b]) q.q(u - .035, u + .035, F, F + 2.2, -D + .05, BROWN, L.paint) }
    for (const u of [u0, u0 + 2.1, u0 + 4.45, u0 + 6.8, u1 - .07]) q.bar(u, u + .07, F, v1, -.08, 0, BROWN, L.paint); for (const v of [F, v1 - .07]) q.bar(u0, u1, v, v + .07, -.08, 0, BROWN, L.paint); q.bar(u1 - 2, u1, F + 1.2, F + 1.27, -.08, 0, BROWN, L.paint)
    for (const [a, b, h] of [[u0 + 7.2, u0 + 8, .62]]) q.bar(a, b, F + .04, F + .04 + h, -.75, -.4, [.88, .88, .85], L.paint)
    const P = (u: number, y: number, o: number) => q.P(u, y, o); g.quad(P(-.05, v1 + .02, .62), P(l + .05, v1 + .02, .62), P(l + .05, v1 + .42, 0), P(-.05, v1 + .42, 0), BROWN, L.metal); g.quad(P(l + .05, v1 + .01, .62), P(-.05, v1 + .01, .62), P(-.05, v1 + .01, 0), P(l + .05, v1 + .01, 0), [.12, .09, .08], L.metal)
    q.bar(-.03, l + .03, v1 + .4, RT, 0, .05, WHITE, L.plain); q.bar(-.07, l + .07, RT, RT + .08, -.2, .1, BROWN, L.metal); sign(q, l / 2 + .3, (v1 + .4 + RT) / 2 - .01, 8.1, 1.01, 'masjidE', .07, .45)
    { const p = q.P(u0 + 3.3, 0, 1); lamps.push({ x: p[0], z: p[2], r: 8, c: [1, .92, .78], i: .7 }) }
    // green dome with the crescent, a turret on either side
    const o = q.P(4.6, 0, -1.62), y = RT - .3; g.cyl(o[0], y, o[2], 1.52, 1.52, .5, 28, GREEN, L.paint, false); dome(g, o[0], y + .5, o[2], 1.52, 1.15, GREEN); g.cyl(o[0], y + 1.62, o[2], .035, .03, .42, 6, [.8, .8, .74], L.metal); g.cyl(o[0], y + 1.72, o[2], .09, .09, .1, 8, [.8, .8, .74], L.metal)
    for (let i = 0; i < 12; i++) { const A = (t: number): P3 => { const a = Math.PI * (.62 + t * 1.76); return [o[0] + q.ex * Math.cos(a) * .19, y + 2.24 + Math.sin(a) * .19, o[2] + q.ez * Math.cos(a) * .19] }; g.rod(A(i / 12), A((i + 1) / 12), .014 + .022 * Math.sin((i + .5) / 12 * Math.PI), [.86, .85, .78], L.metal, 5) }
    for (const u of [2.35, 6.85]) { const t = q.P(u, 0, -1.1); g.cyl(t[0], y, t[2], .2, .17, .95, 12, GREEN, L.paint); for (const v of [.35, .62, .9]) g.cyl(t[0], y + v, t[2], .24, .24, .07, 12, GREEN, L.paint); dome(g, t[0], y + .97, t[2], .19, .3, GREEN, 12, 5); g.cyl(t[0], y + 1.24, t[2], .015, .01, .18, 5, [.8, .8, .74], L.metal) }
  })
  // ================================================================ stair tower with brown glass; the entrance below it
  const TW: P2[] = [[2250.35, -966.5], [2250.75, -962.95], [2254.3, -963.35], [2253.9, -966.9]], TT = F + 10.3
  block(g, col, TW, B, TT - .1, [.5, .5, .5], q => { const l = q.len, seen = west(q) || q.nz > .9; q.cut(0, l, B, TT, seen ? [[.3, l - .3, F + 3.2, F + 9]] : [], WHITE, L.plain, .1); q.q(0, l, B, F - .02, .03, CONC, L.concrete); if (!seen) return
    q.q(.3, l - .3, F + 3.2, F + 9, -.08, [.2, .15, .13], L.glass); for (let i = 0; i <= 2; i++) { const u = .3 + (l - .6) * i / 2; q.bar(u - .035, u + .035, F + 3.2, F + 9, -.09, .01, BROWN, L.paint) } for (let i = 0; i <= 4; i++) { const v = F + 3.2 + 5.8 * i / 4; q.bar(.27, l - .27, v - .035, v + .035, -.09, .01, BROWN, L.paint) } q.bar(-.02, l + .02, F + 9.08, F + 10.02, 0, .03, [.29, .27, .26], L.metal); sign(q, l / 2, F + 9.55, 3.3, .82, 'masjidT', .05, .5); q.bar(-.05, l + .05, TT, TT + .08, -.2, .08, BROWN, L.metal)
    if (west(q)) { q.bar(l / 2 - 1.15, l / 2 + 1.15, F, F + 2.85, 0, .05, BROWN, L.paint); sign(q, l / 2, F + 1.4, 2.1, 2.72, 'masjidD', .06, .5) } else q.pane(.8, l - .8, F + .8, F + 2.2, { d: .02, frame: BROWN, R, cur: .3, lit: 1 }) })
  // steps up from the lane, under a rust-red frame roofed with green sheet
  { const f = new Face(n, SW, [2248.45, -960.2]), l = f.len, gy = (u: number, o: number) => { const p = f.P(u, 0, o); return H(p[0], p[2]) }, rise = F - gy(2, 0), k = 6
    for (let i = 0; i < k; i++) { const y = F - rise * i / k; f.bar(.15, 3, y - rise / k - .4, y, -(2.55 - i * .32), -(2.2 - i * .32), CONC, L.concrete) } { const a = f.P(.15, 0, -2.7), b = f.P(3, 0, -2.7), c = f.P(3, 0, -.4), e = f.P(.15, 0, -.4), A = f.P(0, 0, 0); w.addDeck([a, b, c, e].flatMap(p => [p[0], p[2]]), (x, z) => { const t = -((x - A[0]) * f.nx + (z - A[2]) * f.nz); return F - rise * Math.min(1, Math.max(0, (2.5 - t) / 1.95)) }) }
    n.rod(f.P(3.05, F + .9, -2.5), f.P(3.05, F - rise + .9, -.6), .022, [.62, .62, .6], L.metal, 6); for (const [o, y] of [[-2.5, F], [-1.55, F - rise / 2], [-.6, F - rise]]) n.rod(f.P(3.05, y, o), f.P(3.05, y + .9, o), .02, [.62, .62, .6], L.metal, 6)
    const hi = F + 3, lo = F + 2.55; for (const u of [.2, l / 2, l]) { const y = gy(u, 0); n.rod(f.P(u, y - .2, .05), f.P(u, lo, .05), .045, RUST, L.paint, 6); n.rod(f.P(u, lo, .05), f.P(u, hi, -2.9), .04, RUST, L.paint, 4); const p = f.P(u, 0, .05); col.addPost({ x: p[0], z: p[2], r: .08, y0: y - 1, y1: lo }) } for (let i = 0; i < 6; i++) { const t = i / 5; n.rod(f.P(.1, lo + (hi - lo) * t + .05, .05 - 2.95 * t), f.P(l + .1, lo + (hi - lo) * t + .05, .05 - 2.95 * t), .025, RUST, L.paint, 4) }
    const a = f.P(.1, lo + .09, .2), b = f.P(l + .15, lo + .09, .2), c = f.P(l + .15, hi + .09, -2.95), e = f.P(.1, hi + .09, -2.95), T: RGB = [.35, .62, .54]; n.quad(a, b, c, e, T, L.metal); n.quad(b, a, e, c, [.28, .5, .44], L.metal)
    // letter boxes, umbrellas, bicycles
    for (let i = 0; i < 4; i++) for (let j = 0; j < 3; j++) f.bar(3.45 + i * .36, 3.78 + i * .36, F + .1 + j * .3, F + .37 + j * .3, -2.75, -2.45, [.45, .48, .52], L.metal); f.bar(3.4, 4.92, gy(4, -2.6) - .2, F + .08, -2.75, -2.5, CONC, L.concrete)
    for (let i = 0; i < 6; i++) { const p = f.P(3.3 + (i % 3) * .1, 0, -.95 - (i / 3 | 0) * .12), y = H(p[0], p[2]); n.rod([p[0], y + .1, p[2]], [p[0] + .03, y + .85, p[2] + .02], .022, ([[.1, .12, .3], [.12, .12, .12], [.7, .7, .72], [.5, .1, .15], [.12, .12, .12], [.2, .35, .3]] as RGB[])[i], L.paint, 5) }
    const cs: RGB[] = [[.15, .2, .42], [.68, .68, .68], [.12, .12, .13], [.55, .12, .14]]; for (let i = 0; i < 4; i++) { const p = f.P(4 + i * .62, 0, -1.2), y = H(p[0], p[2]); bicycle(n, p[0], y, p[2], f.r + (R() - .5) * .25, cs[i], R() < .7) } { const A = f.P(3.7, 0, -1.2), C = f.P(6.1, 0, -1.2); col.addSeg({ ax: A[0], az: A[2], bx: C[0], bz: C[2], y0: 19, y1: F + .2 }) }
    const m = f.P(2, 0, -1); lamps.push({ x: m[0], z: m[2], r: 8, c: [1, .95, .84], i: .8 }); const v = f.P(1.5, 0, 1.4); w.spots.push({ x: v[0], z: v[2], nx: -f.nx, nz: -f.nz, tram: true }) }
  // water tank on the roof, air conditioners at the back
  { const x = 2253, z = -976.5; for (const [a, b] of [[-.7, -.7], [.7, -.7], [.7, .7], [-.7, .7]]) n.rod([x + a, TOP - .3, z + b], [x + a, TOP + .9, z + b], .04, [.5, .5, .5], L.metal, 4); n.cyl(x, TOP + .9, z, .85, .85, 1.5, 18, [.86, .87, .86], L.paint); n.cyl(x, TOP + 2.4, z, .85, .1, .2, 18, [.86, .87, .86], L.paint) }
  // asphalt in front, with parking bays along the main road
  const lay = (x0: number, z0: number, x1: number, z1: number, c: RGB, up: number) => { const a = Math.ceil((x1 - x0) / 1.4), b = Math.ceil((z1 - z0) / 1.4), P = (i: number, j: number): P3 => { const x = x0 + (x1 - x0) * i / a, z = z0 + (z1 - z0) * j / b; return [x, H(x, z) + up, z] }; for (let i = 0; i < a; i++) for (let j = 0; j < b; j++) d.quad(P(i, j + 1), P(i + 1, j + 1), P(i + 1, j), P(i, j), c, L.asphalt, [i, j, i + 1, j + 1]) }
  lay(2245.6, -966, 2264.4, -957.6, [.42, .42, .42], .025); lay(2243.6, -979, 2246.7, -966, [.42, .42, .42], .02)
  for (let i = 0; i < 5; i++) { const x0 = 2254.8 + i * 2.35; for (let k = 0; k < 4; k++) { const z = -962.7 + k * 1.1, x = x0 + k * .42, P = (a: number, b: number): P3 => [x + a + b * .38, H(x + a, z + b) + .045, z + b]; d.quad(P(-.05, 1.1), P(.05, 1.1), P(.05, 0), P(-.05, 0), [.86, .86, .84], L.plain) } }
  for (const [q, r, m] of [[g, 0, mats.solid], [n, 170, mats.solid], [d, 300, decal]] as [Geo, number, THREE.Material][]) { const o = meshOf(q.build(), m, m !== decal); if (o) group.add(r ? ranged(o, r) : o) } const o = meshOf(s.build(), mats.sign, false); if (o) group.add(ranged(o, 500))
  return { group, lamps }
}