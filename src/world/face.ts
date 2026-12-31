// Drawing kit for buildings modelled from photos: one wall at a time, in metres along the wall and above sea level.
import * as THREE from 'three'
import { L, type Geo, type RGB } from '../gfx/solid'
import type { Collider } from './collide'
import type { World } from './data'
export type P2 = [number, number]
export type P3 = [number, number, number]
/** u0, u1, v0, v1 on the wall */
export type Hole = [number, number, number, number]
export const PANE: RGB = [.18, .2, .21], CURTAIN: RGB = [.72, .72, .7], LAMPLIT: RGB = [.96, .84, .62]
/** A wall from A (left) to B (right) as seen from outside. */
export class Face {
  readonly len: number; readonly ex: number; readonly ez: number; readonly nx: number; readonly nz: number; readonly r: number
  constructor(readonly g: Geo, readonly A: P2, readonly B: P2) { this.len = Math.hypot(B[0] - A[0], B[1] - A[1]); this.ex = (B[0] - A[0]) / this.len; this.ez = (B[1] - A[1]) / this.len; this.nx = -this.ez; this.nz = this.ex; this.r = Math.atan2(this.nx, this.nz) }
  P(u: number, y: number, d = 0): P3 { return [this.A[0] + this.ex * u + this.nx * d, y, this.A[1] + this.ez * u + this.nz * d] }
  q(u0: number, u1: number, v0: number, v1: number, d: number, c: RGB, l: number = L.plain) { if (u1 - u0 > .004 && v1 - v0 > .004) this.g.quad(this.P(u0, v0, d), this.P(u1, v0, d), this.P(u1, v1, d), this.P(u0, v1, d), c, l, [u0, v0, u1, v1]) }
  /** Box standing out from depth d0 to d1. */
  bar(u0: number, u1: number, v0: number, v1: number, d0: number, d1: number, c: RGB, l: number = L.plain) {
    const g = this.g, P = (u: number, y: number, d: number) => this.P(u, y, d); this.q(u0, u1, v0, v1, d1, c, l)
    g.quad(P(u0, v1, d1), P(u1, v1, d1), P(u1, v1, d0), P(u0, v1, d0), c, l); g.quad(P(u0, v0, d0), P(u1, v0, d0), P(u1, v0, d1), P(u0, v0, d1), c, l); g.quad(P(u1, v0, d1), P(u1, v0, d0), P(u1, v1, d0), P(u1, v1, d1), c, l); g.quad(P(u0, v0, d0), P(u0, v0, d1), P(u0, v1, d1), P(u0, v1, d0), c, l)
  }
  /** Wall with real openings, their sides running back by `deep`. */
  cut(u0: number, u1: number, v0: number, v1: number, holes: Hole[], c: RGB, l: number = L.plain, deep = .16, side: RGB = c, d = 0) {
    const g = this.g, P = (u: number, y: number, o: number) => this.P(u, y, o), H = holes.filter(h => h[1] > u0 && h[0] < u1 && h[3] > v0 && h[2] < v1).sort((a, b) => a[0] - b[0]), vs = [...new Set([v0, v1, ...H.flatMap(h => [h[2], h[3]])])].filter(v => v >= v0 && v <= v1).sort((a, b) => a - b)
    for (let i = 0; i + 1 < vs.length; i++) { const m = (vs[i] + vs[i + 1]) / 2; let u = u0; for (const h of H) if (h[2] < m && h[3] > m) { this.q(u, h[0], vs[i], vs[i + 1], d, c, l); u = Math.max(u, h[1]) } this.q(u, u1, vs[i], vs[i + 1], d, c, l) }
    if (deep > 0) for (const [a, b, s, t] of H) { const D = d - deep; g.quad(P(a, s, d), P(a, s, D), P(a, t, D), P(a, t, d), side, l); g.quad(P(b, s, D), P(b, s, d), P(b, t, d), P(b, t, D), side, l); g.quad(P(a, t, D), P(b, t, D), P(b, t, d), P(a, t, d), side, l); g.quad(P(a, s, d), P(b, s, d), P(b, s, D), P(a, s, D), side, l) }
  }
  /** Glass with a frame and n leaves. A few leaves have the curtain drawn, a few rooms stay lit after dark. */
  pane(u0: number, u1: number, v0: number, v1: number, o: { d?: number; n?: number; bars?: number[]; frame?: RGB; t?: number; R?: () => number; cur?: number; lit?: number; curtain?: RGB; glass?: RGB } = {}) {
    const d = o.d ?? -.14, n = o.n ?? 2, f = o.frame ?? [.36, .33, .3], t = o.t ?? .05, R = o.R ?? (() => 1), k = o.curtain ?? CURTAIN; this.q(u0, u1, v0, v1, d, o.glass ?? PANE, L.glass)
    const lit = R() < (o.lit ?? 0); for (let i = 0; i < n; i++) { const a = u0 + (u1 - u0) * i / n, b = u0 + (u1 - u0) * (i + 1) / n; if (lit) this.q(a, b, v0, v1, d + .012, LAMPLIT, L.room); else if (R() < (o.cur ?? .4)) { const s = .55 + R() * .45, left = R() < .5; this.q(left ? a : b - (b - a) * s, left ? a + (b - a) * s : b, v0, v1, d + .012, [k[0] * (.86 + R() * .14), k[1] * (.86 + R() * .14), k[2] * (.86 + R() * .14)], L.paint) } }
    const F = (a: number, b: number, s: number, e: number, q = .03) => this.q(a, b, s, e, d + q, f, L.paint); F(u0, u1, v0, v0 + t); F(u0, u1, v1 - t, v1); F(u0, u0 + t, v0, v1); F(u1 - t, u1, v0, v1); for (let i = 1; i < n; i++) { const u = u0 + (u1 - u0) * i / n; F(u - t / 2, u + t / 2, v0, v1, .035) } for (const b of o.bars ?? []) { const v = v0 + (v1 - v0) * b; F(u0, u1, v - t / 2, v + t / 2, .035) }
  }
}
/** Corner points in the order in which Face wants them. */
export const outward = (l: P2[]): P2[] => { let s = 0; for (let i = 0; i < l.length; i++) { const a = l[i], b = l[(i + 1) % l.length]; s += a[0] * b[1] - b[0] * a[1] } return s > 0 ? [...l].reverse() : l }
export function lid(g: Geo, ring: P2[], y: number, c: RGB, lay: number = L.concrete) {
  const v = ring.map(p => new THREE.Vector2(p[0], p[1])); for (const [a, b, d] of THREE.ShapeUtils.triangulateShape(v, [])) { const A = v[a], B = v[b], D = v[d], up = (B.y - A.y) * (D.x - A.x) - (B.x - A.x) * (D.y - A.y) > 0, p = (q: THREE.Vector2): P3 => [q.x, y, q.y]; if (up) g.tri(p(A), p(B), p(D), c, lay); else g.tri(p(A), p(D), p(B), c, lay) }
}
/** Upright block over any outline: a roof, a solid wall for the feet, and one call per side to draw it. */
export function block(g: Geo, col: Collider, l: P2[], y0: number, y1: number, roof: RGB, draw: (f: Face, i: number) => void, lay: number = L.concrete) {
  const R = outward(l); lid(g, R, y1, roof, lay); R.forEach((a, i) => { const b = R[(i + 1) % R.length]; if (Math.hypot(b[0] - a[0], b[1] - a[1]) < .05) return; draw(new Face(g, a, b), i); col.addSeg({ ax: a[0], az: a[1], bx: b[0], bz: b[1], y0: y0 - 2, y1 }) })
}
/** Outline and ground level of the surveyed building whose corners average nearest to x, z. */
export function survey(w: World, x: number, z: number): { ring: P2[]; g: number; t: number } {
  let best = 1e9, out = { ring: [] as P2[], g: 0, t: 0 }
  for (const b of w.j.buildings) for (const p of b.p) { const l = p.l[0], n = l.length / 4; if (Math.abs(l[0] / 100 - x) > 150 || Math.abs(l[1] / 100 - z) > 150) continue; let cx = 0, cz = 0; for (let i = 0; i < l.length; i += 4) { cx += l[i] / 100 / n; cz += l[i + 1] / 100 / n } const d = Math.hypot(cx - x, cz - z); if (d < best) { best = d; out = { ring: Array.from({ length: n }, (_, i): P2 => [l[i * 4] / 100, l[i * 4 + 1] / 100]), g: p.g, t: p.t } } }
  return out
}
/** The same along a bent line, as one body: height and half width in metres. */
export function hedgeRow(g: Geo, pts: P2[], h: number, hw: number, c: RGB, R: () => number, y: (x: number, z: number) => number) {
  const acc = [0]; for (let i = 1; i < pts.length; i++) acc.push(acc[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1])); const len = acc[acc.length - 1], n = Math.max(3, Math.round(len / .62)), prof = [[1, -.1], [1.03, .5], [.84, .87], [.4, 1.03], [-.4, 1.03], [-.84, .87], [-1.03, .5], [-1, -.1]], m = prof.length, ns: P3[][] = []
  const cut = (i: number): P3[] => { const u = len * i / n; let k = 1; while (k < pts.length - 1 && acc[k] < u) k++; const a = pts[k - 1], b = pts[k], t = (u - acc[k - 1]) / (acc[k] - acc[k - 1] || 1), l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, ex = (b[0] - a[0]) / l, ez = (b[1] - a[1]) / l, x = a[0] + (b[0] - a[0]) * t, z = a[1] + (b[1] - a[1]) * t, end = i === 0 || i === n, w = end ? .62 : 1, Y = y(x, z), big = 1 + (R() - .5) * .16; ns.push(prof.map(([s, v], k): P3 => { const up = k > 1 && k < 6 ? v * v : .15, q = s * (k > 2 && k < 5 ? .7 : 1), e = i === 0 ? -.8 : i === n ? .8 : 0, L = Math.hypot(q, up, e) || 1; return [(-ez * q + ex * e) / L, up / L, (ex * q + ez * e) / L] })); return prof.map(([s, v]): P3 => { const o = s * hw * w * (1 + (R() - .5) * .14); return [x - ez * o + ex * (R() - .5) * .12, Y + v * h * big * (end && v > .4 ? .8 : 1) * (v > 0 ? 1 + (R() - .5) * .1 : 1), z + ex * o + ez * (R() - .5) * .12] }) }
  let p = cut(0); const cap = (q: P3[], rev: boolean) => { for (let k = 1; k + 1 < m; k++) if (rev) g.tri(q[0], q[k + 1], q[k], c, L.hedge); else g.tri(q[0], q[k], q[k + 1], c, L.hedge) }; cap(p, false)
  for (let i = 1; i <= n; i++) { const q = cut(i), u0 = len * (i - 1) / n, u1 = len * i / n; for (let k = 0; k + 1 < m; k++) g.quadN([p[k], q[k], q[k + 1], p[k + 1]], [ns[i - 1][k], ns[i][k], ns[i][k + 1], ns[i - 1][k + 1]], [u0, k * .3, u1, k * .3, u1, k * .3 + .3, u0, k * .3 + .3], c, L.hedge); p = q } cap(p, true)
}
/** Clipped shrubs along a line: a rounded, slightly uneven body instead of a box. `y` gives the ground. */
export function shrubs(g: Geo, a: P2, b: P2, h: number, hw: number, c: RGB, R: () => number, y: (x: number, z: number) => number) {
  const len = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(2, Math.round(len / .55)), ex = (b[0] - a[0]) / len, ez = (b[1] - a[1]) / len, prof = [[1, -.2], [1.04, .45], [.86, .84], [.45, 1.02], [-.45, 1.02], [-.86, .84], [-1.04, .45], [-1, -.2]], m = prof.length
  const cut = (i: number): P3[] => { const u = len * i / n, end = i === 0 || i === n, k = end ? .72 : 1, x = a[0] + ex * u, z = a[1] + ez * u, t = y(x, z); return prof.map(([s, v]): P3 => { const o = s * hw * k * (1 + (R() - .5) * .16); return [x - ez * o + ex * (R() - .5) * .1, t + v * h * (end && v > .5 ? .86 : 1) * (v > 0 ? 1 + (R() - .5) * .1 : 1), z + ex * o + ez * (R() - .5) * .1] }) }
  let p = cut(0); const cap = (q: P3[], rev: boolean) => { for (let k = 1; k + 1 < m; k++) if (rev) g.tri(q[0], q[k + 1], q[k], c, L.hedge); else g.tri(q[0], q[k], q[k + 1], c, L.hedge) }; cap(p, false)
  for (let i = 1; i <= n; i++) { const q = cut(i), u0 = len * (i - 1) / n, u1 = len * i / n; for (let k = 0; k + 1 < m; k++) g.quad(p[k], q[k], q[k + 1], p[k + 1], c, L.hedge, [u0, k * .4, u1, k * .4 + .4]); p = q } cap(p, true)
}