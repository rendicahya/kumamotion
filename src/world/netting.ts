// Open fencing: one tile of wires repeated over any number of panels, thinning to an even veil in the distance.
import * as THREE from 'three'
import { ranged } from '../gfx/range'
type P3 = readonly [number, number, number]
export class Netting {
  private p: number[] = []; private u: number[] = []; private i: number[] = []
  /** Corners counter-clockwise from the lower left; `m` metres long, `h` high, one tile of wires is `tile` metres. */
  panel(a: P3, b: P3, c: P3, d: P3, m: number, h: number, tile: number) { const o = this.p.length / 3, U = m / tile, V = h / tile; this.p.push(...a, ...b, ...c, ...d); this.u.push(0, 0, U, 0, U, V, 0, V); this.i.push(o, o + 1, o + 2, o, o + 2, o + 3) }
  /** `mesh`: upright bars tied by thin cross wires; otherwise diamonds. */
  build(kind: 'mesh' | 'diamond', color: number, far = 400): THREE.Mesh | null {
    if (!this.i.length) return null
    const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d')!; x.strokeStyle = x.fillStyle = '#fff'; x.lineWidth = 3; if (kind === 'mesh') { for (const q of [0, 16, 32, 48]) x.fillRect(q + 6, 0, 4, 64); x.fillRect(0, 30, 64, 4) } else for (const o of [-64, 0, 64]) { x.beginPath(); x.moveTo(o, 0); x.lineTo(o + 64, 64); x.moveTo(o + 64, 0); x.lineTo(o, 64); x.stroke() }
    const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(this.p), 3)); g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(this.u), 2)); g.setIndex(this.i); g.computeVertexNormals()
    const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color, alphaMap: t, transparent: true, opacity: .95, depthWrite: false, side: THREE.DoubleSide, roughness: .6 })); m.renderOrder = 2; return ranged(m, far)
  }
}
