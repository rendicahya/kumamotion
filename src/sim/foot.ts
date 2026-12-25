// Short-range walking routes around walls, fences and steps: A* on a 1 m grid, tested lazily.
import type { Collider } from '../world/collide'
import type { World } from '../world/data'
const STEP = [[1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1], [1, 1, 1.42], [1, -1, 1.42], [-1, 1, 1.42], [-1, -1, 1.42]]
/** Waypoints [x, z, …] from a to b, or null when b cannot be reached within the search window. */
export function footPath(w: World, col: Collider, ax: number, az: number, bx: number, bz: number, y0: number, margin = 26): number[] | null {
  const x0 = Math.floor(Math.min(ax, bx) - margin), z0 = Math.floor(Math.min(az, bz) - margin), W = Math.ceil(Math.max(ax, bx) + margin) - x0, H = Math.ceil(Math.max(az, bz) + margin) - z0; if (W * H > 40000) return null
  const st = new Uint8Array(W * H), hy = new Float32Array(W * H), G = new Float32Array(W * H).fill(1e9), from = new Int32Array(W * H).fill(-1), heap: [number, number][] = [], cx = (k: number) => x0 + k % W + .5, cz = (k: number) => z0 + Math.floor(k / W) + .5
  const push = (f: number, k: number) => { let i = heap.push([f, k]) - 1; while (i) { const q = (i - 1) >> 1; if (heap[q][0] <= heap[i][0]) break; [heap[q], heap[i]] = [heap[i], heap[q]]; i = q } }, pop = () => { const r = heap[0], l = heap.pop()!; if (heap.length) { heap[0] = l; for (let i = 0; ;) { let c = 2 * i + 1; if (c >= heap.length) break; if (c + 1 < heap.length && heap[c + 1][0] < heap[c][0]) c++; if (heap[c][0] >= heap[i][0]) break; [heap[c], heap[i]] = [heap[i], heap[c]]; i = c } } return r }
  const ok = (k: number, y: number) => { if (!st[k]) { const x = cx(k), z = cz(k); hy[k] = w.groundAt(x, z, y + .9); st[k] = w.waterAt(x, z) === null && col.free(x, z, .34, hy[k], 1.6) ? 1 : 2 } return st[k] === 1 }
  const at = (x: number, z: number) => Math.floor(z - z0) * W + Math.floor(x - x0), s = at(ax, az), g = at(bx, bz); ok(s, y0); st[s] = 1; let best = s, bd = 1e9; G[s] = 0; push(0, s)
  for (let n = 0; heap.length && n < 9000; n++) { const [, k] = pop(), i = k % W, j = Math.floor(k / W), D = Math.hypot(cx(k) - bx, cz(k) - bz); if (st[k] === 3) continue; if (D < bd) { bd = D; best = k } if (k === g || D < 1.1) break; st[k] = 3
    for (const [dx, dz, c] of STEP) { const X = i + dx, Z = j + dz; if (X < 0 || Z < 0 || X >= W || Z >= H) continue; const q = Z * W + X; if (st[q] === 3 || !ok(q, hy[k]) || Math.abs(hy[q] - hy[k]) > .75 * c) continue; if (dx && dz && (!(st[k + dx] === 3 || ok(k + dx, hy[k])) || !(st[k + dz * W] === 3 || ok(k + dz * W, hy[k])))) continue; const v = G[k] + c; if (v < G[q]) { G[q] = v; from[q] = k; push(v + Math.hypot(cx(q) - bx, cz(q) - bz), q) } } }
  if (bd > 2.2) return null; const P: number[] = [bx, bz]; for (let k = best; k !== s && k >= 0; k = from[k]) P.unshift(cx(k), cz(k)); return P
}
