// Top-down lighting texture: lamp irradiance (rgb) and sky visibility (a), plus a half-float height map for vertical falloff.
import * as THREE from 'three'
import { U } from '../gfx/shared'
import type { World } from './data'
export interface LampSpot { x: number; z: number; r: number; c: [number, number, number]; i: number }
export function buildLightMap(w: World, lamps: LampSpot[], roof: Float32Array, RN: number): void {
  const { x0: X0, z0: Z0, x1: X1, z1: Z1 } = w.j, W = X1 - X0, D = Z1 - Z0, M = Math.round(W / 1.46), MZ = Math.round(D / 1.46), px = W / M, rgb = new Float32Array(M * MZ * 4)
  for (const l of lamps) {
    const cx = (l.x - X0) / px, cz = (l.z - Z0) / px, r = l.r / px, x0 = Math.max(0, Math.floor(cx - r)), x1 = Math.min(M - 1, Math.ceil(cx + r)), z0 = Math.max(0, Math.floor(cz - r)), z1 = Math.min(MZ - 1, Math.ceil(cz + r))
    for (let j = z0; j <= z1; j++) for (let i = x0; i <= x1; i++) { const d = Math.hypot(i + .5 - cx, j + .5 - cz) / r; if (d >= 1) continue; const f = l.i * 1.75 * (1 - d * d) ** 2 / (1 + 7 * d * d), k = (j * M + i) * 4; rgb[k] += l.c[0] * f; rgb[k + 1] += l.c[1] * f; rgb[k + 2] += l.c[2] * f }
  }
  // horizon-based sky visibility on the roof-height raster
  const dirs = Array.from({ length: 12 }, (_, i) => [Math.cos(i * Math.PI / 6), Math.sin(i * Math.PI / 6)]), steps = [2, 4, 7, 11, 17, 26, 40], rk = 1 / 1.46, RZ = roof.length / RN
  const V = Math.round(M / 2), VZ = Math.round(MZ / 2), vis = new Float32Array(V * VZ), vp = W / V
  for (let j = 0; j < VZ; j++) for (let i = 0; i < V; i++) {
    const x = (i + .5) * vp + X0, z = (j + .5) * vp + Z0, g = w.heightAt(x, z) + 1.2; let s = 0
    for (const [dx, dz] of dirs) { let t = 0; for (const d of steps) { const a = Math.floor((x + dx * d - X0) * rk), b = Math.floor((z + dz * d - Z0) * rk); if (a < 0 || b < 0 || a >= RN || b >= RZ) break; const h = roof[b * RN + a] - g; if (h > 0) t = Math.max(t, h / d) } s += 1 / (1 + t * t) }
    vis[j * V + i] = s / dirs.length
  }
  const smp = (i: number, j: number) => vis[Math.min(VZ - 1, Math.max(0, j)) * V + Math.min(V - 1, Math.max(0, i))]
  const half16 = new Uint16Array(M * MZ * 4), toH = THREE.DataUtils.toHalfFloat
  for (let j = 0; j < MZ; j++) for (let i = 0; i < M; i++) { const k = (j * M + i) * 4, fx = i / 2 - .25, fz = j / 2 - .25, a = Math.floor(fx), b = Math.floor(fz), u = fx - a, v = fz - b; const s = (smp(a, b) * (1 - u) + smp(a + 1, b) * u) * (1 - v) + (smp(a, b + 1) * (1 - u) + smp(a + 1, b + 1) * u) * v; for (let c = 0; c < 3; c++) half16[k + c] = toH(rgb[k + c] / (1 + .5 * rgb[k + c])); half16[k + 3] = toH(s) }
  const t = new THREE.DataTexture(half16, M, MZ, THREE.RGBAFormat, THREE.HalfFloatType); t.minFilter = t.magFilter = THREE.LinearFilter; t.needsUpdate = true; U.uLamp.value = t; U.uMap.value.set(X0, Z0, 1 / W, 1 / D)
  const HN = Math.round(W / 2), HZ = Math.round(D / 2), hh = new Uint16Array(HN * HZ); for (let j = 0; j < HZ; j++) for (let i = 0; i < HN; i++) hh[j * HN + i] = toH(w.heightAt((i + .5) / HN * W + X0, (j + .5) / HZ * D + Z0))
  const ht = new THREE.DataTexture(hh, HN, HZ, THREE.RedFormat, THREE.HalfFloatType); ht.minFilter = ht.magFilter = THREE.LinearFilter; ht.needsUpdate = true; U.uHgt.value = ht
}
