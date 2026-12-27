// Off the main thread: sky visibility from the roof heights, lamp irradiance, and the half-float height map.
import type { LampPatch, LampSpot } from './lightmap'
interface Start { /** centimetres */ h: Int16Array; nx: number; nz: number; s: number; box: [number, number, number, number]; roof: Float32Array; RN: number }
// float → half float by table, the way three.js does it (importing three here would add 300 KB to the download)
const F = new Float32Array(1), I = new Uint32Array(F.buffer), BT = new Uint32Array(512), ST = new Uint32Array(512)
for (let i = 0; i < 256; i++) { const e = i - 127, [b, s] = e < -27 ? [0, 24] : e < -14 ? [0x400 >> (-e - 14), -e - 1] : e <= 15 ? [(e + 15) << 10, 13] : e < 128 ? [0x7c00, 24] : [0x7c00, 13]; BT[i] = b; BT[i | 256] = b | 0x8000; ST[i] = ST[i | 256] = s }
const toH = (v: number) => { F[0] = clamp(v, -65504, 65504); const f = I[0], e = f >> 23 & 0x1ff; return BT[e] + ((f & 0x7fffff) >> ST[e]) }
const clamp = (v: number, a: number, b: number) => v < a ? a : v > b ? b : v
let S: Start, vis: Float32Array
function heightAt(x: number, z: number): number {
  const n = S.nx, A = S.h, fx = clamp((x - S.box[0]) / S.s - .5, 0, n - 1.001), fz = clamp((z - S.box[1]) / S.s - .5, 0, S.nz - 1.001), i = fx | 0, j = fz | 0, u = fx - i, v = fz - j, k = j * n + i
  return ((A[k] * (1 - u) + A[k + 1] * u) * (1 - v) + (A[k + n] * (1 - u) + A[k + n + 1] * u) * v) / 100
}
const size = () => { const [X0, Z0, X1, Z1] = S.box, W = X1 - X0, D = Z1 - Z0, M = Math.round(W / 1.46), MZ = Math.round(D / 1.46); return { X0, Z0, W, D, M, MZ, V: Math.round(M / 2), VZ: Math.round(MZ / 2) } }
/** Horizon-based sky visibility on the roof-height raster. */
function sky() {
  const { X0, Z0, W, V, VZ } = size(), { roof, RN } = S, steps = [2, 4, 7, 11, 17, 26, 40], rk = 1 / 1.46, RZ = roof.length / RN, vp = W / V, ox = new Float64Array(84), oz = new Float64Array(84); vis = new Float32Array(V * VZ)
  for (let i = 0; i < 12; i++) steps.forEach((d, k) => { ox[i * 7 + k] = Math.cos(i * Math.PI / 6) * d; oz[i * 7 + k] = Math.sin(i * Math.PI / 6) * d })
  for (let j = 0; j < VZ; j++) for (let i = 0; i < V; i++) {
    const x = (i + .5) * vp + X0, z = (j + .5) * vp + Z0, g = heightAt(x, z) + 1.2; let s = 0
    for (let q = 0; q < 84; q += 7) { let t = 0; for (let k = 0; k < 7; k++) { const a = Math.floor((x + ox[q + k] - X0) * rk), b = Math.floor((z + oz[q + k] - Z0) * rk); if (a < 0 || b < 0 || a >= RN || b >= RZ) break; const h = roof[b * RN + a] - g; if (h > 0) { const e = h / steps[k]; if (e > t) t = e } } s += 1 / (1 + t * t) }
    vis[j * V + i] = s / 12
  }
}
function light(lamps: LampSpot[], extra: Record<string, LampSpot[]>) {
  const { X0, Z0, W, D, M, MZ, V, VZ } = size(), px = W / M, rgb = new Float32Array(M * MZ * 4)
  const shine = (rgb: Float32Array, l: LampSpot) => {
    const cx = (l.x - X0) / px, cz = (l.z - Z0) / px, r = l.r / px, x0 = Math.max(0, Math.floor(cx - r)), x1 = Math.min(M - 1, Math.ceil(cx + r)), z0 = Math.max(0, Math.floor(cz - r)), z1 = Math.min(MZ - 1, Math.ceil(cz + r))
    for (let j = z0; j <= z1; j++) for (let i = x0; i <= x1; i++) { const d = Math.hypot(i + .5 - cx, j + .5 - cz) / r; if (d >= 1) continue; const f = l.i * 1.75 * (1 - d * d) ** 2 / (1 + 7 * d * d), k = (j * M + i) * 4; rgb[k] += l.c[0] * f; rgb[k + 1] += l.c[1] * f; rgb[k + 2] += l.c[2] * f }
  }; for (const l of lamps) shine(rgb, l)
  const smp = (i: number, j: number) => vis[Math.min(VZ - 1, Math.max(0, j)) * V + Math.min(V - 1, Math.max(0, i))], lamp = new Uint16Array(M * MZ * 4)
  const cook = (rgb: Float32Array, i: number, j: number, o: Uint16Array, at: number) => { const k = (j * M + i) * 4, fx = i / 2 - .25, fz = j / 2 - .25, a = Math.floor(fx), b = Math.floor(fz), u = fx - a, v = fz - b; const s = (smp(a, b) * (1 - u) + smp(a + 1, b) * u) * (1 - v) + (smp(a, b + 1) * (1 - u) + smp(a + 1, b + 1) * u) * v; for (let c = 0; c < 3; c++) o[at + c] = toH(rgb[k + c] / (1 + .5 * rgb[k + c])); o[at + 3] = toH(s) }
  for (let j = 0; j < MZ; j++) for (let i = 0; i < M; i++) cook(rgb, i, j, lamp, (j * M + i) * 4)
  const patches: LampPatch[] = []; for (const key in extra) { const E = extra[key]; if (!E.length) continue; const lim = (v: number, m: number) => Math.min(m, Math.max(0, Math.round(v))), x = lim((Math.min(...E.map(l => l.x - l.r)) - X0) / px, M), z = lim((Math.min(...E.map(l => l.z - l.r)) - Z0) / px, MZ), w = lim((Math.max(...E.map(l => l.x + l.r)) - X0) / px, M) - x, h = lim((Math.max(...E.map(l => l.z + l.r)) - Z0) / px, MZ) - z, cut = () => { const o = new Uint16Array(w * h * 4); for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) cook(rgb, x + i, z + j, o, (j * w + i) * 4); return o }, keep: Float32Array[] = []; const off = cut(); for (let j = 0; j < h; j++) keep.push(rgb.slice(((z + j) * M + x) * 4, ((z + j) * M + x + w) * 4)); for (const l of E) shine(rgb, l); const on = cut(); keep.forEach((r, j) => rgb.set(r, ((z + j) * M + x) * 4)); patches.push({ key, x, z, w, h, on, off }) }
  const HN = Math.round(W / 2), HZ = Math.round(D / 2), hgt = new Uint16Array(HN * HZ); for (let j = 0; j < HZ; j++) for (let i = 0; i < HN; i++) hgt[j * HN + i] = toH(heightAt((i + .5) / HN * W + X0, (j + .5) / HZ * D + Z0))
  postMessage({ lamp, M, MZ, hgt, HN, HZ, patches }, { transfer: [lamp.buffer, hgt.buffer] })
}
onmessage = (e: MessageEvent<Start | { lamps: LampSpot[]; extra: Record<string, LampSpot[]> }>) => { if ('lamps' in e.data) light(e.data.lamps, e.data.extra); else { S = e.data; sky() } }