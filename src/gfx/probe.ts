// What stands around the camera, kept in a small cube picture: car paint, windows and chrome mirror the street instead of an empty sky,
// and after dark the shop fronts light up whoever walks past. One side is drawn every other frame; the picture in use changes once all six are done.
import * as THREE from 'three'
import { U } from './shared'
const SKIP = new Set(['water', 'fx', 'litter', 'crowd', 'fleet', 'yards', 'kerbside', 'backdrop', 'busline', 'busposts', 'trees' /* only those in view are kept ready */]), /** how far it sees, in metres */ RANGE: Record<string, number> = { terrain: 150, roads: 45, city: 230, props: 90 }
export class Probe {
  private rt: THREE.WebGLCubeRenderTarget[]; private cube: THREE.CubeCamera; private side = 0; private use = 0; private at = new THREE.Vector3(); private list: { o: THREE.Object3D; x: number; z: number; r: number }[] | null = null; private hidden: THREE.Object3D[] = []; private full = false
  constructor(private scene: THREE.Scene, private dome: THREE.Object3D, size: number) {
    this.rt = [0, 1].map(() => new THREE.WebGLCubeRenderTarget(size, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter })); this.cube = new THREE.CubeCamera(.3, 2000, this.rt[0]); U.uCube.value = this.rt[0].texture
  }
  /** After a jump the old picture is of no use: draw all of it at once. */
  reset() { this.side = 0; this.full = true }
  render(r: THREE.WebGLRenderer, c: THREE.PerspectiveCamera, frame: number) {
    if (frame < 3) return; /* the shadows have to be there first */ const far = this.at.distanceTo(c.position) > 60; if (far) this.reset(); if (!this.full && frame % 2) return
    this.list ??= this.scene.children.filter(o => o.name in RANGE).flatMap(g => { const l: { o: THREE.Object3D; x: number; z: number; r: number }[] = []; g.traverse(o => { if (o === g || (o.parent as THREE.LOD).isLOD) return; const m = ((o as THREE.LOD).isLOD ? o.children[0] : o) as THREE.Mesh, s = m.isMesh ? m.geometry.boundingSphere : null; if (s && s.radius < 400) { const q = s.center.clone().applyMatrix4(m.matrixWorld); l.push({ o, x: q.x, z: q.z, r: s.radius + RANGE[g.name] }) } }); return l })
    const K = this.cube, to = this.rt[1 - this.use], T = to.texture; if (!this.side) { this.at.copy(c.position); K.position.copy(c.position); if (K.coordinateSystem !== r.coordinateSystem) { K.coordinateSystem = r.coordinateSystem; K.updateCoordinateSystem() } K.updateMatrixWorld(true) }
    const H = this.hidden, p = this.at; H.length = 0; for (const o of this.scene.children) if (o.visible && SKIP.has(o.name)) { o.visible = false; H.push(o) } for (const f of this.list) if (f.o.visible && Math.hypot(f.x - p.x, f.z - p.z) > f.r) { f.o.visible = false; H.push(f.o) }
    const old = r.getRenderTarget(), auto = r.shadowMap.autoUpdate, clr = r.autoClear, was = this.dome.position.clone(); r.shadowMap.autoUpdate = false; r.autoClear = true; this.dome.position.copy(p); this.dome.updateMatrixWorld(); U.uShot.value = 1
    for (const n = this.full ? 6 : this.side + 1; this.side < n; this.side++) { T.generateMipmaps = this.side === 5; r.setRenderTarget(to, this.side); r.render(this.scene, K.children[this.side] as THREE.PerspectiveCamera) }
    U.uShot.value = 0; r.setRenderTarget(old); r.shadowMap.autoUpdate = auto; r.autoClear = clr; this.dome.position.copy(was); this.dome.updateMatrixWorld(); for (const o of H) o.visible = true
    if (this.side > 5) { this.side = 0; this.full = false; this.use = 1 - this.use; T.generateMipmaps = true; U.uCube.value = T; U.uCubeP.value.set(p.x, p.y, p.z, 1) }
  }
}
