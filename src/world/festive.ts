// What is put up for one season only. Spring: paper lanterns along Miyuki-zaka and picnic sheets under the castle's cherries. Autumn: bamboo candle lanterns of the Mizuakari evenings along the Tsuboi river below the Nagabei wall and on Hanabata promenade.
import * as THREE from 'three'
import { season } from '../core/season'
import { rng } from '../core/mathx'
import { ranged } from '../gfx/range'
import { Geo, L, meshOf, type RGB } from '../gfx/solid'
import { SIGN, SignGeo, type CityMaterials } from './buildings'
import type { Collider } from './collide'
import type { World } from './data'
import type { LampSpot } from './lightmap'
type P3 = [number, number, number]
const GINKGO: [number, number] = [-59.6, -12.8]
/** The great ginkgo in front of the Honmaru palace, which gave the castle its nickname. */
export function prepareFestive(w: World): void { const T = w.j.trees; for (let i = T.length - 1; i >= 0; i--) if (Math.hypot(T[i][0] - GINKGO[0], T[i][1] - GINKGO[1]) < 10 || Math.hypot(T[i][0] + 72, T[i][1] - 281) < 7 /* keeps the view of the long wall open */) T.splice(i, 1); T.push([GINKGO[0], GINKGO[1], 1, 1.7]) }
export interface Festive { group: THREE.Group; lamps: Record<string, LampSpot[]>; /** shows what belongs to the season */ dress(): void }
export function buildFestive(w: World, col: Collider, mats: CityMaterials, decal: THREE.Material): Festive {
  const group = new THREE.Group(), spring = new THREE.Group(), autumn = new THREE.Group(), R = rng(328), lamps: Record<string, LampSpot[]> = { springA: [], autumnA: [], autumnB: [] }; group.name = 'festive'; group.add(spring, autumn)
  const put = (into: THREE.Group, q: Geo | SignGeo, m: THREE.Material, r: number, cast = true) => { const o = meshOf(q.build(), m, cast); if (o) into.add(ranged(o, r)) }, H = (x: number, z: number) => w.groundAt(x, z), free = (x: number, z: number, r: number) => col.free(x, z, r, H(x, z), 1.6)
  // ================================================================ lanterns on both sides of Miyuki-zaka, lights at the feet of the cherries
  { const g = new Geo(), s = new SignGeo(), WOOD: RGB = [.36, .22, .14], near = (p: { nearest(x: number, z: number): { d: number } }) => p.nearest(-257, 213).d, i = w.paths.reduce((b, p, k) => p.length > 120 && near(p) < near(w.paths[b]) ? k : b, 0), e = w.j.edges[i], p = w.paths[i]
    for (let d = 6, n = 0; d < p.length - 4; d += 9, n++) for (const sd of [1, -1]) { const o = p.smoothAt(d + (sd > 0 ? 0 : 4.5), 3), off = sd > 0 ? e.cl + e.sw + .5 : -(e.cr + e.sw + .5), x = o[0] + o[3] * off, z = o[1] - o[2] * off; if (!free(x, z, .3) || w.waterAt(x, z) !== null) continue
      const y = H(x, z), r = Math.atan2(o[2], o[3]); g.box(x, y - .3, z, .045, 2.15, .045, r, WOOD, L.wood); g.box(x, y + 1.82, z, .2, .04, .2, r, WOOD, L.wood, { bottom: true }); g.box(x, y + 1.86, z, .15, .46, .15, r, [1, .5, .56], L.glow); g.cyl(x, y + 2.32, z, .32, .03, .16, 4, [.24, .13, .1], L.wood)
      for (let k = 0; k < 4; k++) { const a = r + k * Math.PI / 2; s.rect(x + Math.sin(a) * .158, y + 2.09, z + Math.cos(a) * .158, .3, .46, Math.sin(a), Math.cos(a), SIGN.name.bonbori, .55) }
      col.addPost({ x, z, r: .09, y0: y - 1, y1: y + 2 }); lamps.springA.push({ x, z, r: 11, c: [1, .6, .62], i: 1.05 }) }
    // light-up of the blossom around the moat
    for (const t of w.j.trees) if (t[2] === 3 && t[0] > -300 && t[0] < -90 && t[1] > 120 && t[1] < 330 && R() < .6) { const a = R() * 6.28, x = t[0] + Math.cos(a) * 1.7, z = t[1] + Math.sin(a) * 1.7, y = H(x, z); if (w.road(x, z) > 0 || w.waterAt(x, z) !== null) continue; g.box(x, y, z, .16, .2, .1, -a, [.12, .12, .13], L.metal); g.box(x, y + .2, z, .12, .015, .07, -a, [1, .9, .82], L.glow); lamps.springA.push({ x: t[0], z: t[1], r: 11, c: [1, .72, .72], i: 1.5 }) }
    put(spring, g, mats.solid, 160); put(spring, s, mats.sign, 120, false) }
  // ================================================================ hanami: blue sheets, boxed lunches, shoes in a row, friends around them
  { const g = new Geo(), d = new Geo(), used: P3[] = [], T = w.j.trees.filter(t => t[2] === 3 && t[3] > .8 && t[0] > -560 && t[0] < 0 && t[1] > -260 && t[1] < 330), want = (x: number, z: number) => Math.min(Math.hypot(x + 470, z + 120) / 130, Math.hypot(x + 160, z - 235) / 70, Math.hypot(x + 172, z + 34) / 60, Math.hypot(x + 340, z - 20) / 80)
    for (const t of T.sort((a, b) => want(a[0], a[1]) - want(b[0], b[1]))) { if (used.length >= 30) break; const q = R() * 6.28; for (let k = 0; k < 8; k++) { const a = q + k * .785, x = t[0] + Math.cos(a) * 3.2, z = t[1] + Math.sin(a) * 3.2, r = -a; if (used.some(p => Math.hypot(p[0] - x, p[2] - z) < 8)) break
      const hx = 1.35, hz = 1.8, P = (u: number, v: number): [number, number] => [x + Math.cos(r) * u + Math.sin(r) * v, z - Math.sin(r) * u + Math.cos(r) * v], c = [[-1, -1], [1, -1], [1, 1], [-1, 1], [0, 0]].map(([u, v]) => P(u * hx, v * hz)), ys = c.map(p => H(p[0], p[1])); if (Math.max(...ys) - Math.min(...ys) > .3 || c.some(p => w.road(p[0], p[1]) > -.6 || w.waterAt(p[0], p[1]) !== null || !free(p[0], p[1], .35))) continue
      const y = H(x, z), pal: RGB = R() < .74 ? [.05, .26, .62] : R() < .5 ? [.62, .14, .16] : [.16, .4, .28]; used.push([x, y, z]); const N = 4, V = (i: number, j: number): P3 => { const p = P((i / N * 2 - 1) * hx, (j / N * 2 - 1) * hz); return [p[0], H(p[0], p[1]) + .035 + .003 * Math.sin(i * 2.1 + j * 3.7 + x), p[1]] }; for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) d.quad(V(i, j + 1), V(i + 1, j + 1), V(i + 1, j), V(i, j), pal, L.paint)
      const n = 3 + (R() * 3 | 0), lay = (u: number, v: number, h: number, b: number, t2: number, c2: RGB, up = 0, layer: number = L.paint) => { const p = P(u, v); g.box(p[0], H(p[0], p[1]) + .045 + up, p[1], b, h, t2, r + R() * .6, c2, layer) }
      for (let i = 0; i < n; i++) { const s = i & 1 ? 1 : -1, v = (Math.floor(i / 2) - Math.floor((n - 1) / 2) / 2) * 1.05 + R() * .12, p = P(s * 1.08, v), f = P(0, v); w.posts.push({ x: p[0], z: p[1], yaw: Math.atan2(f[0] - p[0], f[1] - p[1]), floor: true }) }
      for (let i = 0; i < 3; i++) { lay((R() - .5) * .3, (i - 1) * .62, .06, .14, .1, [.1, .07, .07]); lay((R() - .5) * .3, (i - 1) * .62 + .02, .012, .125, .085, ([[.85, .5, .2], [.82, .76, .6], [.45, .6, .25]] as RGB[])[i], .06, L.plain) } for (let i = 0; i < 4; i++) { const p = P((R() - .5) * .5, (R() - .5) * 2.2); g.cyl(p[0], H(p[0], p[1]) + .045, p[1], .033, .033, i ? .12 : .24, 8, ([[.2, .5, .3], [.85, .85, .87], [.8, .15, .15], [.9, .75, .2]] as RGB[])[i], L.paint) }
      lay(.9, 1.35, .3, .2, .15, [.75, .76, .78]); lay(.9, 1.35, .05, .21, .16, [.15, .3, .6], .3); for (let i = 0; i < n * 2; i++) { const p = P(-hx - .2, -1.1 + i * .16 + (i & 1 ? -.05 : 0)); g.box(p[0], H(p[0], p[1]) + .01, p[1], .13, .07, .045, r + (R() - .5) * .2, ([[.12, .12, .13], [.8, .8, .78], [.4, .25, .16], [.6, .15, .2], [.2, .25, .4]] as RGB[])[(i >> 1) % 5], L.plain) }
      break } }
    put(spring, d, decal, 200, false); put(spring, g, mats.solid, 70) }
  // ================================================================ Mizuakari: cut bamboo with a candle inside, in drifts along the water; small lights afloat on the river
  { const chunks = new Map<string, Geo>(), at = (x: number, z: number) => { const k = `${Math.floor(x / 60)},${Math.floor(z / 60)}`; let c = chunks.get(k); if (!c) chunks.set(k, c = new Geo()); return c }, clear = (x: number, z: number) => w.waterAt(x, z) === null && w.carriage(x, z) < -.4 && free(x, z, .2)
    const tube = (x: number, z: number, h: number, r: number) => { const g = at(x, z), y = H(x, z), v = .8 + R() * .35, c: RGB = [.42 * v, .55 * v, .22 * v]; g.cyl(x, y - .05, z, r, r * .97, h * .45, 9, c, L.paint, false); g.cyl(x, y + h * .45 - .05, z, r * 1.06, r * 1.06, .02, 9, [c[0] * .7, c[1] * .7, c[2] * .7], L.paint, false); g.cyl(x, y + h * .45 - .03, z, r * .97, r * .96, h * .55, 9, [1, .5, .13], L.glow, false); g.cyl(x, y + h - .09, z, r, r, .07, 9, c, L.paint, false); g.cyl(x, y + h - .12, z, r * .9, r * .2, .015, 9, [1, .72, .3], L.glow) }
    const drift = (x: number, z: number, n: number, key: string) => { let ok = 0; for (let i = 0; i < n; i++) { const a = R() * 6.28, d = Math.sqrt(R()) * .75, X = x + Math.cos(a) * d, Z = z + Math.sin(a) * d; if (!clear(X, Z)) continue; tube(X, Z, .26 + R() * (d < .4 ? .75 : .35), .045 + R() * .025); ok++ } if (ok) lamps[key].push({ x, z, r: 5.5, c: [1, .58, .2], i: .62 }) }
    const A = [-14, 262], B = [-226, 342], len = Math.hypot(B[0] - A[0], B[1] - A[1]), ux = (B[0] - A[0]) / len, uz = (B[1] - A[1]) / len, nx = -uz, nz = ux // n points towards the river
    for (let d = 0; d < len; d += 2.3) { const X = A[0] + ux * d, Z = A[1] + uz * d; let a = -1, b = -1; for (let q = 0; q < 75; q += .5) { const wet = w.waterAt(X + nx * q, Z + nz * q) !== null; if (wet && a < 0) a = q; if (!wet && a >= 0) { b = q; break } } if (a < 0 || b < 0) continue
      for (const [q, dir] of [[a, -1], [b, 1]]) for (let o = 1.2; o < 9; o += .4) { const x = X + nx * (q + dir * o), z = Z + nz * (q + dir * o); if (w.normalAt(x, z).y < .955 || !clear(x, z)) continue; drift(x, z, 5 + (R() * 5 | 0), 'autumnA'); if (dir > 0 && w.normalAt(x + nx * 4, z + nz * 4).y > .955) drift(x + nx * 4, z + nz * 4, 4, 'autumnA'); break }
      for (let i = 0; i < 3; i++) { const q = a + 1.5 + R() * (b - a - 3), x = X + nx * q + (R() - .5) * 2, z = Z + nz * q + (R() - .5) * 2, y = w.waterAt(x, z); if (y === null) continue; const g = at(x, z), r = R() * 3; g.box(x, y - .02, z, .13, .04, .13, r, [.45, .32, .2], L.wood); g.box(x, y + .02, z, .095, .2, .095, r, [1, .52, .16], L.glow); if (i === 0) lamps.autumnA.push({ x, z, r: 4, c: [1, .6, .24], i: .4 }) } }
    // Hanabata: rows on both sides of the promenade
    for (let z = 632; z < 698; z += 2.1) for (const x of [-268.5, -238, -208.5]) if (clear(x, z)) drift(x + Math.sin(z * .21) * 1.2, z, 6, 'autumnB')
    for (const c of chunks.values()) put(autumn, c, mats.solid, 260, false) }
  const dress = () => { spring.visible = season.now === 'spring'; autumn.visible = season.now === 'autumn' }; dress(); return { group, lamps, dress }
}
