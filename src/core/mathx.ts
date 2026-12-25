export const clamp = (v: number, a = 0, b = 1) => v < a ? a : v > b ? b : v
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t
export const damp = (a: number, b: number, k: number, dt: number) => lerp(a, b, 1 - Math.exp(-k * dt))
export const smooth = (a: number, b: number, v: number) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t) }
export const wrapPi = (a: number) => { a = (a + Math.PI) % (Math.PI * 2); return (a < 0 ? a + Math.PI * 2 : a) - Math.PI }
export const dampAngle = (a: number, b: number, k: number, dt: number) => a + wrapPi(b - a) * (1 - Math.exp(-k * dt))
/** Deterministic PRNG (mulberry32). */
export function rng(seed: number) { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296 } }
export const hash = (x: number, y = 0) => { const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return s - Math.floor(s) }
export type V2 = [number, number]
export function pointInPoly(x: number, z: number, l: ArrayLike<number>, stride = 2): boolean {
  let c = false; const n = l.length / stride
  for (let i = 0, j = n - 1; i < n; j = i++) { const xi = l[i * stride], zi = l[i * stride + 1], xj = l[j * stride], zj = l[j * stride + 1]; if ((zi > z) !== (zj > z) && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) c = !c }
  return c
}
export function segDist(px: number, pz: number, ax: number, az: number, bx: number, bz: number): { d: number; t: number } {
  const dx = bx - ax, dz = bz - az, L = dx * dx + dz * dz, t = L ? clamp(((px - ax) * dx + (pz - az) * dz) / L) : 0
  return { d: Math.hypot(px - ax - dx * t, pz - az - dz * t), t }
}
/** Polyline with arclength lookup on a flat [x,z,x,z…] array. */
export class Path {
  readonly n: number; readonly acc: Float32Array; readonly length: number
  constructor(readonly p: ArrayLike<number>) {
    this.n = p.length / 2; this.acc = new Float32Array(this.n)
    for (let i = 1; i < this.n; i++) this.acc[i] = this.acc[i - 1] + Math.hypot(p[i * 2] - p[i * 2 - 2], p[i * 2 + 1] - p[i * 2 - 1])
    this.length = this.acc[this.n - 1]
  }
  seg(d: number): number { let a = 0, b = this.n - 2; while (a < b) { const m = (a + b + 1) >> 1; if (this.acc[m] <= d) a = m; else b = m - 1 } return a }
  /** x, z, tangent x, tangent z at arclength d (clamped). */
  at(d: number, o: number[] = []): number[] {
    d = clamp(d, 0, this.length); const i = this.seg(d), a = i * 2, l = this.acc[i + 1] - this.acc[i] || 1, t = (d - this.acc[i]) / l, dx = this.p[a + 2] - this.p[a], dz = this.p[a + 3] - this.p[a + 1]
    o[0] = this.p[a] + dx * t; o[1] = this.p[a + 1] + dz * t; o[2] = dx / l; o[3] = dz / l; return o
  }
  /** Position with a tangent smoothed over ±s metres — avoids snapping at vertices. */
  smoothAt(d: number, s: number, o: number[] = []): number[] { const a = this.at(d - s), b = this.at(d + s), l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; this.at(d, o); o[2] = (b[0] - a[0]) / l; o[3] = (b[1] - a[1]) / l; return o }
  nearest(x: number, z: number): { d: number; s: number } { let bd = 1e9, bs = 0; for (let i = 0; i < this.n - 1; i++) { const r = segDist(x, z, this.p[i * 2], this.p[i * 2 + 1], this.p[i * 2 + 2], this.p[i * 2 + 3]); if (r.d < bd) { bd = r.d; bs = this.acc[i] + r.t * (this.acc[i + 1] - this.acc[i]) } } return { d: bd, s: bs } }
}
/** Packs plain number lists into byte buffers; Array.from with a callback is about ten times slower. */
export const toI8 = (a: number[]) => { const o = new Int8Array(a.length); for (let i = 0; i < o.length; i++) o[i] = Math.round(a[i] * 127); return o }
export const toU8 = (a: number[]) => { const o = new Uint8ClampedArray(a.length); for (let i = 0; i < o.length; i++) o[i] = a[i] * 255; return new Uint8Array(o.buffer) }
