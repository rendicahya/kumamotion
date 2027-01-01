// Wheels turned on a lathe: tyre, rim, spokes and brake disc, round at every distance. The outer side faces +X, the axle runs along X.
import { ROLE, type RawMesh } from './coach'
type C3 = readonly [number, number, number]; type P3 = [number, number, number]
const TIRE: C3 = [.2, .2, .205], GROOVE: C3 = [.1, .1, .1], WELL: C3 = [.07, .07, .075], BRAKE: C3 = [.36, .36, .36], NUT: C3 = [.42, .42, .43]
/** Radii are fractions of the rim radius, widths are metres. Spokes run from ra to rb; a pressed-steel wheel is one with broad spokes and small gaps. */
export interface WheelStyle { w: number; rim: number; n: number; ra: number; rb: number; /** half width of a spoke at hub and rim; negative: half width of the gap between spokes */ w0: number; w1: number; flare?: number; /** spokes in pairs, this far apart (radians) at hub and rim */ pair?: [number, number]; /** how far out hub and rim edge of the face sit, 0 centre … 1 outer edge */ fa: number; fb: number; c: C3; lip?: C3; nuts?: number; cap?: number; capC?: C3; capH?: number }
export const WHEELS: Record<string, WheelStyle> = {
  keitruck: { w: .15, rim: .66, n: 12, ra: .62, rb: .78, w0: -.017, w1: -.017, fa: .5, fb: .34, c: [.92, .92, .9], nuts: 4, cap: .2, capH: .022 },
  keivan: { w: .15, rim: .67, n: 14, ra: .72, rb: .87, w0: -.012, w1: -.013, fa: .74, fb: .66, c: [.98, .98, .98], cap: .3, capH: .006 },
  keicar: { w: .155, rim: .7, n: 7, ra: .3, rb: .88, w0: .021, w1: .024, flare: .012, fa: .62, fb: .76, c: [1, 1, 1], nuts: 4, cap: .16, capH: .01 },
  hatch: { w: .19, rim: .69, n: 10, ra: .28, rb: .9, w0: .011, w1: .011, flare: .007, pair: [.3, .2], fa: .56, fb: .78, c: [.9, .9, .92], nuts: 5, cap: .15, capH: .008 },
  suv: { w: .225, rim: .66, n: 5, ra: .32, rb: .88, w0: .032, w1: .036, flare: .02, fa: .6, fb: .78, c: [1, 1, 1], nuts: 5, cap: .17, capH: .012 },
  truck: { w: .2, rim: .66, n: 8, ra: .56, rb: .76, w0: -.02, w1: -.024, fa: .62, fb: .3, c: [.9, .9, .88], nuts: 6, cap: .3, capH: .05, capC: [.3, .3, .31] },
  bus: { w: .27, rim: .6, n: 10, ra: .6, rb: .78, w0: -.024, w1: -.028, fa: .66, fb: .22, c: [.95, .95, .94], nuts: 10, cap: .3, capH: .06, capC: [.45, .45, .46] },
  sedan86: { w: .175, rim: .66, n: 8, ra: .5, rb: .78, w0: -.016, w1: -.022, fa: .55, fb: .62, c: [.95, .95, .95], nuts: 5, cap: .22, capH: .014 },
  sedan10: { w: .19, rim: .69, n: 5, ra: .28, rb: .9, w0: .02, w1: .017, flare: .018, fa: .52, fb: .8, c: [1, 1, 1], nuts: 5, cap: .15, capH: .01 },
  mzsedan: { w: .205, rim: .71, n: 10, ra: .3, rb: .91, w0: .012, w1: .01, flare: .008, fa: .54, fb: .8, c: [.62, .63, .65], lip: [.8, .8, .82], nuts: 5, cap: .15, capH: .008 },
  mark2: { w: .2, rim: .66, n: 5, ra: .34, rb: .87, w0: .034, w1: .026, flare: .02, fa: .6, fb: .78, c: [1, 1, .99], nuts: 5, cap: .18, capH: .012 },
  ae86: { w: .185, rim: .67, n: 8, ra: .28, rb: .86, w0: .013, w1: .013, flare: .008, fa: .42, fb: .5, c: [.36, .36, .37], lip: [1, 1, 1], nuts: 4, cap: .15, capH: .016, capC: [.8, .8, .8] },
  crown: { w: .195, rim: .69, n: 12, ra: .34, rb: .9, w0: .012, w1: .014, flare: .008, fa: .62, fb: .8, c: [1, 1, 1], nuts: 5, cap: .17, capH: .01 },
}
export class Lathe {
  readonly m: RawMesh = { p: [], n: [], u: [], c: [], r: [], i: [] }
  /** Four corners in any order round the quad, turned to face the side its normals point to. */
  quad(q: P3[], ns: P3[], c: C3, role: number) {
    const [a, b, , d] = q, e = q[2], x = [e[0] - a[0], e[1] - a[1], e[2] - a[2]], y = [d[0] - b[0], d[1] - b[1], d[2] - b[2]], g = [x[1] * y[2] - x[2] * y[1], x[2] * y[0] - x[0] * y[2], x[0] * y[1] - x[1] * y[0]], s = ns.reduce((t, n) => t + n[0] * g[0] + n[1] * g[1] + n[2] * g[2], 0), o = this.m.p.length / 3
    q.forEach((p, k) => { this.m.p.push(...p); this.m.n.push(...ns[k]); this.m.u.push(.5, .5); this.m.c.push(c[0] * 255, c[1] * 255, c[2] * 255); this.m.r.push(role, 0) })
    if (s >= 0) this.m.i.push(o, o + 1, o + 2, o, o + 2, o + 3); else this.m.i.push(o, o + 2, o + 1, o, o + 3, o + 2)
  }
  /** Turns an (x, radius) profile round the axle. Walking outwards along a face it looks to +X, so a tyre is drawn from its outer bead over the tread. */
  turn(prof: [number, number][], seg: number, c: C3, role = 0, a0 = 0) {
    const N = prof.map((_, i) => { const a = prof[Math.max(0, i - 1)], b = prof[Math.min(prof.length - 1, i + 1)], dx = b[0] - a[0], dr = b[1] - a[1], l = Math.hypot(dx, dr) || 1; return [dr / l, -dx / l] })
    for (let k = 0; k < seg; k++) { const a = a0 + k / seg * Math.PI * 2, b = a0 + (k + 1) / seg * Math.PI * 2, P = (i: number, t: number): P3 => [prof[i][0], Math.sin(t) * prof[i][1], Math.cos(t) * prof[i][1]], M = (i: number, t: number): P3 => [N[i][0], Math.sin(t) * N[i][1], Math.cos(t) * N[i][1]]; for (let i = 0; i + 1 < prof.length; i++) this.quad([P(i, a), P(i, b), P(i + 1, b), P(i + 1, a)], [M(i, a), M(i, b), M(i + 1, b), M(i + 1, a)], c, role) }
  }
}
export function carWheel(R: number, s: WheelStyle, far = false): RawMesh {
  const L = new Lathe(), seg = far ? 20 : 40, h = s.w / 2, Q = R * s.rim, S = R - Q, back = -h * .2, lip = s.lip ?? s.c, dim = (c: C3, k: number): C3 => [c[0] * k, c[1] * k, c[2] * k], P = ROLE.paint
  L.turn(far ? [[h * .82, Q], [h, Q + S * .5], [h * .84, Q + S * .95], [h * .6, R], [-h * .6, R], [-h, Q + S * .5], [-h * .8, Q * .8]] : [[h * .8, Q * .995], [h * .95, Q + S * .16], [h, Q + S * .45], [h * .97, Q + S * .76], [h * .86, Q + S * .95], [h * .64, R], [0, R + .001], [-h * .64, R], [-h * .86, Q + S * .95], [-h, Q + S * .45], [-h * .8, Q * .8]], seg, TIRE)
  if (!far) for (const x of [-.36, 0, .36]) L.turn([[h * x + .004, R + .0018], [h * x - .004, R + .0018]], seg, GROOVE)
  L.turn([[back, 0], [back, Q * .93]], seg, WELL); L.turn([[back, Q * .9], [h * .72, Q * .93]], seg, dim(lip, .5), P); L.turn(far ? [[h * .72, Q * .93], [h * .84, Q]] : [[h * .72, Q * .93], [h * .85, Q * .95], [h * .88, Q * .975], [h * .8, Q * 1.005]], seg, lip, P)
  const f = (r: number) => h * (s.fa + (s.fb - s.fa) * Math.max(0, Math.min(1, (r / Q - s.ra) / (s.rb - s.ra)))), ra = Q * s.ra, rb = Q * s.rb, dep = Math.min(.034, h * .3)
  if (!far) L.turn([[back + .012, Q * .3], [back + .012, Q * .74]], 28, BRAKE)
  // the face: hub, rim ring, and what joins them
  const cr = Q * (s.cap ?? .18), ch = s.capH ?? .01, cc = s.capC ?? s.c, H = f(ra); L.turn([[H, cr], [H, ra]], seg, s.c, P); L.turn(far ? [[H + ch, 0], [H + ch, cr * .8], [H, cr]] : [[H + ch, 0], [H + ch * .95, cr * .55], [H + ch * .8, cr * .85], [H, cr]], far ? 10 : 24, cc, P); L.turn([[f(rb), rb], [h * .7, Q * .935]], seg, s.c, P)
  if (!far) { L.turn([[H, ra], [H - dep, ra]], seg, dim(s.c, .6), P); L.turn([[f(rb) - dep, rb], [f(rb), rb]], seg, dim(s.c, .6), P) }
  const K = far ? 1 : 6, steel = s.w0 < 0, bev = steel ? .0015 : .005
  for (let k = 0; k < s.n; k++) {
    const mid = s.pair ? Math.floor(k / 2) * Math.PI * 4 / s.n : k * Math.PI * 2 / s.n, side = s.pair ? (k & 1 ? 1 : -1) : 0
    const row = (j: number) => { const t = j / K, r = ra - .003 + (rb - ra + .006) * t, w = s.w0 + (s.w1 - s.w0) * t, fl = (s.flare ?? 0) * (Math.max(0, 1 - t / .3) ** 2 + Math.max(0, (t - .7) / .3) ** 2), g = w + fl, half = steel ? Math.PI / s.n + g / r : g / r, a = mid + side * (s.pair ? s.pair[0] + (s.pair[1] - s.pair[0]) * t : 0); return { r, half, a, x: f(r) } }
    const pt = (o: ReturnType<typeof row>, u: number, x: number): P3 => { const a = o.a + o.half * u; return [x, Math.sin(a) * o.r, Math.cos(a) * o.r] }, nn = (o: ReturnType<typeof row>, u: number, k: number): P3 => { const a = o.a + o.half * u, l = Math.hypot(1, k); return [1 / l, Math.cos(a) * k / l, -Math.sin(a) * k / l] }
    for (let j = 0; j < K; j++) { const A = row(j), B = row(j + 1); if (far) { L.quad([pt(A, -1, A.x), pt(A, 1, A.x), pt(B, 1, B.x), pt(B, -1, B.x)], [nn(A, -1, 0), nn(A, 1, 0), nn(B, 1, 0), nn(B, -1, 0)], s.c, P); continue }
      for (const [u, v, su, sv, nu, nv] of steel ? [[-1, -.93, bev, 0, -.6, 0], [-.93, .93, 0, 0, 0, 0], [.93, 1, 0, bev, 0, .6]] : [[-1, -.55, bev, 0, -.9, -.12], [-.55, .55, 0, 0, -.12, .12], [.55, 1, 0, bev, .12, .9]]) L.quad([pt(A, u, A.x - su), pt(A, v, A.x - sv), pt(B, v, B.x - sv), pt(B, u, B.x - su)], [nn(A, u, nu), nn(A, v, nv), nn(B, v, nv), nn(B, u, nu)], s.c, P)
      for (const e of [-1, 1]) { const n = (o: ReturnType<typeof row>): P3 => { const a = o.a + o.half * e; return [0, Math.cos(a) * e, -Math.sin(a) * e] }; L.quad([pt(A, e, A.x - bev), pt(B, e, B.x - bev), pt(B, e, B.x - dep), pt(A, e, A.x - dep)], [n(A), n(B), n(B), n(A)], dim(s.c, .7), P) } }
  }
  if (!far && s.nuts) for (let k = 0; k < s.nuts; k++) { const a = (k + .5) / s.nuts * Math.PI * 2, d = (cr + ra) / 2, y = Math.sin(a) * d, z = Math.cos(a) * d, r = Math.min(.0095, (ra - cr) * .36), x = H + .009; for (let j = 0; j < 6; j++) { const p = j / 6 * Math.PI * 2, q = (j + 1) / 6 * Math.PI * 2, U = (t: number, X: number): P3 => [X, y + Math.sin(t) * r, z + Math.cos(t) * r], nx: P3 = [1, 0, 0], np = (t: number): P3 => [0, Math.sin(t), Math.cos(t)]; L.quad([[x, y, z], U(p, x), U(q, x), [x, y, z]], [nx, nx, nx, nx], NUT, 0); L.quad([U(p, H), U(q, H), U(q, x), U(p, x)], [np(p), np(q), np(q), np(p)], NUT, 0) } }
  return L.m
}
/** Spoked wheel of a bicycle or motorcycle for the middle distance and beyond; the packed models have their own up close. */
export function wireWheel(R: number, tube: number, rim: number, hub: number, spokes: number): RawMesh {
  const L = new Lathe(), T: [number, number][] = [], M = 6, A: C3 = [.95, .95, .95], c = R - tube * 1.08; for (let k = 0; k <= M; k++) { const a = -Math.PI * .5 + k / M * Math.PI * 2; T.push([-Math.sin(a) * -tube, c - Math.cos(a) * -tube * 1.08]) }
  T.reverse(); L.turn(T, 24, TIRE); const x = tube * .72; L.turn([[-x, rim], [x, rim]], 24, A, ROLE.chrome); L.turn([[x, rim], [x, c]], 24, A, ROLE.chrome); L.turn([[-x, c], [-x, rim]], 24, A, ROLE.chrome)
  const w = hub > .05 ? .0042 : .0028; for (let k = 0; k < spokes; k++) { const a = k / spokes * Math.PI * 2, b = a + (k & 1 ? .32 : -.32), s = k & 2 ? 1 : -1, X = s * tube * .9, dir = (t: number, r: number, o: number, X: number): P3 => [X, Math.sin(t) * r + Math.cos(t) * o, Math.cos(t) * r - Math.sin(t) * o]; for (const e of [1, -1]) { const n: P3 = [e, 0, 0]; L.quad([dir(b, hub, -w, X), dir(b, hub, w, X), dir(a, rim, w, 0), dir(a, rim, -w, 0)], [n, n, n, n], [.52, .52, .53], 0) } }
  const H = tube * 1.3; L.turn([[H, 0], [H, hub], [-H, hub], [-H, 0]], 10, [.7, .7, .7], 0); return L.m
}
