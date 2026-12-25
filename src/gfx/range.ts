// Hides small-detail chunks (kerbs, wires, shop fittings) once they are too far away to read, for the main view and its shadows alike.
import * as THREE from 'three'
const list: { m: THREE.Mesh; r: number; x: number; z: number; R: number }[] = []
export function ranged<T extends THREE.Mesh>(m: T, r: number): T { m.geometry.boundingSphere ?? m.geometry.computeBoundingSphere(); const s = m.geometry.boundingSphere!; list.push({ m, r, x: s.center.x, z: s.center.z, R: s.radius }); return m }
let tick = 0
export function updateRanges(c: THREE.Vector3, k: number, force = false) { if (!force && tick++ % 6) return; for (const o of list) o.m.visible = Math.hypot(o.x - c.x, o.z - c.z, c.y > 40 ? c.y - 40 : 0) - o.R < o.r * k }
