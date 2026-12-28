// The city mirrored in the water: a second, simpler view from below the surface of the nearest river, moat or pond.
import * as THREE from 'three'
import type { World } from '../world/data'
export const MIRROR = { uRefl: { value: null as THREE.Texture | null }, uReflM: { value: new THREE.Matrix4() }, /** height of the mirror, strength */ uReflP: { value: new THREE.Vector2(0, 0) } }
const STEP = 6, REACH = 130, /** how far the mirror sees, in metres */ RANGE: Record<string, number> = { terrain: 200, roads: 120, city: 420 }, SKIP = new Set(['water', 'fx', 'litter', 'crowd', 'fleet', 'yards'])
export class Mirror {
  private rt = new THREE.WebGLRenderTarget(8, 8, { type: THREE.HalfFloatType, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter }); private cam = new THREE.PerspectiveCamera(); private cells = new Map<number, number[]>(); private level = 0; private want = 0; private on = 0; private tick = 0; private fr = new THREE.Frustum(); private m = new THREE.Matrix4(); private hidden: THREE.Object3D[] = []; private sp = new THREE.Sphere(new THREE.Vector3(), STEP); private seen = false; private cost = 0; private far: { o: THREE.Object3D; x: number; z: number; r: number }[] | null = null
  constructor(w: World, private scene: THREE.Scene, private dome: THREE.Object3D) {
    const { nx, nz, s, x0, z0 } = w.j; for (let b = 0; b < nz; b += STEP) for (let a = 0; a < nx; a += STEP) { const v = w.wy[b * nx + a]; if (!v) continue; const x = a * s + x0, z = b * s + z0, k = this.key(x, z), l = this.cells.get(k); if (l) l.push(x, v / 100, z); else this.cells.set(k, [x, v / 100, z]) }
    MIRROR.uRefl.value = this.rt.texture
  }
  /** Water that was laid down later: x, height, z of a point every few metres. */
  add(l: number[]) { for (let i = 0; i < l.length; i += 3) { const k = this.key(l[i], l[i + 2]), c = this.cells.get(k); if (c) c.push(l[i], l[i + 1], l[i + 2]); else this.cells.set(k, [l[i], l[i + 1], l[i + 2]]) } }
  private key(x: number, z: number) { return Math.floor(x / 128) * 4096 + Math.floor(z / 128) }
  setSize(w: number, h: number) { this.rt.setSize(Math.max(8, w >> 1), Math.max(8, h >> 1)) }
  /** The level of whichever water fills most of the view, if there is any near enough to matter. */
  private look(c: THREE.PerspectiveCamera) {
    this.fr.setFromProjectionMatrix(this.m.multiplyMatrices(c.projectionMatrix, c.matrixWorldInverse)); const p = c.position, bin = new Map<number, number>(); let best = 0, lv = 0
    for (let i = -1; i < 2; i++) for (let j = -1; j < 2; j++) { const l = this.cells.get(this.key(p.x + i * 128, p.z + j * 128)); if (l) for (let k = 0; k < l.length; k += 3) { const x = l[k], y = l[k + 1], z = l[k + 2], d = Math.hypot(x - p.x, z - p.z); if (d > REACH || y > p.y - .3) continue; this.sp.center.set(x, y, z); if (!this.fr.intersectsSphere(this.sp)) continue; const q = Math.round(y * 2), a = (bin.get(q) ?? 0) + (p.y - y) / ((d + 8) * (d + 8)); bin.set(q, a); if (a > best) { best = a; lv = q } } }
    this.seen = best > .004; if (!this.seen) return; let s = 0, n = 0; for (const [q, a] of bin) if (Math.abs(q - lv) < 2) { s += q / 2 * a; n += a } const y = s / n; if (Math.abs(y - this.want) > .12) this.want = y
  }
  render(r: THREE.WebGLRenderer, c: THREE.PerspectiveCamera, dt: number, frame: number) {
    if (this.tick++ % 5 === 0) this.look(c); const P = MIRROR.uReflP.value, same = Math.abs(this.want - this.level) < .7, k = Math.min(1, dt * 5)
    if (same) this.level += (this.want - this.level) * k; else if (this.on < .05) this.level = this.want // another river: fade out, move the mirror, fade in
    this.on += ((this.seen && same ? 1 : 0) - this.on) * Math.min(1, dt * 6); if (!dt && this.seen) { this.level = this.want; this.on = 1 } P.set(this.level, this.on); if (this.on < .02 && !this.seen) return
    if (c.position.y < this.level + .25) { P.y = 0; return } if (dt && dt < .05 && frame % (this.cost > 5 ? 4 : 2) !== 1) return; const t0 = performance.now() // now and then is enough, the water itself moves the picture about; never together with the farther shadows
    const v = this.cam, p = c.position, d = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0).applyQuaternion(c.quaternion); c.getWorldDirection(d); v.position.set(p.x, 2 * this.level - p.y, p.z); v.up.set(up.x, -up.y, up.z); v.lookAt(v.position.x + d.x, v.position.y - d.y, v.position.z + d.z); v.near = c.near; v.far = c.far; v.updateMatrixWorld(); v.projectionMatrix.copy(c.projectionMatrix); v.matrixWorldInverse.copy(v.matrixWorld).invert()
    MIRROR.uReflM.value.set(.5, 0, 0, .5, 0, .5, 0, .5, 0, 0, .5, .5, 0, 0, 0, 1).multiply(v.projectionMatrix).multiply(v.matrixWorldInverse)
    { // near plane laid into the water, so that the river bed does not get in the way
      const pl = new THREE.Plane().setFromNormalAndCoplanarPoint(new THREE.Vector3(0, 1, 0), new THREE.Vector3(0, this.level - .06, 0)).applyMatrix4(v.matrixWorldInverse), cp = new THREE.Vector4(pl.normal.x, pl.normal.y, pl.normal.z, pl.constant), e = v.projectionMatrix.elements, q = new THREE.Vector4((Math.sign(cp.x) + e[8]) / e[0], (Math.sign(cp.y) + e[9]) / e[5], -1, (1 + e[10]) / e[14]); cp.multiplyScalar(2 / cp.dot(q)); e[2] = cp.x; e[6] = cp.y; e[10] = cp.z + 1; e[14] = cp.w; v.projectionMatrixInverse.copy(v.projectionMatrix).invert()
    }
    this.hidden.length = 0; for (const o of this.scene.children) if (o.visible && SKIP.has(o.name)) { o.visible = false; this.hidden.push(o) }
    this.far ??= this.scene.children.filter(o => o.name in RANGE).flatMap(g => { const l: { o: THREE.Object3D; x: number; z: number; r: number }[] = []; g.traverse(o => { const m = ((o as THREE.LOD).isLOD ? o.children[0] : o) as THREE.Mesh, s = m.isMesh && !(o.parent as THREE.LOD).isLOD ? m.geometry.boundingSphere : null; if (s && s.radius < 400) { const q = s.center.clone().applyMatrix4(m.matrixWorld); l.push({ o, x: q.x, z: q.z, r: s.radius + RANGE[g.name] }) } }); return l })
    for (const f of this.far) if (f.o.visible && Math.hypot(f.x - p.x, f.z - p.z) > f.r) { f.o.visible = false; this.hidden.push(f.o) }
    const old = r.getRenderTarget(), auto = r.shadowMap.autoUpdate, clr = r.autoClear, q = this.dome.position.clone(); this.dome.position.copy(v.position); this.dome.updateMatrixWorld(); r.shadowMap.autoUpdate = false; r.autoClear = true; r.setRenderTarget(this.rt); r.render(this.scene, v); r.setRenderTarget(old); r.shadowMap.autoUpdate = auto; r.autoClear = clr; this.dome.position.copy(q); this.dome.updateMatrixWorld(); for (const o of this.hidden) o.visible = true; this.cost += (performance.now() - t0 - this.cost) * .1
  }
}
