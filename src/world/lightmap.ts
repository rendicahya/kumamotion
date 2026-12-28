// Top-down lighting texture: lamp irradiance (rgb) and sky visibility (a), plus a half-float height map for vertical falloff.
import * as THREE from 'three'
import { U } from '../gfx/shared'
import { pointInPoly } from '../core/mathx'
import type { World } from './data'
export interface LampSpot { x: number; z: number; r: number; c: [number, number, number]; i: number }
/** A rectangle of the light map with and without the lamps of one season. */
export interface LampPatch { key: string; x: number; z: number; w: number; h: number; on: Uint16Array<ArrayBuffer>; off: Uint16Array<ArrayBuffer> }
let patches: LampPatch[] = []; const lit = new Set<LampPatch>()
/** Puts out the lamps of the other seasons and lights those of this one: keys start with the season's name. */
export function seasonLamps(r: THREE.WebGLRenderer, now: string): void { for (const p of [...patches].sort((a, b) => +a.key.startsWith(now) - +b.key.startsWith(now))) { const on = p.key.startsWith(now); if (on === lit.has(p)) continue; const t = new THREE.DataTexture(on ? p.on : p.off, p.w, p.h, THREE.RGBAFormat, THREE.HalfFloatType); t.needsUpdate = true; r.initTexture(U.uLamp.value); r.copyTextureToTexture(t, U.uLamp.value, null, new THREE.Vector2(p.x, p.z)); t.dispose(); if (on) lit.add(p); else lit.delete(p) } }
/** Starts on the sky visibility as soon as the roofs are known; call the result with the lamps to finish the job. */
export function startLightMap(w: World, roof: Float32Array, RN: number): (lamps: LampSpot[], extra: Record<string, LampSpot[]>) => Promise<void> {
  const { x0: X0, z0: Z0, x1: X1, z1: Z1, nx, nz, s } = w.j, k = new Worker(new URL('./lightmap.worker.ts', import.meta.url), { type: 'module' })
  const out = new Promise<{ lamp: Uint16Array<ArrayBuffer>; M: number; MZ: number; hgt: Uint16Array<ArrayBuffer>; HN: number; HZ: number; patches: LampPatch[] }>((ok, no) => { k.onmessage = e => ok(e.data); k.onerror = e => no(new Error(e.message || 'light map')) })
  const h = w.topped(); k.postMessage({ h, nx, nz, s, box: [X0, Z0, X1, Z1], roof, RN }, [h.buffer])
  return async (lamps, extra) => {
    k.postMessage({ lamps, extra }); const o = await out; k.terminate(); patches = o.patches
    const t = new THREE.DataTexture(o.lamp, o.M, o.MZ, THREE.RGBAFormat, THREE.HalfFloatType); t.minFilter = t.magFilter = THREE.LinearFilter; t.needsUpdate = true; t.onUpdate = () => { (t.image as { data: Uint16Array | null }).data = null }; U.uLamp.value = t; U.uMap.value.set(X0, Z0, 1 / (X1 - X0), 1 / (Z1 - Z0))
    // second channel, reaching a little beyond the shop fronts: metres under the roof of a shopping arcade, where neither rain nor snow gets in
    const hg = new Uint16Array(o.hgt.length * 2), dx = (X1 - X0) / o.HN, dz = (Z1 - Z0) / o.HZ, nine = THREE.DataUtils.toHalfFloat(9); for (let i = 0; i < o.hgt.length; i++) hg[i * 2] = o.hgt[i]
    for (const a of w.j.arcades) { let l = 1e9, r = -1e9, t = 1e9, b = -1e9; for (let i = 0; i < a.l.length; i += 2) { l = Math.min(l, a.l[i]); r = Math.max(r, a.l[i]); t = Math.min(t, a.l[i + 1]); b = Math.max(b, a.l[i + 1]) } for (let j = Math.max(0, Math.floor((t - Z0) / dz)); j <= Math.min(o.HZ - 1, (b - Z0) / dz); j++) for (let i = Math.max(0, Math.floor((l - X0) / dx)); i <= Math.min(o.HN - 1, (r - X0) / dx); i++) if (pointInPoly(X0 + (i + .5) * dx, Z0 + (j + .5) * dz, a.l)) for (let q = -2; q < 3; q++) for (let p = -2; p < 3; p++) { const e = Math.min(o.HZ - 1, Math.max(0, j + q)) * o.HN + Math.min(o.HN - 1, Math.max(0, i + p)); hg[e * 2 + 1] = nine } }
    const h = new THREE.DataTexture(hg, o.HN, o.HZ, THREE.RGFormat, THREE.HalfFloatType); h.minFilter = h.magFilter = THREE.LinearFilter; h.needsUpdate = true; U.uHgt.value = h
  }
}