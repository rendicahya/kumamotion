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
