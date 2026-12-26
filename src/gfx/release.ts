// Static geometry lives on the graphics card once it has been drawn; keeping a second copy in memory costs hundreds of megabytes.
import * as THREE from 'three'
function drop(this: THREE.BufferAttribute) { this.array = new (this.array.constructor as Float32ArrayConstructor)(0) }
/** Forgets this geometry's own copy as soon as the graphics card has it. */
export const lean = (g: THREE.BufferGeometry) => { for (const a of Object.values(g.attributes)) if (a instanceof THREE.BufferAttribute) a.onUpload(drop); return g }
export function release(root: THREE.Object3D) {
  root.traverse(o => {
    const m = o as THREE.Mesh, g = m.geometry; if (!m.isMesh || (m as THREE.InstancedMesh).isInstancedMesh || !g || (g as THREE.InstancedBufferGeometry).isInstancedBufferGeometry) return
    if (!g.boundingSphere) g.computeBoundingSphere(); for (const a of [...Object.values(g.attributes), g.index]) if (a && a instanceof THREE.BufferAttribute && a.usage === THREE.StaticDrawUsage) a.onUpload(drop)
  })
}
