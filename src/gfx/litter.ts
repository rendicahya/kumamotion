// Petals and leaves: some drift down from the trees around you, the rest already lies underneath them.
import * as THREE from 'three'
import { def, season } from '../core/season'
import { pointInPoly, rng } from '../core/mathx'
import { U, stdMat } from './shared'
import type { World } from '../world/data'
const FALL = 320, PER = 900, TREES = 18, SIZE = { spring: .056, summer: .06, autumn: .1, winter: .09 }
function blade(): THREE.BufferGeometry { const g = new THREE.BufferGeometry(), p = [[-.5, 0], [-.18, .3], [.24, .27], [.5, 0], [.24, -.27], [-.18, -.3]]; g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(p.flatMap(([x, z]) => [x, Math.abs(z) * .25, z])), 3)); g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(p.flatMap(() => [0, 1, 0])), 3)); g.setIndex([0, 1, 5, 1, 2, 5, 2, 4, 5, 2, 3, 4]); return g }
export class Litter {
  readonly group = new THREE.Group(); private air: THREE.InstancedMesh; private bed: THREE.InstancedMesh; private p: { x: number; y: number; z: number; a: number; s: number; k: number; g: number }[] = []; private cache = new Map<number, Float32Array>(); private key = ''; private M = new THREE.Matrix4(); private Q = new THREE.Quaternion(); private E = new THREE.Euler(); private P = new THREE.Vector3(); private S = new THREE.Vector3(); private C = new THREE.Color()
  constructor(private w: World) {
    this.group.name = 'litter'; const m = stdMat({ side: THREE.DoubleSide, roughness: .8 }, { key: 'litter', lamp: .8, wet: .4 }), mk = (n: number) => { const o = new THREE.InstancedMesh(blade(), m, n); o.frustumCulled = false; o.receiveShadow = true; o.setColorAt(0, this.C.setRGB(1, 1, 1)); this.group.add(o); return o }
    this.air = mk(FALL); this.bed = mk(PER * TREES); this.bed.count = 0; for (let i = 0; i < FALL; i++) this.p.push({ x: 0, y: -99, z: 0, a: Math.random() * 6.28, s: Math.random(), k: 0, g: 1e9 })
  }
  private roofed(x: number, y: number, z: number) { for (const c of this.w.ceilings) if (y < c.y && pointInPoly(x, z, c.l)) return true; return false }
  /** Where the fallen leaves of one tree lie: x, y, z, turn, shade. */
  private under(i: number): Float32Array {
    let o = this.cache.get(i); if (o) return o; const t = this.w.j.trees[i], R = rng(i * 7 + 13), r = [6, 3.4, 5, 4.6, 3, 3, 4.5][t[2]] * t[3], l: number[] = []
    for (let k = 0; k < PER; k++) { const a = R() * 6.283, d = Math.sqrt(R()) * r * (.9 + R() * .5), x = t[0] + Math.cos(a) * d + .5, z = t[1] + Math.sin(a) * d + .2; if (this.w.waterAt(x, z) !== null || this.roofed(x, 0, z) || (this.w.carriage(x, z) > .5 && R() < .75)) continue; l.push(x, this.w.groundAt(x, z) + .022 + R() * .018, z, R() * 6.283, .7 + R() * .5) }
    o = new Float32Array(l); if (this.cache.size > 400) this.cache.clear(); this.cache.set(i, o); return o
  }
  update(dt: number, cam: THREE.Camera, near: number[], rain: number) {
    const D = def(), T = this.w.j.trees, C = cam.position, sz = SIZE[season.now], id = season.now + near.length + ':' + (near[0] ?? 0) + ':' + (near[near.length - 1] ?? 0)
    if (id !== this.key) {
      this.key = id; let n = 0, q = 0; const L = near.filter(i => D.shed[T[i][2]]).sort((a, b) => Math.hypot(T[a][0] - C.x, T[a][1] - C.z) - Math.hypot(T[b][0] - C.x, T[b][1] - C.z)); for (const i of L) { if (q++ >= TREES) break; const [c, f] = D.shed[T[i][2]]!, u = this.under(i), m = Math.floor(u.length / 5 * f); for (let k = 0; k < m; k++) { const j = k * 5; this.M.compose(this.P.set(u[j], u[j + 1], u[j + 2]), this.Q.setFromEuler(this.E.set(0, u[j + 3], 0)), this.S.setScalar(sz * (.6 + u[j + 4] * .6))); this.bed.setMatrixAt(n, this.M); const v = u[j + 4]; this.bed.setColorAt(n++, this.C.setRGB(c[0] * v, c[1] * v, c[2] * v)) } }
      this.bed.count = n; this.bed.instanceMatrix.needsUpdate = true; if (this.bed.instanceColor) this.bed.instanceColor.needsUpdate = true
    }
    const src = near.filter(i => (D.shed[T[i][2]]?.[1] ?? 0) > .5), max = src.length ? Math.min(D.fall, src.length * 45) : 0; this.air.visible = D.fall > 0 && rain + U.uFall.value < .5
    if (this.air.visible) { this.p.forEach((l, i) => {
      if (l.y > l.g) { l.y -= dt * (.42 + l.s * .4); l.x += (Math.sin(l.a + l.y * 1.7) * .5 + .4) * dt; l.z += (Math.cos(l.a * 1.3 + l.y * 1.4) * .45 + .15) * dt; if (this.roofed(l.x, l.y, l.z)) l.y = -99 } else l.s -= dt * .12 // lies still for a while, then goes back up
      if (l.y < -90 || l.s < -.4 || Math.hypot(l.x - C.x, l.z - C.z) > 38) { if (i < max && Math.random() < .3) { const t = T[src[(Math.random() * src.length) | 0]], h = [11, 12, 11, 6][t[2]] * t[3], r = 4 * t[3], a = Math.random() * 6.283; l.x = t[0] + Math.cos(a) * r; l.z = t[1] + Math.sin(a) * r; l.g = this.w.groundAt(l.x, l.z) + .02; l.y = l.g + h * (.25 + Math.random() * .75); l.s = Math.random(); l.k = t[2] } else l.y = -99 }
      const c = D.shed[l.k]?.[0] ?? [0, 0, 0], v = .75 + (i % 7) * .07, lie = l.y <= l.g; this.M.compose(this.P.set(l.x, l.y, l.z), this.Q.setFromEuler(lie ? this.E.set(0, l.a, 0) : this.E.set(l.y * 3 + l.a, l.y * 2, l.a)), this.S.setScalar(l.y < -90 ? 0 : sz * Math.min(1, Math.max(0, Math.hypot(l.x - C.x, l.y - C.y, l.z - C.z) - .6) / 2.6)) /* none right in front of the lens */); this.air.setMatrixAt(i, this.M); this.air.setColorAt(i, this.C.setRGB(c[0] * v, c[1] * v, c[2] * v)) }); this.air.instanceMatrix.needsUpdate = true; if (this.air.instanceColor) this.air.instanceColor.needsUpdate = true }
  }
}
