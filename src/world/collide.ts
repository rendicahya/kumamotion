// 2-D collision world: wall segments and round posts with vertical extents, in a uniform grid.
import { segDist } from '../core/mathx'
export interface Seg { ax: number; az: number; bx: number; bz: number; y0: number; y1: number }
export interface Post { x: number; z: number; r: number; y0: number; y1: number; hp?: number; id?: number }
const C = 8, cells = () => ({ a: new Array<number[] | undefined>(1 << 20).fill(undefined), get(k: number) { return this.a[k] }, set(k: number, v: number[]) { this.a[k] = v } })
const NONE: number[] = []
export class Collider {
  private segs: Seg[] = []; private g = cells(); private posts: Post[] = []; private pg = cells(); private stamp = new Int32Array(4096); private tick = 0; private rMax = 0
  /** The same walls again, listed in exactly the cells they pass through: quick to look up when all that matters is whether a spot is clear. */
  private x = cells(); private key(i: number, j: number) { return ((i + 512) & 1023) << 10 | (j + 512) & 1023 }
  addSeg(s: Seg) {
    const id = this.segs.push(s) - 1, L = Math.hypot(s.bx - s.ax, s.bz - s.az), n = Math.max(1, Math.ceil(L / (C * .5))); let pk = -1
    for (let k = 0; k <= n; k++) { const t = k / n, q = this.key(Math.floor((s.ax + (s.bx - s.ax) * t) / C), Math.floor((s.az + (s.bz - s.az) * t) / C)); if (q === pk) continue; pk = q; const a = this.g.get(q); if (!a) this.g.set(q, [id]); else if (a[a.length - 1] !== id) a.push(id) }
    const e = 1e-6, x0 = Math.min(s.ax, s.bx) - e, x1 = Math.max(s.ax, s.bx) + e, z0 = Math.min(s.az, s.bz) - e, z1 = Math.max(s.az, s.bz) + e, dx = s.bx - s.ax, dz = s.bz - s.az, nx = Math.abs(dz), nz = Math.abs(dx)
    for (let i = Math.floor(x0 / C); i <= Math.floor(x1 / C); i++) for (let j = Math.floor(z0 / C); j <= Math.floor(z1 / C); j++) { const cx = (i + .5) * C, cz = (j + .5) * C; if (Math.abs((cx - s.ax) * dz - (cz - s.az) * dx) > (nx + nz) * (C / 2 + e) + e) continue; const q = this.key(i, j), a = this.x.get(q); if (a) a.push(id); else this.x.set(q, [id]) }  }
  addPost(p: Post): Post { if (p.r > this.rMax) this.rMax = p.r; const id = this.posts.push(p) - 1, q = this.key(Math.floor(p.x / C), Math.floor(p.z / C)); const a = this.pg.get(q); if (a) a.push(id); else this.pg.set(q, [id]); return p }
  *near(x: number, z: number, r: number, y: number, h: number): Generator<Seg> {
    const seen = new Set<number>()
    for (let i = Math.floor((x - r) / C) - 1; i <= Math.floor((x + r) / C) + 1; i++) for (let j = Math.floor((z - r) / C) - 1; j <= Math.floor((z + r) / C) + 1; j++) for (const id of this.g.get(this.key(i, j)) ?? []) { if (seen.has(id)) continue; seen.add(id); const s = this.segs[id]; if (s.y1 > y + .35 && s.y0 < y + h) yield s }
  }
  *nearPosts(x: number, z: number, r: number, y: number, h: number): Generator<Post> {
    for (let i = Math.floor((x - r) / C) - 1; i <= Math.floor((x + r) / C) + 1; i++) for (let j = Math.floor((z - r) / C) - 1; j <= Math.floor((z + r) / C) + 1; j++) for (const id of this.pg.get(this.key(i, j)) ?? []) { const p = this.posts[id]; if (p.hp !== undefined && p.hp <= 0) continue; if (p.y1 > y + .2 && p.y0 < y + h) yield p }
  }
  /** Pushes a vertical capsule out of walls/posts; returns the total correction. */
  resolve(p: { x: number; z: number }, r: number, y: number, h: number): { nx: number; nz: number; hit: boolean } {
    let nx = 0, nz = 0, hit = false
    for (let it = 0; it < 3; it++) {
      let moved = false
      for (const s of this.near(p.x, p.z, r, y, h)) { const q = segDist(p.x, p.z, s.ax, s.az, s.bx, s.bz); if (q.d >= r) continue; const cx = s.ax + (s.bx - s.ax) * q.t, cz = s.az + (s.bz - s.az) * q.t; let dx = p.x - cx, dz = p.z - cz; const l = Math.hypot(dx, dz) || 1e-6; if (l < 1e-4) { dx = -(s.bz - s.az); dz = s.bx - s.ax; const m = Math.hypot(dx, dz) || 1; dx /= m; dz /= m } else { dx /= l; dz /= l } const d = r - q.d; p.x += dx * d; p.z += dz * d; nx += dx * d; nz += dz * d; hit = moved = true }
      for (const c of this.nearPosts(p.x, p.z, r + 1.5, y, h)) { const dx = p.x - c.x, dz = p.z - c.z, l = Math.hypot(dx, dz) || 1e-6, d = r + c.r - l; if (d <= 0) continue; p.x += dx / l * d; p.z += dz / l * d; nx += dx / l * d; nz += dz / l * d; hit = moved = true }
      if (!moved) break
    }
    return { nx, nz, hit }
  }
  /** True when a capsule of radius r fits at this spot. */
  free(x: number, z: number, r: number, y: number, h: number): boolean {
    for (let i = Math.floor((x - r) / C); i <= Math.floor((x + r) / C); i++) for (let j = Math.floor((z - r) / C); j <= Math.floor((z + r) / C); j++) { const a = this.x.get(this.key(i, j)); if (a) for (let k = 0; k < a.length; k++) { const s = this.segs[a[k]]; if ((s.ax < s.bx ? s.ax : s.bx) > x + r || (s.ax > s.bx ? s.ax : s.bx) < x - r || (s.az < s.bz ? s.az : s.bz) > z + r || (s.az > s.bz ? s.az : s.bz) < z - r || s.y1 <= y + .35 || s.y0 >= y + h) continue; if (segDist(x, z, s.ax, s.az, s.bx, s.bz).d < r) return false } }
    const R = r + this.rMax
    for (let i = Math.floor((x - R) / C); i <= Math.floor((x + R) / C); i++) for (let j = Math.floor((z - R) / C); j <= Math.floor((z + R) / C); j++) { const a = this.pg.get(this.key(i, j)); if (a) for (let k = 0; k < a.length; k++) { const c = this.posts[a[k]], dx = x - c.x, dz = z - c.z, q = r + c.r; if (dx * dx + dz * dz < q * q && !(c.hp !== undefined && c.hp <= 0) && c.y1 > y + .2 && c.y0 < y + h) return false } }
    return true
  }
  /** First wall hit along a ray (fraction 0..1), respecting wall heights. */
  ray(ax: number, ay: number, az: number, bx: number, by: number, bz: number): { t: number; seg: Seg } | null {
    const L = Math.hypot(bx - ax, bz - az), n = Math.max(1, Math.ceil(L / (C * .5))); if (this.stamp.length < this.segs.length) this.stamp = new Int32Array(this.segs.length * 2); const seen = this.stamp, now = ++this.tick; let best = 2, bs: Seg | null = null
    for (let k = 0; k <= n; k++) { const ci = Math.floor((ax + (bx - ax) * k / n) / C), cj = Math.floor((az + (bz - az) * k / n) / C)
      for (let i = ci - 1; i <= ci + 1; i++) for (let j = cj - 1; j <= cj + 1; j++) for (const id of this.g.get(this.key(i, j)) ?? NONE) { if (seen[id] === now) continue; seen[id] = now; const s = this.segs[id], rx = bx - ax, rz = bz - az, sx = s.bx - s.ax, sz = s.bz - s.az, d = rx * sz - rz * sx; if (Math.abs(d) < 1e-9) continue; const t = ((s.ax - ax) * sz - (s.az - az) * sx) / d, u = ((s.ax - ax) * rz - (s.az - az) * rx) / d; if (t < 0 || t > 1 || u < 0 || u > 1 || t >= best) continue; const y = ay + (by - ay) * t; if (y < s.y0 - .5 || y > s.y1) continue; best = t; bs = s }
      if (bs && best < (k - 1) / n) break }
    return bs ? { t: best, seg: bs } : null
  }
  get count() { return this.segs.length }
}
