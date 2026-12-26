// The pieces every park is put together from: ground patches and paths draped over the terrain, benches, lamps, name stones.
import { Path } from '../core/mathx'
import { L, type Geo, type RGB } from '../gfx/solid'
import { SIGN, type SignGeo } from './buildings'
import type { Collider } from './collide'
import type { World } from './data'
import type { LampSpot } from './lightmap'
const WOOD: RGB = [.5, .37, .26], DARK: RGB = [.22, .22, .23]
/** `g` takes solid things, `d` what lies flat on the ground, `sg` the lettering. */
export function parkKit(w: World, col: Collider, g: Geo, d: Geo, sg: SignGeo, lamps: LampSpot[]) {
  const H = (x: number, z: number) => w.heightAt(x, z)
  /** Star-shaped patch draped over the terrain. */
  const patch = (l: number[], c: RGB, lay: number, up = .035) => {
    const n = l.length / 2; let cx = 0, cz = 0; for (let i = 0; i < n; i++) { cx += l[i * 2] / n; cz += l[i * 2 + 1] / n } const e: number[] = []; for (let i = 0; i < n; i++) { const j = (i + 1) % n, m = Math.max(1, Math.round(Math.hypot(l[j * 2] - l[i * 2], l[j * 2 + 1] - l[i * 2 + 1]) / 1.4)); for (let k = 0; k < m; k++) e.push(l[i * 2] + (l[j * 2] - l[i * 2]) * k / m, l[i * 2 + 1] + (l[j * 2 + 1] - l[i * 2 + 1]) * k / m) }
    const N = e.length / 2, far = Math.max(...Array.from({ length: N }, (_, i) => Math.hypot(e[i * 2] - cx, e[i * 2 + 1] - cz))), M = Math.max(2, Math.round(far / 1.4)), o = d.verts; for (let r = 0; r <= M; r++) for (let i = 0; i < N; i++) { const x = cx + (e[i * 2] - cx) * r / M, z = cz + (e[i * 2 + 1] - cz) * r / M, nn = w.normalAt(x, z); d.p.push(x, H(x, z) + up, z); d.n.push(nn.x, nn.y, nn.z); d.u.push(x, z); d.c.push(...c); d.l.push(lay) }
    let ar = 0; for (let i = 0; i < n; i++) { const j = (i + 1) % n; ar += l[i * 2] * l[j * 2 + 1] - l[j * 2] * l[i * 2 + 1] } for (let r = 0; r < M; r++) for (let i = 0; i < N; i++) { const j = (i + 1) % N, a = o + r * N + i, b = o + r * N + j, A = a + N, B = b + N; if (ar > 0) d.i.push(a, B, A, a, b, B); else d.i.push(a, A, B, a, B, b) }
  }
  const ribbon = (l: number[], wd: number, c: RGB, lay: number, up = .05) => { const p = new Path(l), n = Math.max(2, Math.round(p.length / 1.2)), m = Math.max(2, Math.round(wd / 1.2)), o = d.verts; for (let i = 0; i <= n; i++) { const a = p.smoothAt(p.length * i / n, 2.5); for (let k = 0; k <= m; k++) { const u = (k / m - .5) * wd, x = a[0] + a[3] * u, z = a[1] - a[2] * u, q = w.normalAt(x, z); d.p.push(x, H(x, z) + up, z); d.n.push(q.x, q.y, q.z); d.u.push(x, z); d.c.push(...c); d.l.push(lay) } } for (let i = 0; i < n; i++) for (let k = 0; k < m; k++) { const a = o + i * (m + 1) + k, b = a + 1, A = a + m + 1; d.i.push(a, A + 1, b, a, A, A + 1) } }
  const bench = (x: number, z: number, r: number) => { const y = H(x, z); w.seats.push([x, y, z, r]); g.box(x, y + .4, z, .9, .06, .24, r, WOOD, L.wood, { bottom: true }); const c = Math.cos(r), s = Math.sin(r); g.box(x - s * .22, y + .62, z - c * .22, .9, .22, .03, r, WOOD, L.wood, { bottom: true }); for (const o of [-.7, .7]) { g.box(x + c * o, y - .05, z - s * o, .04, .45, .22, r, DARK, L.metal); g.box(x + c * o - s * .22, y + .4, z - s * o - c * .22, .03, .44, .03, r, DARK, L.metal) } col.addSeg({ ax: x - c * .9, az: z + s * .9, bx: x + c * .9, bz: z - s * .9, y0: y - 1, y1: y + .8 }) }
  const lamp = (x: number, z: number, h = 4.6, r = 15) => { const y = H(x, z); g.cyl(x, y - .1, z, .08, .06, h, 8, DARK, L.paint); g.cyl(x, y + h - .1, z, .3, .3, .08, 14, DARK, L.paint); g.cyl(x, y + h - .2, z, .22, .22, .1, 14, [1, .94, .82], L.glow, false); for (let k = 0; k < 14; k++) { const a = k / 14 * 6.2832, b = (k + 1) / 14 * 6.2832; g.tri([x, y + h - .2, z], [x + Math.sin(b) * .22, y + h - .2, z + Math.cos(b) * .22], [x + Math.sin(a) * .22, y + h - .2, z + Math.cos(a) * .22], [1, .94, .82], L.glow) } lamps.push({ x, z, r, c: [1, .92, .78], i: 1 }); col.addPost({ x, z, r: .1, y0: y - 1, y1: y + h }) }
  const board = (name: string, x: number, z: number, r: number, W: number) => { const y = H(x, z), nx = Math.sin(r), nz = Math.cos(r); g.box(x, y - .2, z, W / 2 + .25, W / 4 + .75, .22, r, [.42, .4, .37], L.stone); sg.rect(x + nx * .235, y + .3 + W / 8, z + nz * .235, W, W / 4, nx, nz, SIGN.name[name], .35, false); col.addSeg({ ax: x - nz * W / 2, az: z + nx * W / 2, bx: x + nz * W / 2, bz: z - nx * W / 2, y0: y - 1, y1: y + 1.6 }) }
  return { patch, ribbon, bench, lamp, board }
}
