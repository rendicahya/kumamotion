// The small things along a Japanese kerb: guard pipes, clipped azalea strips, road signs, convex mirrors, post boxes and coin-parking boards.
import * as THREE from 'three'
import { hash, rng } from '../core/mathx'
import { ranged } from '../gfx/range'
import { Geo, L, meshOf, type RGB } from '../gfx/solid'
import { SIGN, SignGeo, type CityMaterials } from './buildings'
import type { Collider } from './collide'
import type { World } from './data'
import { hedgeRow, type P2 } from './face'
type P3 = [number, number, number]
const CELL = 96, DRV = /^(trunk|primary|secondary|tertiary|unclassified|residential)/
/** Round or square plate cut from the sign atlas. */
function plate(g: SignGeo, x: number, y: number, z: number, r: number, nx: number, nz: number, i: number, round: boolean, glow = 0) {
  const q = SIGN.sq[i]; if (!round) { g.rect(x, y, z, r * 2, r * 2, nx, nz, q, glow); return }
  const o = g.p.length / 3, tx = nz, tz = -nx, n = 18, cu = (q[0] + 64) / SIGN.w, cv = (q[1] + 64) / SIGN.h; g.p.push(x, y, z); g.n.push(nx, 0, nz); g.u.push(cu, cv); g.g.push(glow)
  for (let k = 0; k <= n; k++) { const a = k / n * 6.2832, c = Math.cos(a), s = Math.sin(a); g.p.push(x + tx * c * r, y + s * r, z + tz * c * r); g.n.push(nx, 0, nz); g.u.push(cu + c * 61 / SIGN.w, cv - s * 61 / SIGN.h); g.g.push(glow); if (k) g.i.push(o, o + k, o + k + 1) }
}
export function buildKerbside(w: World, col: Collider, mats: CityMaterials, stops: { x: number; z: number }[]): THREE.Group {
  const group = new THREE.Group(), R = rng(2024), cells = new Map<string, Geo>(), scells = new Map<string, SignGeo>(), J = w.j; group.name = 'kerbside'
  const key = (x: number, z: number) => `${Math.floor(x / CELL)},${Math.floor(z / CELL)}`, at = (x: number, z: number) => { const k = key(x, z); let g = cells.get(k); if (!g) cells.set(k, g = new Geo()); return g }, sg = (x: number, z: number) => { const k = key(x, z); let g = scells.get(k); if (!g) scells.set(k, g = new SignGeo()); return g }
  // spots that must stay open, hashed on a 16 m grid: crossings, junctions, stops, driveways
  const open = new Map<number, number[]>(), ck = (x: number, z: number) => Math.floor((x + 3000) / 16) * 1024 + Math.floor((z + 3000) / 16), mark = (x: number, z: number, r: number) => { const k = ck(x, z), a = open.get(k); if (a) a.push(x, z, r); else open.set(k, [x, z, r]) }, clear = (x: number, z: number, m = 0) => { for (const i of [-16, 0, 16]) for (const j of [-16, 0, 16]) { const a = open.get(ck(x + i, z + j)); if (a) for (let k = 0; k < a.length; k += 3) if (Math.hypot(a[k] - x, a[k + 1] - z) < a[k + 2] + m) return false } return true }
  const deg = J.nodes.map(() => 0), wide = J.nodes.map(() => 0); J.edges.forEach(e => { for (const n of [e.a, e.b]) { deg[n]++; if (DRV.test(e.h)) wide[n] = Math.max(wide[n], e.cl, e.cr) } })
  for (const c of J.marks.cw) for (const o of [-.5, -.25, 0, .25, .5]) mark(c.c[0] + c.t[1] * c.w * o, c.c[1] - c.t[0] * c.w * o, 4 + c.d * .5)
  J.nodes.forEach(([x, z], i) => { if (deg[i] > 2) mark(x, z, wide[i] + 4) }); for (const s of stops) mark(s.x, s.z, 11); for (const [x, z] of J.props.bus) mark(x, z, 10); for (const s of w.spots) mark(s.x, s.z, 5); for (const s of w.bare) mark(...s)
  J.edges.forEach((e, i) => { if (!/service|foot|ped|step|path/.test(e.h) || !w.sees(e.p, 30)) return; const p = w.paths[i]; for (let d = 0; d <= p.length; d += 2.5) { const q = p.at(d); mark(q[0], q[1], e.h === 'service' ? 3.2 : 2) } })
  const pole = (x: number, z: number, H: number, c: RGB = [.62, .63, .64], r = .033) => { const y = w.groundAt(x, z); at(x, z).cyl(x, y - .1, z, r, r, H + .1, 7, c, L.metal); col.addPost({ x, z, r: r + .03, y0: y - 1, y1: y + H }); return y }
  const slop = w.half ? .02 : 0 /* the half-size map of the roads is stored to within about 5 cm: no hedge should be lost to that */
  J.edges.forEach((e, ei) => {
    if (!DRV.test(e.h) || e.cv || e.br || !w.sees(e.p, 30)) return; const p = w.paths[ei], name = w.str(e.n); if (p.length < 14 || name === '子飼商店街' || name === '国道3号' && e.p[1] < -2600 /* rails of its own there */) return; const big = /trunk|primary|secondary/.test(e.h), h = hash(e.n * 7.3 + 1, big ? 3 : ei)
    // ---- barriers between pavement and carriageway
    if (e.sw >= 1.7) for (const side of [1, -1]) {
      const strip = e.sw >= 3 && (big ? h < .75 : h < .4), pipe = !strip && h < (big ? .95 : .72); if (!strip && !pipe) continue
      const half = side > 0 ? e.cl : e.cr, off = side * (half + (strip ? .62 : .3)), st = 2, n = Math.floor((p.length - 4) / st), tone: RGB = h * 10 % 1 < .5 ? [.86, .87, .86] : [.33, .25, .2], gone = Math.floor(hash(ei, side) * 9)
      let prev: P3 | null = null, row: { p: P3; nx: number; nz: number }[] = []
      // a planted strip is laid once its whole length is known: a kerb all round, soil, and one hedge in it. Stumps are left out.
      const plant = () => { const l = row; row = []; if (l.length < 3) return; const kerb: RGB = [.62, .61, .58], P = (i: number, o: number, u: number): P3 => { const q = l[i]; return [q.p[0] + q.nx * o, q.p[1] + u, q.p[2] + q.nz * o] }, tone0 = hash(l.length + ei, side), leaf: RGB = [.17 + tone0 * .06, .27 + hash(ei, 5) * .06, .11], h0 = .5 + hash(ei, side + 9) * .14
        for (let i = 1; i < l.length; i++) { const g = at(l[i].p[0], l[i].p[2]); for (const s of [1, -1]) { const a = s > 0 ? i : i - 1, b = s > 0 ? i - 1 : i; g.quad(P(a, .42 * s, -.05), P(b, .42 * s, -.05), P(b, .42 * s, .13), P(a, .42 * s, .13), kerb, L.concrete); g.quad(P(a, .42 * s, .13), P(b, .42 * s, .13), P(b, .3 * s, .13), P(a, .3 * s, .13), kerb, L.concrete) } g.quad(P(i, .3, .115), P(i - 1, .3, .115), P(i - 1, -.3, .115), P(i, -.3, .115), [.27, .22, .17], L.gravel) }
        const g = at(l[0].p[0], l[0].p[2]), e = l.length - 1; for (const [i, s] of [[0, -1], [e, 1]] as const) { const A = P(i, .42 * -s, -.05), B = P(i, .42 * s, -.05), up = (q: P3): P3 => [q[0], q[1] + .18, q[2]]; g.quad(B, A, up(A), up(B), kerb, L.concrete); g.quad(A, B, up(B), up(A), kerb, L.concrete) }
        for (let i = 0; i < e; i += 24) { const part = l.slice(i, i + 25); if (part.length < 2) break; const a = part[0].p, b = part[1].p, c = part[part.length - 1].p, d = part[part.length - 2].p, inset = (p: P3, q: P3, k: number): P2 => [p[0] + (q[0] - p[0]) * k, p[2] + (q[2] - p[2]) * k], pts: P2[] = part.map(o => [o.p[0], o.p[2]]); if (!i) pts[0] = inset(a, b, .16); if (i + 24 >= e) pts[pts.length - 1] = inset(c, d, .16); hedgeRow(at(a[0], a[2]), pts, h0, .33, leaf, R, (x, z) => w.groundAt(x, z) + .02) }
        for (let i = 1; i < l.length; i++) { const a = l[i - 1].p, b = l[i].p; col.addSeg({ ax: a[0], az: a[2], bx: b[0], bz: b[2], y0: Math.min(a[1], b[1]) - 1, y1: b[1] + .5 }) } }
      for (let k = 0; k <= n; k++) {
        const q = p.smoothAt(2 + k * st, 2), x = q[0] + q[3] * off, z = q[1] - q[2] * off, c = w.carriage(x, z), good = (k + gone) % 11 < 9 && c < (strip ? -.42 : -.12) + slop && c > (strip ? -1 : -.75) - slop && w.road(x, z) > (strip ? .9 : .5) - slop && w.live(x, z, 6) && clear(x, z) && col.free(x, z, strip ? .4 : .12, w.groundAt(x, z), 1.2) && !w.inArcade(x, z)
        if (!good) { prev = null; plant(); continue } const y = w.groundAt(x, z), P: P3 = [x, y, z], g = at(x, z)
        if (pipe) { g.cyl(x, y - .05, z, .038, .038, .85, 7, tone, L.paint); if (prev) for (const v of [.42, .76]) g.rod([prev[0], prev[1] + v, prev[2]], [x, y + v, z], .024, tone, L.paint, 5) }
        else { row.push({ p: P, nx: q[3], nz: -q[2] }); continue }
        if (prev) col.addSeg({ ax: prev[0], az: prev[2], bx: x, bz: z, y0: Math.min(prev[1], y) - 1, y1: y + .8 }); prev = P
      } plant()
    }
    // ---- signs for each direction, on the left
    const gap = big ? 150 : 95; if (p.length > 46) for (const dir of e.o ? [1] : [1, -1]) for (let d = 16 + hash(ei, dir + 5) * 22; d < p.length - 12; d += gap) {
      const s = dir > 0 ? d : p.length - d, q = p.smoothAt(s, 2), half = dir > 0 ? e.cl : e.cr; let done = false
      for (let o = half + .38; o < half + 1.3 && !done; o += .3) { const x = q[0] + q[3] * o * dir, z = q[1] - q[2] * o * dir, c = w.carriage(x, z); if (c > -.2 || c < -1.6 || !w.live(x, z, 6) || w.waterAt(x, z) !== null || w.inArcade(x, z) || !col.free(x, z, .14, w.groundAt(x, z), 3)) continue; done = true
        const y = pole(x, z, 2.95), nx = -q[2] * dir, nz = -q[3] * dir, k = hash(x, z), g = sg(x, z), X = x + nx * .05, Z = z + nz * .05, list = big ? (k < .4 ? [1, 3] : k < .75 ? [3] : [1]) : k < .45 ? [2, 3] : k < .8 ? [2] : [3]; list.forEach((i, m) => { plate(g, X, y + 2.62 - m * .66, Z, .3, nx, nz, i, true); at(x, z).box(x + nx * .035, y + 2.42 - m * .66, z + nz * .035, .05, .4, .01, Math.atan2(nx, nz), [.6, .6, .6], L.metal) }) }
    }
  })
  // ---- crossing signs where there are no lights
  for (const c of J.marks.cw) { if (J.signals.some(s => { const Q = J.inter[s.it]; return Math.hypot(Q.c[0] - c.c[0], Q.c[1] - c.c[1]) < Q.r + 14 })) continue; for (const d of [1, -1]) { const lx = c.t[1] * d, lz = -c.t[0] * d; for (let o = c.w / 2 + .4; o < c.w / 2 + 2; o += .3) { const x = c.c[0] + lx * o - c.t[0] * d * 2.6, z = c.c[1] + lz * o - c.t[1] * d * 2.6, k = w.carriage(x, z); if (k > -.2 || k < -1.8 || !w.live(x, z, 6) || !col.free(x, z, .14, w.groundAt(x, z), 3)) continue; const y = pole(x, z, 2.7), nx = -c.t[0] * d, nz = -c.t[1] * d; plate(sg(x, z), x + nx * .05, y + 2.4, z + nz * .05, .33, nx, nz, 6, false); break } } }
  // ---- convex mirrors on blind corners
  J.nodes.forEach(([x, z], i) => {
    if (deg[i] < 3 || wide[i] > 3.4 || wide[i] < 1.2 || hash(i, 77) > .34 || !w.live(x, z, 10)) return
    for (let k = 0; k < 8; k++) { const a = k * .7854 + .39, r0 = wide[i]; for (let r = r0; r < r0 + 3.5; r += .3) { const X = x + Math.sin(a) * r, Z = z + Math.cos(a) * r, rd = w.road(X, Z); if (rd > -.12 || rd < -.7 || w.carriage(X, Z) > -.15 || w.waterAt(X, Z) !== null || !col.free(X, Z, .2, w.groundAt(X, Z), 3)) continue
      const o: RGB = [.93, .38, .05], y = pole(X, Z, 3, o, .045), g = at(X, Z), n = 20, two = hash(i, 8) < .4; for (const s of two ? [-.55, .55] : [0]) { const b = a + Math.PI + s, nx = Math.sin(b), nz = Math.cos(b), tx = nz, tz = -nx, cx = X + nx * .16 + (s ? Math.cos(a) * Math.sign(s) * -.47 : 0), cz = Z + nz * .16 - (s ? Math.sin(a) * Math.sign(s) * -.47 : 0), cy = y + 2.72, D = (q: number, rr: number, f: number): P3 => [cx + tx * Math.cos(q) * rr + nx * f, cy + Math.sin(q) * rr - f * .12, cz + tz * Math.cos(q) * rr + nz * f], N = (q: number, t: number): P3 => { const c = Math.cos(q) * t, v = Math.sin(q) * t - .12, m = Math.sqrt(Math.max(.1, 1 - t * t)); return [nx * m + tx * c, v, nz * m + tz * c] }
        for (let q = 0; q < n; q++) { const u = q / n * 6.2832, v = (q + 1) / n * 6.2832; g.quad(D(u, .43, 0), D(v, .43, 0), D(v, .35, .03), D(u, .35, .03), o, L.paint); g.quad(D(v, .43, 0), D(u, .43, 0), D(u, .2, -.07), D(v, .2, -.07), o, L.paint); for (const [r1, r2] of [[.35, .18], [.18, .001]]) g.quadN([D(u, r1, .03 + (.35 - r1) * .16), D(v, r1, .03 + (.35 - r1) * .16), D(v, r2, .03 + (.35 - r2) * .16), D(u, r2, .03 + (.35 - r2) * .16)], [N(u, r1 * 1.5), N(v, r1 * 1.5), N(v, r2 * 1.5), N(u, r2 * 1.5)], [0, 0, 1, 0, 1, 1, 0, 1], [.8, .84, .88], L.glass) } g.rod([X, y + 2.72, Z], [cx - nx * .06, cy, cz - nz * .06], .025, o, L.paint, 5) } return } }
  })
  // ---- red post boxes at the back of wide pavements, about one every 300 m
  const boxes: number[] = []; J.edges.forEach((e, ei) => { if (!DRV.test(e.h) || e.sw < 2.2 || w.paths[ei].length < 30 || !w.sees(e.p, 30)) return; const p = w.paths[ei], q = p.smoothAt(p.length * .5, 2), sd = hash(ei, 41) < .5 ? 1 : -1, half = sd > 0 ? e.cl : e.cr, o = half + e.sw - .45, x = q[0] + q[3] * o * sd, z = q[1] - q[2] * o * sd; for (let i = 0; i < boxes.length; i += 2) if (Math.hypot(boxes[i] - x, boxes[i + 1] - z) < 290) return; if (Math.hypot(x - 1634, z + 911) < 40 /* the post office there has its own */ || w.road(x, z) < -.3 || w.carriage(x, z) > -1.4 || !w.live(x, z, 10) || !clear(x, z) || !col.free(x, z, .42, w.groundAt(x, z), 1.5)) return; boxes.push(x, z)
    const nx = -q[3] * sd, nz = q[2] * sd, r = Math.atan2(nx, nz), y = w.groundAt(x, z), g = at(x, z), red: RGB = [.72, .06, .05]; g.box(x, y, z, .13, .5, .13, r, [.5, .5, .5], L.paint); g.box(x, y + .5, z, .3, .78, .24, r, red, L.paint, { bottom: true }); g.box(x, y + 1.28, z, .27, .05, .21, r, red, L.paint); g.box(x + nx * .24, y + 1.05, z + nz * .24, .23, .05, .012, r, [.05, .05, .05], L.plain); plate(sg(x, z), x + nx * .25, y + .82, z + nz * .25, .1, nx, nz, 9, false); col.addPost({ x, z, r: .32, y0: y - 1, y1: y + 1.3 }) })
  // ---- coin parking: yellow boards where a row of parked cars meets a street
  const done: number[] = []; for (const [cx, cz] of J.parked) { if (w.road(cx, cz) > -2.2 || Math.hypot(cx - 1071, cz + 685) < 48 /* the supermarket's own */) continue; let near = false; for (let i = 0; i < done.length; i += 2) if (Math.hypot(done[i] - cx, done[i + 1] - cz) < 46) { near = true; break } if (near || J.parked.filter(o => Math.hypot(o[0] - cx, o[1] - cz) < 14).length < 4) continue
    let best: [number, number, number] | null = null; for (let k = 0; k < 24; k++) for (let r = 4; r < 22; r += .7) { const a = k * .2618, x = cx + Math.sin(a) * r, z = cz + Math.cos(a) * r, rd = w.road(x, z); if (rd < -.9 || rd > -.45 || (best && best[2] < r) || !col.free(x, z, .45, w.groundAt(x, z), 3) || !w.live(x, z, 8) || w.waterAt(x, z) !== null) continue; best = [x, z, r] } if (!best) continue; done.push(cx, cz)
    const [x, z] = best, e = .6, gx = w.road(x + e, z) - w.road(x - e, z), gz = w.road(x, z + e) - w.road(x, z - e), l = Math.hypot(gx, gz) || 1, tx = -gz / l, tz = gx / l, r = Math.atan2(tx, tz), y = pole(x, z, 3.2, [.2, .2, .2], .05), g = at(x, z); g.box(x, y + 1.9, z, .48, 1.5, .1, r, [.96, .76, .04], L.paint, { bottom: true }); for (const s of [1, -1]) { plate(sg(x, z), x + tx * s * .11, y + 2.92, z + tz * s * .11, .36, tx * s, tz * s, 8, false, .8); const v = (u: number, h: number): P3 => [x + tx * s * .11 + tz * s * u, y + h, z + tz * s * .11 - tx * s * u]; g.quad(v(-.4, 1.98), v(.4, 1.98), v(.4, 2.2), v(-.4, 2.2), [.12, .12, .13], L.plain); g.quad(v(-.3, 2.03), v(.02, 2.03), v(.02, 2.15), v(-.3, 2.15), [.15, .95, .3], L.glow); for (const h of [2.28, 2.38, 2.48]) g.quad(v(-.4, h), v(.4 - R() * .25, h), v(.4 - R() * .25, h + .05), v(-.4, h + .05), [.1, .1, .1], L.plain) } }
  for (const g of cells.values()) { const m = meshOf(g.build(), mats.solid); if (m) group.add(ranged(m, 230)) }
  for (const g of scells.values()) { const b = g.build(); if (b) { const m = new THREE.Mesh(b, mats.sign); m.receiveShadow = true; m.matrixAutoUpdate = false; group.add(ranged(m, 230)) } }
  return group
}
