// Arcade-realistic planar vehicle dynamics (bicycle model with saturating tyres) on a height field, with wall, post and car-to-car impulses.
import * as THREE from 'three'
import { clamp, damp, segDist } from '../core/mathx'
import type { ModelInfo } from '../gfx/fleet'
import type { Collider } from '../world/collide'
import type { World } from '../world/data'
export interface Spec { mass: number; power: number; force: number; vmax: number; grip: number; steer: number; brake: number; two?: boolean }
export const SPECS: Record<string, Spec> = {
  keitruck: { mass: 780, power: 36e3, force: 4300, vmax: 31, grip: .86, steer: .62, brake: 7200 }, hatch: { mass: 1080, power: 85e3, force: 6400, vmax: 47, grip: .98, steer: .58, brake: 10800 }, suv: { mass: 1420, power: 115e3, force: 8200, vmax: 48, grip: .94, steer: .55, brake: 13500 }, truck: { mass: 3900, power: 130e3, force: 15000, vmax: 30, grip: .78, steer: .55, brake: 30000 },
  sedan86: { mass: 1180, power: 88e3, force: 6500, vmax: 47, grip: .9, steer: .57, brake: 10500 }, keivan: { mass: 860, power: 38e3, force: 4500, vmax: 32, grip: .84, steer: .62, brake: 7900 }, keicar: { mass: 820, power: 47e3, force: 4900, vmax: 38, grip: .93, steer: .62, brake: 8200 }, sedan10: { mass: 1380, power: 140e3, force: 8600, vmax: 56, grip: 1.02, steer: .56, brake: 13800 },
  mzsedan: { mass: 1290, power: 150e3, force: 8600, vmax: 58, grip: 1.05, steer: .57, brake: 13600 }, mark2: { mass: 1360, power: 200e3, force: 9600, vmax: 63, grip: .98, steer: .62, brake: 13600 }, ae86: { mass: 960, power: 115e3, force: 6900, vmax: 55, grip: .96, steer: .66, brake: 9800 }, crown: { mass: 1590, power: 205e3, force: 11200, vmax: 62, grip: 1.05, steer: .57, brake: 16500 },
  moto: { mass: 290, power: 62e3, force: 2500, vmax: 57, grip: 1.24, steer: .5, brake: 3100, two: true }, bicycle: { mass: 95, power: 700, force: 210, vmax: 9.5, grip: .9, steer: .7, brake: 620, two: true }, bus: { mass: 11000, power: 190e3, force: 32000, vmax: 26, grip: .75, steer: .62, brake: 75000 },
}
/** How far a bicycle or motorcycle leans on its stand, and lying on its side. */
export const STAND = .09, FALLEN = 1.3
/** What is left of a vehicle at the least while strolling, where none breaks down: dented, but it neither smokes nor stops. */
export const SOUND = 40
/** easy: the player without the key for going fast: pulls away gently and stays at town speed */
export interface Controls { throttle: number; steer: number; hand: boolean; easy?: boolean }
/** Town speed in m/s, and how briskly it is reached: about 45 km/h in a car, 40 on a motorcycle or in something heavy, 16 on a bicycle. */
export const town = (S: Spec): [number, number] => S.two ? S.mass < 150 ? [4.4, 1.3] : [11.2, 3] : S.mass > 3000 ? [11.2, 2] : [12.5, 2.8]
export interface Impact { v: number; x: number; y: number; z: number; other: Body | null }
const N = new THREE.Vector3(), Fw = new THREE.Vector3(), Lf = new THREE.Vector3(), Mx = new THREE.Matrix4()
export class Body {
  x = 0; y = 0; z = 0; yaw = 0; vx = 0; vz = 0; vy = 0; w = 0; steer = 0; spin = 0; air = false; slip = 0; gear = 1; rpm = .12; brake = 0; roll = 0; pitch = 0; bounce = 0; bv = 0; hp = 100; quat = new THREE.Quaternion(); up = new THREE.Vector3(0, 1, 0); private lean = new THREE.Vector3(0, 1, 0); /** the body above (+) or below where the ground would have it: the springs even out what the wheels run over */ lift = 0; private sy = 0; private sv = 0; water = 0; fr = 1; /** two wheels without a rider: the way they lean, 0 while ridden */ rest = 0
  constructor(readonly model: string, readonly info: ModelInfo, readonly spec: Spec) {}
  get speed() { return this.vx * Math.sin(this.yaw) + this.vz * Math.cos(this.yaw) }
  place(w: World, x: number, z: number, yaw: number, y = 1e9) { this.x = x; this.z = z; this.yaw = yaw; this.vx = this.vz = this.vy = this.w = 0; this.y = this.sy = w.groundAt(x, z, y); this.sv = this.lift = 0; this.orient(w, 1) }
  /** Align to the ground plane under the wheels + body roll/pitch. */
  orient(w: World, dt: number) {
    const s = Math.sin(this.yaw), c = Math.cos(this.yaw), a = this.info.a, b = this.info.b, t = this.info.w * .42, h = (f: number, l: number) => w.groundAt(this.x + s * f + c * l, this.z + c * f - s * l, this.y + .6)
    if (!this.air) { const f = (h(a, t) + h(a, -t)) / 2, r = (h(-b, t) + h(-b, -t)) / 2, L = (h(a, t) + h(-b, t)) / 2, R = (h(a, -t) + h(-b, -t)) / 2; Fw.set(s * (a + b), clamp(f - r, -1.6, 1.6), c * (a + b)); Lf.set(c * 2 * t, this.spec.two ? 0 : clamp(L - R, -.7, .7), -s * 2 * t); N.crossVectors(Fw, Lf).normalize(); const k = 1 - Math.exp(-16 * dt); this.lean.lerp(N, k).normalize(); this.up.lerp(this.lean, k).normalize() }
    Fw.set(s, 0, c); Fw.addScaledVector(this.up, -Fw.dot(this.up)).normalize(); Lf.crossVectors(this.up, Fw); Mx.makeBasis(Lf, this.up, Fw); this.quat.setFromRotationMatrix(Mx); this.quat.multiply(Q1.setFromEuler(E1.set(this.pitch, 0, this.roll, 'YXZ')))
  }
  step(dt: number, u: Controls, w: World) {
    const S = this.spec, I = this.info, n = Math.max(1, Math.ceil(dt / .009)), h = dt / n, v0 = this.speed
    let slip = 0; const wet = 1 - .22 * this.wetK, onRoad = Math.max(w.carriage(this.x, this.z), w.road(this.x, this.z)) > -.4, mu = S.grip * wet * (onRoad ? 1 : .72), g = 9.81, L = I.a + I.b, Iz = S.mass * (I.L * I.L + I.w * I.w) / 11.5
    // Tyres hold more sideways than real ones, so that a street corner can be taken at town speed; less of that when fast, where a touch of the key must not throw the car about. `cap` is the sideways pull they can give.
    const fast = clamp((Math.abs(v0) - 14) / 18), mt = mu * (S.mass > 3000 ? 1.3 : S.two ? 1.45 : 1.85) * (1 - .25 * fast), cap = mt * g * .88, lim = Math.min(S.steer, Math.atan(L * cap / Math.max(9, v0 * v0)) + (S.two ? .05 : u.hand ? .3 : .1)); this.steer = damp(this.steer, clamp(u.steer, -1, 1) * lim, Math.abs(u.steer) > .05 ? 11 - 4 * fast : 13, dt); const turn = clamp(this.steer / lim, -1, 1), lock = Math.tan(S.steer) / L
    for (let k = 0; k < n; k++) { const s = Math.sin(this.yaw), c = Math.cos(this.yaw); let vf = this.vx * s + this.vz * c, vl = this.vx * c - this.vz * s; let Fx = 0, br = 0; const drag = (.42 + S.power / S.vmax ** 3 * .55) * vf * Math.abs(vf) + (onRoad ? 12 : 34) * S.mass / 1000 * vf
      if (!this.air) { const T = u.throttle; if (T > 0) { if (vf < -.6) br = T; else if (u.easy) { const [top, a] = town(S); Fx = clamp(S.mass * (clamp((top * (.35 + .65 * T) * (1 - .38 * turn * turn) - vf) * 1.4, -2.4 - 2.6 * turn * turn, a) + g * this.slope(s, c)) + drag, -S.mass * 5, Math.min(S.force, S.power / Math.max(3, vf))) } /* holds that speed uphill and down, eases back to it, and slows for a bend */ else if (vf < S.vmax) Fx = T * Math.min(S.force, S.power / Math.max(3, vf)) * (1 - (S.two ? .25 : .6) * clamp(Math.abs(vf * this.w) / cap)) /* eases off in a bend, or holding the key would push the car wide */ } else if (T < 0) { if (vf > .6) br = -T; else if (vf > (u.easy ? -5 : -8)) Fx = T * S.force * .55 }
        let fb = br * S.brake + (u.hand ? S.brake * .42 : 0); if (!T && !u.hand) fb += S.mass * .35; fb = Math.min(fb, S.mass * g * mu); fb = Math.min(fb, Math.abs(vf) * S.mass / h) * Math.sign(vf)
        Fx += -drag - fb - (S.two ? .03 : .12 + .22 * clamp((Math.abs(vf) - 9) / 5) * clamp(Math.abs(vf * this.w) / cap) ** 3) * S.mass * Math.min(cap, Math.abs(vf * this.w)) * clamp(Math.abs(vf) / 4) * Math.sign(vf) - S.mass * g * this.slope(s, c) * (Math.abs(vf) < .25 && !T ? 0 : 1)
        const av = Math.abs(vf), lo = clamp((av - 1.5) / 3.5), Wf = S.mass * g * I.b / L, Wr = S.mass * g * I.a / L, sg = vf < 0 ? -1 : 1, af = Math.atan2(vl + this.w * I.a, Math.max(av, .8)) - this.steer * sg, ar = Math.atan2(vl - this.w * I.b, Math.max(av, .8)), C = 9.5, tire = (a: number, W: number, m: number) => -W * m * Math.sin(1.45 * Math.atan(C * a)), use = Math.min(.55, Math.abs(Fx) / (S.mass * g * mu + 1) * .5), mr = mt * (u.hand ? .5 : 1.17) * (1 - use * .4), Ff = tire(af, Wf, mt), Fr = tire(ar, Wr, mr)
        const al = (Ff * Math.cos(this.steer) + Fr) / S.mass, aw = (Ff * Math.cos(this.steer) * I.a - Fr * I.b) / Iz; vf += Fx / S.mass * h; vl += al * h * lo; /* the turn of the car itself is in vf and vl already: they are taken anew from the velocity in every step */ this.w += aw * h * lo * (u.hand ? .8 : .3)
        // the car turns as fast as the wheel asks for and the tyres allow; once it slides sideways it has to be caught
        const out = -vl * turn * sg / Math.max(av, 2), ask = turn * Math.min(av * lock, cap * (u.hand ? 1.25 : 1) / Math.max(Math.hypot(av, vl), 1)) * (u.hand ? 1 : 1 - .8 * clamp((out - .1) / .25)) * sg, hold = this.air ? 1 : 22 + ((u.hand ? 3 : 11) * (1 - .7 * clamp((Math.abs(ar) - .3) / .5)) - 22) * lo; this.w += (ask - this.w) * Math.min(1, hold * h); vl *= 1 - (1 - lo) * Math.min(1, 20 * h); slip = Math.max(slip, Math.abs(ar) > .16 && av > 5 ? clamp(Math.abs(ar) * 2.4) : 0, br > .85 && av > 6 ? .55 : 0, u.hand && av > 4 ? .5 : 0) }
      this.vx = s * vf + c * vl; this.vz = c * vf - s * vl; this.yaw += this.w * h; this.x += this.vx * h; this.z += this.vz * h
      const gy = w.groundAt(this.x, this.z, this.y + .6); if (this.air) { this.vy -= g * h; this.y += this.vy * h; if (this.y <= gy) { this.y = gy; this.air = false; this.bv -= Math.min(4, -this.vy * .35); this.land = Math.max(this.land, -this.vy); this.vy = 0 } } else { const ny = gy, d = ny - this.y; if (d < -.16 && Math.abs(vf) > 5) { this.air = true; this.vy = Math.min(4.5, this.lastVy) } else { this.lastVy = d / h * .5 + this.lastVy * .5; this.y = ny } } }
    const vf = this.speed, ax = (vf - v0) / Math.max(dt, 1e-3), lat = this.w * vf; this.slip = damp(this.slip, slip, 12, dt); this.spin += vf * dt; this.brake = !u.throttle && u.hand || (u.throttle < 0 && vf > .5) || (u.throttle > 0 && vf < -.8) ? 1 : 0
    if (S.two) { this.roll = damp(this.roll, this.rest || clamp(-lat / 9.81, -.75, .75), 7, dt); this.pitch = damp(this.pitch, clamp(-ax * .006, -.05, .1), 6, dt) } else { this.roll = damp(this.roll, clamp(lat * .0062, -.085, .085), 7, dt); this.pitch = damp(this.pitch, clamp(-ax * .0055, -.045, .055), 7, dt) }
    this.bv += (-this.bounce * 190 - this.bv * 13) * dt; this.bounce = clamp(this.bounce + this.bv * dt, -.12, .1)
    { this.sy += this.sv * dt; const e = this.y - this.sy; this.sv += e * 110 * dt; this.sy = clamp(this.sy + e * 17 * dt, this.y - .06, this.y + .09); this.lift = this.sy - this.y } // keeps level on a steady slope
    const r = Math.abs(vf) / S.vmax, G = [0, .18, .34, .52, .74, 1.01]; let gr = 1; while (gr < 5 && r > G[gr]) gr++; this.gear = vf < -.5 ? -1 : gr; const f = (r - G[gr - 1]) / (G[gr] - G[gr - 1]); this.rpm = damp(this.rpm, clamp(.18 + f * .72 + Math.max(0, u.throttle) * .1, .12, 1), 9, dt); this.orient(w, dt)
  }
  land = 0; lastVy = 0; wetK = 0
  private slope(s: number, c: number) { return this.up.y > .2 ? -(this.up.x * s + this.up.z * c) / this.up.y : 0 }
  /** Eight perimeter points in world space. */
  pts(out: number[][] = []): number[][] { const s = Math.sin(this.yaw), c = Math.cos(this.yaw), l = this.info.L / 2 - .05, w = this.info.w / 2 - .02, mid = (this.info.a - this.info.b) / 2 * 0; let i = 0; for (const [f, d] of [[l, w], [l, 0], [l, -w], [l / 2, w], [l / 2, -w], [0, w], [0, -w], [-l / 2, w], [-l / 2, -w], [-l, w], [-l, 0], [-l, -w]]) { const q = out[i] ??= [0, 0, 0, 0]; i++; q[2] = s * (f + mid) + c * d; q[3] = c * (f + mid) - s * d; q[0] = this.x + q[2]; q[1] = this.z + q[3] } return out }
  impulse(jx: number, jz: number, rx: number, rz: number) { const S = this.spec, Iz = S.mass * (this.info.L ** 2 + this.info.w ** 2) / 11.5; this.vx += jx / S.mass; this.vz += jz / S.mass; this.w += (rz * jx - rx * jz) / Iz }
  /** Velocity of a body point (r relative to centre). */
  pv(rx: number, rz: number): [number, number] { return [this.vx + this.w * rz, this.vz - this.w * rx] }
  private contact(rx: number, rz: number, nx: number, nz: number, e: number, mu: number): number { const [px, pz] = this.pv(rx, rz), vn = px * nx + pz * nz; if (vn >= 0) return 0; const S = this.spec, Iz = S.mass * (this.info.L ** 2 + this.info.w ** 2) / 11.5, rn = rz * nx - rx * nz, j = -(1 + e) * vn / (1 / S.mass + rn * rn / Iz); this.impulse(nx * j, nz * j, rx, rz); const tx = -nz, tz = nx, [qx, qz] = this.pv(rx, rz), vt = qx * tx + qz * tz, rt = rz * tx - rx * tz, jt = clamp(-vt / (1 / S.mass + rt * rt / Iz), -mu * j, mu * j); this.impulse(tx * jt, tz * jt, rx, rz); return -vn }
  collide(w: World, col: Collider, hit: (i: Impact) => void, onPost?: (id: number) => void) {
    const R = this.info.L / 2 + .6, P = this.pts(TMP); let worst = 0, wx = 0, wz = 0; const y = this.y + .25
    for (const s of col.near(this.x, this.z, R, y, 1.1)) for (const p of P) { // walls: any perimeter point that crossed or is too near the segment
      const q = segDist(p[0], p[1], s.ax, s.az, s.bx, s.bz); let nx = -(s.bz - s.az), nz = s.bx - s.ax; const l = Math.hypot(nx, nz) || 1; nx /= l; nz /= l; const cs = (this.x - s.ax) * nx + (this.z - s.az) * nz, ps = (p[0] - s.ax) * nx + (p[1] - s.az) * nz; if (cs < 0) { nx = -nx; nz = -nz } const side = cs < 0 ? -ps : ps; if (q.t <= .001 || q.t >= .999) { continue } if (side > .05 || side < -2) continue
      const d = .05 - side; this.x += nx * d; this.z += nz * d; for (const o of P) { o[0] += nx * d; o[1] += nz * d } const v = this.contact(p[2], p[3], nx, nz, .12, .35); if (v > worst) { worst = v; wx = p[0]; wz = p[1] } }
    const sn = Math.sin(this.yaw), cn = Math.cos(this.yaw), hl = this.info.L / 2, hw = this.info.w / 2
    const post = (x: number, z: number, r: number) => { const dx = x - this.x, dz = z - this.z, f = dx * sn + dz * cn, l = dx * cn - dz * sn, qf = clamp(f, -hl, hl), ql = clamp(l, -hw, hw); let ef = f - qf, el = l - ql, d = Math.hypot(ef, el), pen = r - d; if (d > r) return; if (d < 1e-4) { if (hl - Math.abs(f) < hw - Math.abs(l)) { ef = Math.sign(f) || 1; el = 0; pen = hl - Math.abs(f) + r } else { ef = 0; el = Math.sign(l) || 1; pen = hw - Math.abs(l) + r } d = 1 } const nx = -(ef / d * sn + el / d * cn), nz = -(ef / d * cn - el / d * sn); this.x += nx * pen; this.z += nz * pen; const rx = qf * sn + ql * cn, rz = qf * cn - ql * sn, v = this.contact(rx, rz, nx, nz, .1, .3); if (v > worst) { worst = v; wx = x; wz = z } }
    for (const c of col.nearPosts(this.x, this.z, R, y, 1.1)) { post(c.x, c.z, c.r); if (c.id !== undefined) onPost?.(c.id) }
    for (const s of col.near(this.x, this.z, R, y, 1.1)) { post(s.ax, s.az, .06); post(s.bx, s.bz, .06) }
    for (const p of P) { const gy = w.groundAt(p[0], p[1], this.y + .6), dy = gy - this.y, m = Math.hypot(p[2], p[3]); if (dy < .75 + m * .55) continue; const nx = -p[2] / m, nz = -p[3] / m; this.x += nx * .12; this.z += nz * .12; const v = this.contact(p[2], p[3], nx, nz, .1, .4); if (v > worst) { worst = v; wx = p[0]; wz = p[1] } } // steep banks and castle walls
    const ex = this.x, ez = this.z; w.keepIn(this, 9); if (this.x !== ex) this.vx *= -.2; if (this.z !== ez) this.vz *= -.2
    if (worst > .6) hit({ v: worst, x: wx, y: this.y + .6, z: wz, other: null })
  }
}
const TMP: number[][] = [], Q1 = new THREE.Quaternion(), E1 = new THREE.Euler()
/** Oriented-box test between two bodies with an impulse response. Returns the closing speed. */
export function carVsCar(a: Body, b: Body, fixedB = false): Impact | null {
  const dx = b.x - a.x, dz = b.z - a.z, R = (a.info.L + b.info.L) / 2 + .3; if (dx * dx + dz * dz > R * R || Math.abs(a.y - b.y) > 1.8) return null
  const ax = [[Math.sin(a.yaw), Math.cos(a.yaw), a.info.L / 2, 0], [Math.cos(a.yaw), -Math.sin(a.yaw), a.info.w / 2, 0]], bx = [[Math.sin(b.yaw), Math.cos(b.yaw), b.info.L / 2, 0], [Math.cos(b.yaw), -Math.sin(b.yaw), b.info.w / 2, 0]]; let pen = 1e9, nx = 0, nz = 0
  for (const [x, z] of [...ax, ...bx]) { const ra = ax.reduce((s, q) => s + Math.abs(q[0] * x + q[1] * z) * q[2], 0), rb = bx.reduce((s, q) => s + Math.abs(q[0] * x + q[1] * z) * q[2], 0), d = dx * x + dz * z, o = ra + rb - Math.abs(d); if (o <= 0) return null; if (o < pen) { pen = o; const s = d > 0 ? -1 : 1; nx = x * s; nz = z * s } }
  // contact point: average of the corners inside the other box
  let cx = 0, cz = 0, n = 0; const add = (p: Body, q: Body) => { const s = Math.sin(q.yaw), c = Math.cos(q.yaw); for (const v of p.pts([])) { const X = v[0] - q.x, Z = v[1] - q.z; if (Math.abs(X * s + Z * c) < q.info.L / 2 + .08 && Math.abs(X * c - Z * s) < q.info.w / 2 + .08) { cx += v[0]; cz += v[1]; n++ } } }; add(a, b); add(b, a); if (n) { cx /= n; cz /= n } else { cx = (a.x + b.x) / 2; cz = (a.z + b.z) / 2 }
  const ma = a.spec.mass, mb = fixedB ? 1e9 : b.spec.mass, k = mb / (ma + mb); a.x += nx * pen * k; a.z += nz * pen * k; if (!fixedB) { b.x -= nx * pen * (1 - k); b.z -= nz * pen * (1 - k) }
  const rax = cx - a.x, raz = cz - a.z, rbx = cx - b.x, rbz = cz - b.z, [vax, vaz] = a.pv(rax, raz), [vbx, vbz] = b.pv(rbx, rbz), vn = (vax - vbx) * nx + (vaz - vbz) * nz; if (vn >= 0) return { v: 0, x: cx, y: a.y + .6, z: cz, other: b }
  const Ia = ma * (a.info.L ** 2 + a.info.w ** 2) / 11.5, Ib = mb * (b.info.L ** 2 + b.info.w ** 2) / 11.5, ra = raz * nx - rax * nz, rb = rbz * nx - rbx * nz, j = -1.18 * vn / (1 / ma + 1 / mb + ra * ra / Ia + rb * rb / Ib); a.impulse(nx * j, nz * j, rax, raz); if (!fixedB) b.impulse(-nx * j, -nz * j, rbx, rbz); return { v: -vn, x: cx, y: a.y + .6, z: cz, other: b }
}
