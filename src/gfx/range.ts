// Hides small-detail chunks (kerbs, wires, shop fittings) once they are too far away to read, for the main view and its shadows alike.
import * as THREE from 'three'
const list: { m: THREE.Mesh; r: number; x: number; z: number; R: number; far?: boolean }[] = []
/** `far`: the other way round, a plain stand-in that is only seen from beyond r. */
export function ranged<T extends THREE.Mesh>(m: T, r: number, far = false, as?: { x: number; z: number; R: number }): T { m.geometry.boundingSphere ?? m.geometry.computeBoundingSphere(); const s = m.geometry.boundingSphere!; m.userData.ranged = true; list.push({ m, r, x: as?.x ?? s.center.x, z: as?.z ?? s.center.z, R: as?.R ?? s.radius, far }); return m }
/** Detail that is only seen close by: made when the camera comes near and let go of behind it, so that the city's worth of it never has to be held at once. */
interface Near { x: number; z: number; R: number; r: number; into: THREE.Group; make: () => THREE.Mesh | null; m: THREE.Mesh | null; empty?: boolean }
const near: Near[] = [], was = new THREE.Vector3(1e9, 0, 0)
export function onApproach(into: THREE.Group, x: number, z: number, R: number, r: number, make: () => THREE.Mesh | null) { near.push({ x, z, R, r, into, make, m: null }) }
function approach(c: THREE.Vector3, k: number, force: boolean) {
  const jump = was.distanceTo(c) > 40, end = performance.now() + (jump ? 24 : 3); was.copy(c); const todo: { o: Near; d: number }[] = []
  for (const o of near) { const d = Math.hypot(o.x - c.x, o.z - c.z, c.y > 40 ? c.y - 40 : 0) - o.R, far = o.r * k; if (o.m) { o.m.visible = d < far; if (d > far + 110) { o.into.remove(o.m); o.m.geometry.dispose(); o.m = null } } else if (!o.empty && d < far + 14) todo.push({ o, d }) }
  todo.sort((a, b) => a.d - b.d); for (const { o, d } of todo) { o.m = o.make(); if (o.m) { o.m.visible = d < o.r * k; o.into.add(o.m) } else o.empty = true; if (!force && performance.now() > end) break }
}
let tick = 0
export function updateRanges(c: THREE.Vector3, k: number, force = false) { if (near.length) approach(c, k, force); if (!force && tick++ % 6) return; for (const o of list) o.m.visible = Math.hypot(o.x - c.x, o.z - c.z, c.y > 40 ? c.y - 40 : 0) - o.R < o.r * k !== !!o.far }
