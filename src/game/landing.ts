// Where to set the player down when any spot on the map may be picked: that very spot if one can stand there, else the nearest one outdoors.
import { pointInPoly } from '../core/mathx'
import type { Collider } from '../world/collide'
import type { World } from '../world/data'
export function landing(w: World, col: Collider, x: number, z: number): [number, number] {
  const p = { x, z }, R = 90; w.keepIn(p, 12)
  const near: number[][][] = []; for (const b of w.j.buildings) for (const q of b.p) { const l = q.l[0], n = l.length; let far = true; for (let i = 0; i < n && far; i += 4) far = Math.abs(l[i] / 100 - p.x) > R + 60 || Math.abs(l[i + 1] / 100 - p.z) > R + 60; if (!far) near.push(q.l) }
  const indoors = (x: number, z: number) => near.some(l => l.reduce((o, r) => o !== pointInPoly(x * 100, z * 100, r, 4), false))
  const ok = (x: number, z: number) => w.live(x, z, 11) && w.waterAt(x, z) === null && !indoors(x, z) && !w.annex?.inside?.(x, z) && col.free(x, z, .45, w.groundAt(x, z), 1.7) && w.normalAt(x, z).y > .8
  if (ok(p.x, p.z)) return [p.x, p.z]
  for (let r = .75; r < R; r += r < 12 ? .75 : 2) { const n = Math.ceil(r * 5); for (let k = 0; k < n; k++) { const a = k / n * 6.2832, X = p.x + Math.sin(a) * r, Z = p.z + Math.cos(a) * r; if (ok(X, Z)) return [X, Z] } }
  return [p.x, p.z]
}
