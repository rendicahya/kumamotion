// A line through measured points, looked up in metres along it (s) and across it (e, positive to the left of travel): the frame in which roads, levees and banks are laid out.
import { Path, clamp } from '../core/mathx'
import type { P2 } from './face'
export type Tab = readonly (readonly [number, number])[]
/** Value of a table at s, straight between its rows. */
export const tab = (t: Tab, s: number) => { if (s <= t[0][0]) return t[0][1]; for (let i = 1; i < t.length; i++) if (s <= t[i][0]) { const [a, u] = t[i - 1], [b, v] = t[i]; return u + (v - u) * (s - a) / (b - a) } return t[t.length - 1][1] }
export class Axis {
  readonly n: number; private o: Float64Array
  constructor(L: readonly P2[]) {
    const l: number[] = []; for (let i = 0; i + 1 < L.length; i++) { const [a, b, c, d] = [L[Math.max(0, i - 1)], L[i], L[i + 1], L[Math.min(L.length - 1, i + 2)]]; for (let k = 0; k < 12; k++) { const t = k / 12, f = (q: 0 | 1) => .5 * (2 * b[q] + (c[q] - a[q]) * t + (2 * a[q] - 5 * b[q] + 4 * c[q] - d[q]) * t * t + (3 * b[q] - a[q] - 3 * c[q] + d[q]) * t ** 3); l.push(f(0), f(1)) } } l.push(...L[L.length - 1])
    const p = new Path(l), n = this.n = Math.floor(p.length), o = this.o = new Float64Array((n + 1) * 4); for (let i = 0; i <= n; i++) o.set(p.smoothAt(i, 4), i * 4)
  }
  /** Point and direction; goes on straight beyond both ends. */
  axis(s: number): [x: number, z: number, dx: number, dz: number] { const i = clamp(Math.floor(s), 0, this.n - 1), t = s - i, o = this.o, k = i * 4, m = clamp(t), x = o[k + 2] + (o[k + 6] - o[k + 2]) * m, z = o[k + 3] + (o[k + 7] - o[k + 3]) * m, l = Math.hypot(x, z); return [o[k] + (o[k + 4] - o[k]) * t, o[k + 1] + (o[k + 5] - o[k + 1]) * t, x / l, z / l] }
  at(s: number, e: number): P2 { const [x, z, dx, dz] = this.axis(s); return [x + dz * e, z - dx * e] }
  /** Along and across for a point. */
  loc(x: number, z: number): [s: number, e: number] {
    let b = 1e9, s = 0; for (let i = 0; i <= this.n; i += 8) { const d = (this.o[i * 4] - x) ** 2 + (this.o[i * 4 + 1] - z) ** 2; if (d < b) { b = d; s = i } }
    const s0 = s; let e = 0; for (let k = 0; k < 4; k++) { const [X, Z, dx, dz] = this.axis(s), a = x - X, c = z - Z; s += a * dx + c * dz; e = a * dz - c * dx }
    const q = this.at(s, e); if (Math.hypot(q[0] - x, q[1] - z) > .4 || Math.abs(s - s0) > 30 && s0 > 0 && s0 < this.n - 8) return [s0, (e < 0 ? -1 : 1) * Math.sqrt(b)] /* far off the line, on the inside of a bend */
    return [s, e]
  }
  /** Turn of a box whose local z runs along the line. */
  yaw(s: number) { const d = this.axis(s); return Math.atan2(d[2], d[3]) }
  /** Points along it at an offset that may change on the way. */
  line(s: number, t: number, e: (s: number) => number, st = 4): number[] { const n = Math.max(1, Math.round(Math.abs(t - s) / st)), l: number[] = []; for (let i = 0; i <= n; i++) { const q = s + (t - s) * i / n; l.push(...this.at(q, e(q))) } return l }
}
