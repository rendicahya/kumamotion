/// <reference types="node" />
// Riders hold what they ride: every figure's hands have to end up round the grips, whatever the length of its arms.
import { readFileSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'
import * as THREE from 'three'
import { expect, it } from 'vitest'
import { PROFILES } from '../src/core/settings'
import { Crowd, CYCLE_Y, CYCLE_Z, HAND_L, HAND_R, RIDER, RIDE_Y, RIDE_Z } from '../src/gfx/crowd'
import { GRIPS } from '../src/gfx/rider'
it('puts both hands of every figure on the grips', () => {
  const b = gunzipSync(readFileSync('public/data/avatars.bin')), c = new Crowd(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer, new THREE.Texture(), PROFILES.medium), p = new THREE.Vector3(), q = new THREE.Quaternion()
  for (const [n, y, z] of [['ride', RIDE_Y, RIDE_Z], ['cycle', CYCLE_Y, CYCLE_Z]] as const) c.names.forEach((who, av) => { const clip = c.clips[n], hip = c.hipHeight(av, clip); for (let f = 0; f < clip.n; f++) [HAND_L, HAND_R].forEach((bone, s) => {
    c.boneWorld(av, clip, f, bone, p, q); p.multiplyScalar(RIDER).add(new THREE.Vector3(0, y - hip * RIDER, z)); const d = p.distanceTo(GRIPS[n][s].at); expect(d, `${who} ${n} ${f} ${s}`).toBeGreaterThan(.06); expect(d, `${who} ${n} ${f} ${s}`).toBeLessThan(.125) /* the wrist, a palm away */ }) })
})
it('gives every lock of hair one side, and normals that face away from the head', () => {
  const b = gunzipSync(readFileSync('public/data/avatars.bin')), n = b.readUInt32LE(0), H = JSON.parse(b.subarray(4, 4 + n).toString()), ab = b.buffer.slice(b.byteOffset + 4 + n, b.byteOffset + b.length) as ArrayBuffer, at = (r: [number, number]) => [ab, r[0], r[1]] as const; let figures = 0
  for (const A of H.avatars) {
    const P = new Int16Array(...at(A.p)), N = new Int8Array(...at(A.n)), L = new Uint8Array(...at(A.l)), I = new Uint16Array(...at(A.i[0])), seen = new Set<string>(), hair = new Set<number>(); let out = 0, x0 = 0, z0 = 0, m = 0
    for (let i = 0; i < I.length; i += 3) if (L[I[i] * 4 + 1] === 2) { const t = [I[i], I[i + 1], I[i + 2]], k = t.map(v => P.subarray(v * 3, v * 3 + 3).join()).sort().join('|'); expect(seen.has(k), A.name).toBe(false); seen.add(k); t.forEach(v => hair.add(v)) }
    if (!hair.size) continue; figures++; for (let v = 0; v < A.nv; v++) if (L[v * 4 + 1] === 1 && P[v * 3 + 1] > A.h * 9000) { x0 += P[v * 3]; z0 += P[v * 3 + 2]; m++ } x0 /= m; z0 /= m
    for (const v of hair) { expect(Math.hypot(N[v * 4], N[v * 4 + 1], N[v * 4 + 2])).toBeGreaterThan(120); if ((P[v * 3] - x0) * N[v * 4] + (P[v * 3 + 2] - z0) * N[v * 4 + 2] > 0) out++ } expect(out / hair.size, A.name).toBeGreaterThan(.85)
  } expect(figures).toBe(12)
})
