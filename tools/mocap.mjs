// Motion capture (CMU Graphics Lab, BVH conversion by B. Hahne): reader and transfer onto the Rocketbox skeleton. Used by 8-avatars.mjs for the jumps.
import fs from 'fs'; import * as THREE from 'three'
const V = THREE.Vector3, Q = THREE.Quaternion, FPS = 30, G = 981
/** World rotation and position (cm) of every joint per frame; frame 0 is a T-pose facing +Z. */
export function bvh(file, K = 2.54 / .45) {
  const L = fs.readFileSync(file, 'utf8').split(/\r?\n/), J = [], st = []; let i = 0, cur = null, end = false
  for (; !/^MOTION/.test(L[i]); i++) {
    const t = L[i].trim().split(/\s+/), off = () => new V(...t.slice(1).map(Number)).multiplyScalar(K)
    if (t[0] === 'ROOT' || t[0] === 'JOINT') { cur = { name: t[1], par: st.at(-1) ?? null, ch: [] }; J.push(cur) } else if (t[0] === 'End') end = true; else if (t[0] === '{') st.push(end ? null : cur); else if (t[0] === '}') { st.pop(); end = false } else if (t[0] === 'OFFSET' && !end) cur.off = off(); else if (t[0] === 'CHANNELS') cur.ch = t.slice(2)
  }
  const n = +L[i + 1].split(':')[1], dt = +L[i + 2].split(':')[1], ax = { X: new V(1, 0, 0), Y: new V(0, 1, 0), Z: new V(0, 0, 1) }, fr = []
  for (let f = 0; f < n; f++) {
    const v = L[i + 3 + f].trim().split(/\s+/).map(Number), W = {}; let k = 0
    for (const j of J) { const q = new Q(), p = j.off.clone(); for (const c of j.ch) { const x = v[k++]; if (c.endsWith('position')) p[c[0].toLowerCase()] = x * K; else q.multiply(new Q().setFromAxisAngle(ax[c[0]], x * Math.PI / 180)) } const P = j.par && W[j.par.name]; W[j.name] = P ? { q: P.q.clone().multiply(q), p: p.applyQuaternion(P.q).add(P.p) } : { q, p } }
    fr.push(W)
  }
  return { fr, dt }
}
const mirror = W => Object.fromEntries(Object.entries(W).map(([k, { q, p }]) => [k.startsWith('Left') ? 'Right' + k.slice(4) : k.startsWith('Right') ? 'Left' + k.slice(5) : k, { q: new Q(q.x, -q.y, -q.z, q.w), p: new V(-p.x, p.y, p.z) }]))
const MAP = { Pelvis: 'Hips', Spine: 'LowerBack', Spine1: 'Spine', Spine2: 'Spine1', Neck: 'Neck1', Head: 'Head' }
for (const [a, b] of [['L', 'Left'], ['R', 'Right']]) Object.assign(MAP, { [a + '_Clavicle']: b + 'Shoulder', [a + '_UpperArm']: b + 'Arm', [a + '_Forearm']: b + 'ForeArm', [a + '_Thigh']: b + 'UpLeg', [a + '_Calf']: b + 'Leg', [a + '_Foot']: b + 'Foot', [a + '_Toe0']: b + 'ToeBase' })
const NEXT = { UpperArm: ['Forearm', 'ForeArm'], Forearm: ['Hand', 'Hand'], Thigh: ['Calf', 'Leg'], Calf: ['Foot', 'Foot'] }
/**
 * One recorded jump, cut in two: `go` from the crouch to touchdown, `end` from touchdown on. The rise and fall of the flight is taken out,
 * because the game moves the body through the air itself. rig = { BN, PAR, off, T: bone → world rotation in the T-pose, dir(a, b): bone direction there, idle, low }
 * legs, arms: 0..1, how much of the swing to take out (the recorded leap is an athlete's)
 */
