// Cuts wide meshes (all the city's water, the hills around it, a whole park) into tiles, so that only those in view are drawn.
import * as THREE from 'three'
/** Triangles of a mesh sorted into square tiles. All tiles share the vertices of the mesh; each has an index and bounds of its own. */
export function tiles(g: THREE.BufferGeometry, cell: number): THREE.BufferGeometry[] {
  const I = g.index!.array, P = g.getAttribute('position').array, by = new Map<number, number[]>()
  for (let i = 0; i < I.length; i += 3) { const a = I[i] * 3, b = I[i + 1] * 3, c = I[i + 2] * 3, k = Math.floor((P[a] + P[b] + P[c]) / 3 / cell) * 65536 + Math.floor((P[a + 2] + P[b + 2] + P[c + 2]) / 3 / cell); let l = by.get(k); if (!l) by.set(k, l = []); l.push(I[i], I[i + 1], I[i + 2]) }
  return [...by.values()].map(l => {
    const o = new THREE.BufferGeometry(), box = new THREE.Box3(), v = new THREE.Vector3(); for (const n in g.attributes) o.setAttribute(n, g.attributes[n]); o.setIndex(new THREE.BufferAttribute(I instanceof Uint16Array ? Uint16Array.from(l) : Uint32Array.from(l), 1))
    for (const i of l) box.expandByPoint(v.fromArray(P, i * 3)); o.boundingBox = box; o.boundingSphere = box.getBoundingSphere(new THREE.Sphere()); return o
  })
}
/** Replaces every wide, heavy mesh below `root` by its tiles. */
export function splitWide(root: THREE.Object3D, least = 24000): void {
  const wide: THREE.Mesh[] = []; root.traverse(o => { const m = o as THREE.Mesh; if (!m.isMesh || (m as THREE.InstancedMesh).isInstancedMesh || m.children.length || m.userData.ranged || Array.isArray(m.material) || !m.geometry.index || (m.geometry as THREE.InstancedBufferGeometry).isInstancedBufferGeometry || m.geometry.index.count < least * 3) return; if (!m.geometry.boundingSphere) m.geometry.computeBoundingSphere(); if (m.geometry.boundingSphere!.radius > 160) wide.push(m) })
  for (const m of wide) {
    const R = m.geometry.boundingSphere!.radius, group = m.parent && m !== root ? m.parent : null; if (!group) continue
    for (const g of tiles(m.geometry, Math.max(110, R / 5))) { const t = new THREE.Mesh(g, m.material); t.castShadow = m.castShadow; t.receiveShadow = m.receiveShadow; t.renderOrder = m.renderOrder; t.matrixAutoUpdate = false; t.matrix.copy(m.matrix); group.add(t) } group.remove(m)
  }
}
