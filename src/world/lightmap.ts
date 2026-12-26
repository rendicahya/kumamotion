// Top-down lighting texture: lamp irradiance (rgb) and sky visibility (a), plus a half-float height map for vertical falloff.
import * as THREE from 'three'
import { U } from '../gfx/shared'
import type { World } from './data'
export interface LampSpot { x: number; z: number; r: number; c: [number, number, number]; i: number }
/** Starts on the sky visibility as soon as the roofs are known; call the result with the lamps to finish the job. */
export function startLightMap(w: World, roof: Float32Array, RN: number): (lamps: LampSpot[]) => Promise<void> {
  const { x0: X0, z0: Z0, x1: X1, z1: Z1, nx, nz, s } = w.j, k = new Worker(new URL('./lightmap.worker.ts', import.meta.url), { type: 'module' })
  const out = new Promise<{ lamp: Uint16Array<ArrayBuffer>; M: number; MZ: number; hgt: Uint16Array<ArrayBuffer>; HN: number; HZ: number }>((ok, no) => { k.onmessage = e => ok(e.data); k.onerror = e => no(new Error(e.message || 'light map')) })
  k.postMessage({ h: w.h, nx, nz, s, box: [X0, Z0, X1, Z1], roof, RN })
  return async lamps => {
    k.postMessage({ lamps }); const o = await out; k.terminate()
    const t = new THREE.DataTexture(o.lamp, o.M, o.MZ, THREE.RGBAFormat, THREE.HalfFloatType); t.minFilter = t.magFilter = THREE.LinearFilter; t.needsUpdate = true; t.onUpdate = () => { (t.image as { data: Uint16Array | null }).data = null }; U.uLamp.value = t; U.uMap.value.set(X0, Z0, 1 / (X1 - X0), 1 / (Z1 - Z0))
    const h = new THREE.DataTexture(o.hgt, o.HN, o.HZ, THREE.RedFormat, THREE.HalfFloatType); h.minFilter = h.magFilter = THREE.LinearFilter; h.needsUpdate = true; U.uHgt.value = h
  }
}