export function jump(src, rig, { from, to, plant = false, mir = false, legs = 0, arms = 0 }) {
  const { BN, PAR, off } = rig, B = Object.fromEntries(BN.map((n, i) => [n, i])), all = mir ? src.fr.map(mirror) : src.fr, S0 = all[0], F = all.slice(1), hz = 1 / src.dt
  const toe = f => Math.min(f.LeftToeBase.p.y, f.RightToeBase.p.y), ground = [...F.map(toe)].sort((a, b) => a - b)[F.length >> 3]; let top = from; for (let i = from; i < to; i++) if (F[i].Hips.p.y > F[top].Hips.p.y) top = i;
  let up = top, down = top; while (up > from && toe(F[up - 1]) - ground > 2.5) up--; while (down < to && toe(F[down]) - ground > 2.5) down++
  // face +Z: along the flight for a travelling jump, along the hips for one on the spot
  const d = plant ? new V().crossVectors(F[from].LeftUpLeg.p.clone().sub(F[from].RightUpLeg.p), new V(0, 1, 0)) : F[down].Hips.p.clone().sub(F[up].Hips.p), yaw = new Q().setFromAxisAngle(new V(0, 1, 0), -Math.atan2(d.x, d.z))
  // the two skeletons agree on the T-pose: aim the limbs of ours like those of the recording
  const T = {}; for (const b of BN) { T[b] = rig.T[b].clone(); const m = b.match(/^([LR])_(UpperArm|Forearm|Thigh|Calf)$/); if (m) { const s = m[1] === 'L' ? 'Left' : 'Right', a = S0[MAP[b]].p, c = S0[s + NEXT[m[2]][1]].p; T[b].premultiply(new Q().setFromUnitVectors(rig.dir(b, m[1] + '_' + NEXT[m[2]][0]), c.clone().sub(a).normalize())) } }
  const legS = S0.LeftLeg.p.distanceTo(S0.LeftUpLeg.p) + S0.LeftLeg.p.distanceTo(S0.LeftFoot.p), sc = (off[B.L_Calf].length() + off[B.L_Foot].length()) / legS
  const pose = t => {
    const a = Math.min(F.length - 1, Math.floor(t)), c = Math.min(F.length - 1, a + 1), k = t - a, wq = [], q = []
    BN.forEach((b, i) => { const s = MAP[b]; if (s) wq[i] = yaw.clone().multiply(F[a][s].q.clone().slerp(F[c][s].q, k)).multiply(S0[s].q.clone().invert()).multiply(T[b]); else wq[i] = wq[PAR[i]].clone().multiply(rig.idle.q[i]); q[i] = i ? wq[PAR[i]].clone().invert().multiply(wq[i]) : wq[i].clone() }) // hands keep their relaxed turn
    if (legs || arms) BN.forEach((b, i) => { const e = /Thigh|Calf/.test(b) ? legs : /UpperArm/.test(b) ? arms : 0; if (e) q[i].slerp(rig.idle.q[i], e); if (i) wq[i] = wq[PAR[i]].clone().multiply(q[i]) })
    const wp = [new V()]; for (let i = 1; i < BN.length; i++) wp[i] = off[i].clone().applyQuaternion(wq[PAR[i]]).add(wp[PAR[i]])
    const low = Math.min(...['L_Foot', 'R_Foot', 'L_Toe0', 'R_Toe0'].map(b => wp[B[b]].y - rig.low[b])), foot = wp[B.L_Foot].clone().add(wp[B.R_Foot]).multiplyScalar(.5)
    return { q, low, foot, hip: F[a].Hips.p.y * (1 - k) + F[c].Hips.p.y * k }
  }
  const U = pose(up), D = pose(down), Tf = (down - up) / hz, put = t => {
    const P = pose(t), u = Math.min(1, Math.max(0, (t - up) / (down - up))), tf = u * Tf, p = new V(0, -P.low, 0)
    if (u > 0 && u < 1) p.y = -U.low * (1 - u) - D.low * u + sc * (P.hip - U.hip * (1 - u) - D.hip * u - G / 2 * tf * (Tf - tf))
    if (plant) { const f = u > 0 && u < 1 ? U.foot.clone().lerp(D.foot, u) : P.foot; p.x = rig.stand.x - f.x; p.z = rig.stand.z - f.z }
    return { q: P.q, p }
  }
  const cut = (a, b) => { const n = Math.max(2, Math.round((b - a) / hz * FPS) + 1); return { fr: Array.from({ length: n }, (_, i) => put(a + (b - a) * i / (n - 1))), fps: (n - 1) / ((b - a) / hz), speed: 0, loop: false } }
  return { go: { ...cut(from, down), up: (up - from) / hz, air: Tf }, end: cut(down, to) }
}
/** Where in a running loop (0..1) the legs look and move most like in frame i of a clip. */
export function mate(loop, clip, i, BN) {
  const legs = ['L_Thigh', 'L_Calf', 'R_Thigh', 'R_Calf'].map(b => BN.indexOf(b)), n = loop.fr.length, step = Math.max(1, Math.round(clip.fps * .1)), j = i + step < clip.fr.length ? i + step : i - step, lag = (j - i) / clip.fps * loop.fps, at = (x, b) => { x = ((x % n) + n) % n; const a = Math.floor(x); return loop.fr[a].q[b].clone().slerp(loop.fr[(a + 1) % n].q[b], x - a) }
  let best = 0, bd = 1e9; for (let k = 0; k < n; k += .25) { const d = legs.reduce((s, b) => s + at(k, b).angleTo(clip.fr[i].q[b]) + at(k + lag, b).angleTo(clip.fr[j].q[b]), 0); if (d < bd) { bd = d; best = k } } return { ph: +(best / n).toFixed(3), off: +(bd / 8).toFixed(2) }
}
