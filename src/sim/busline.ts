// Bus line E of the Kumamoto Electric Railway between the terminal in Sakuramachi and Tatsutaguchi station: its buses, who rides on them, and the inside for the one the player is on.
import * as THREE from 'three'
import { Path, clamp, damp, dampAngle, rng, wrapPi } from '../core/mathx'
import DATA from '../data/busline.json'
import { Cabin, DOOR_IN, DOOR_OUT, SEATS, canStand, floorAt, showBoard } from '../gfx/cabin'
import { Anim, type Crowd } from '../gfx/crowd'
import type { VehVisual } from '../gfx/fleet'
import type { World } from '../world/data'
import { Tram, type City, type Mover } from './city'
import type { People } from './people'
import type { Signals } from './signals'
export interface Stop { n: [string, string]; /** along the way */ d: number; /** metres towards the kerb */ o: number; /** where the pole stands */ p: [number, number]; /** how it is read */ k: string }
const KANA: Record<string, string> = { 桜町バスターミナル: 'さくらまちバスターミナル', 市役所前: 'しやくしょまえ', 通町筋: 'とおりちょうすじ', 水道町: 'すいどうちょう', 白川公園前: 'しらかわこうえんまえ', 藤崎宮前: 'ふじさきぐうまえ', 浄行寺: 'じょうぎょうじ', 子飼橋: 'こかいばし', 子飼本町: 'こかいほんまち', 一夜塘: 'いちやども', 熊本大学前: 'くまもとだいがくまえ', 立田自然公園入口: 'たつだしぜんこうえんいりぐち', 黒髪五丁目: 'くろかみごちょうめ', 一里木: 'いちりぎ', 黒髪六丁目: 'くろかみろくちょうめ', 上宇留毛: 'かみうるげ', 小磧橋: 'おぜきばし', つつじヶ丘: 'つつじがおか', 竜田口駅前: 'たつたぐちえきまえ' }
const HL = 5.25, FA = 3.05, RA = 2.55, STEP = 2, Y = new THREE.Vector3(0, 1, 0)
interface Way { path: Path; /** the speed that curves, limits and what lies ahead allow, every two metres */ vm: Float32Array; stops: Stop[]; sig: { d: number; it: number; ph: number }[] }
function way(w: World, sig: Signals, j: { p: number[]; v: number[]; stops: unknown[] }): Way {
  const path = new Path(j.p), n = Math.ceil(path.length / STEP) + 1, vm = new Float32Array(n), h = (d: number) => { const o = path.smoothAt(d, 5); return Math.atan2(o[2], o[3]) }
  for (let i = 0; i < n; i++) { const d = i * STEP, k = Math.abs(wrapPi(h(d + 7) - h(d - 7))) / 14, q = path.seg(clamp(d, 0, path.length)); vm[i] = Math.max(2.6, Math.min(j.v[q] * .98, 11.6, Math.sqrt(1.5 / Math.max(k, 1e-3)))) }
  for (let i = n - 2; i >= 0; i--) vm[i] = Math.min(vm[i], Math.sqrt(vm[i + 1] ** 2 + 2 * .85 * STEP))
  const out: Way['sig'] = []; w.j.inter.forEach((q, it) => { const m = path.nearest(q.c[0], q.c[1]); if (m.d > q.r + 3) return; const o = path.at(Math.max(0, m.s - q.r - 6)); let b = -1, bd = .7; w.j.signals.forEach((s, i) => { if (s.it !== it) return; const d = o[2] * s.t[0] + o[3] * s.t[1]; if (d > bd) { bd = d; b = i } }); if (b >= 0) out.push({ d: m.s - q.r - 3, it, ph: sig.phaseOf[b] }) })
  return { path, vm, stops: (j.stops as Omit<Stop, 'k'>[]).map(s => ({ ...s, k: KANA[s.n[0]] ?? s.n[0] })), sig: out.sort((a, b) => a.d - b.d) }
}
/** Someone on the bus, or about to get on. */
interface Rider { av: number; fem: boolean; hue: number; val: number; scale: number; anim: Anim; /** in the bus, or in the city while waiting */ x: number; z: number; yaw: number; path: number[][]; seat: number; off: boolean }
/** What the rider under the player's control can do, and what is to be said. */
export interface Say { ja: string; id: string; en: string; read: string }
export class LineBus extends Tram {
  override readonly step: (dt: number, city: City) => void; readonly cabin = true; /** 0 away from the terminal, 1 back to it */ dir: 0 | 1 = 0; /** the next stop */ i = 0; /** 1 once the bell has been pressed */ leg = 0; /** the player: place in the bus and seat */ px = 0; pz = 0; sat = -1
  readonly vis: VehVisual = { model: 'busE', pos: new THREE.Vector3(), quat: new THREE.Quaternion(), a: new THREE.Color(1, 1, 1), b: new THREE.Color(1, 1, 1), brake: 0, head: 0, ind: 0, siren: 0, dmg: 0, steer: 0, spin: 0, seed: 0 }
  acc = 0; yaw = 0; open = 0; wait = 0; /** seconds for which it still squeezes past what it has waited for, a little or for long */ private squeeze = 0; private first = 0; riders: Rider[] = []; ridden = false; far = true; /** where the player is walking by himself */ goal: number[][] | null = null; /** he is on his way out */ going = false; /** what it waits behind */ held: Mover | null = null; private at = -1; private bank = 0; private nose = 0; private stay = 0; private ring2 = -1; private told = -1; private snap = true; private inv = new THREE.Quaternion(); private V = new THREE.Vector3(); private face = 0; private p = [0, 0, 0, 0]
  constructor(readonly L: BusLine, dir: 0 | 1, d: number) { super(L.ways[dir].path, 'busE', d, 12); this.dir = dir; this.seekStop(); this.step = this.go }
  get way() { return this.L.ways[this.dir] } get next(): Stop | undefined { return this.way.stops[this.i] } get here(): Stop | null { return this.dwell > 0 ? this.way.stops[this.at] ?? null : null }
  private seekStop() { const S = this.way.stops; this.i = S.findIndex(s => s.d > this.d - .5); if (this.i < 0) this.i = S.length; this.at = -1 }
  /** Puts it somewhere else on the line. */
  put(dir: 0 | 1, d: number) { this.dir = dir; this.path = this.way.path; this.d = d; this.v = d < 1 ? 0 : 6; this.dwell = 0; this.open = 0; this.leg = 0; this.wait = 0; this.snap = true; this.seekStop(); this.fill(); this.pose(1) }
  resume() { this.path = this.way.path; const S = this.way.stops; if (this.dwell > 0) { this.at = S.reduce((b, s, i) => Math.abs(s.d - this.d) < Math.abs(S[b].d - this.d) ? i : b, 0); this.open = 1 } this.snap = true; this.fill(); this.pose(1) }
  private fill() { this.riders = []; const n = 4 + (this.L.R() * 6 | 0), free = SEATS.map((_, i) => i).filter(i => i !== this.sat).sort(() => this.L.R() - .5); for (let i = 0; i < n; i++) { const r = this.L.person(), s = SEATS[free[i]]; r.seat = free[i]; r.x = s.x; r.z = s.z + .06; r.anim.play(this.L.clip(r, 'sit'), 0); this.riders.push(r) } }
  private lat(d: number) { let o = 0; for (const i of [this.i - 1, this.i]) { const s = this.way.stops[i]; if (!s || i === this.i && !this.calls()) continue; const e = d - s.d, k = clamp(e < -4 ? 1 + (e + 4) / 22 : e > 4 ? 1 - (e - 4) / 18 : 1); o = Math.max(o, s.o * k * k * (3 - 2 * k)) } return o }
  private pt(d: number, o: number[]) { const P = this.path; P.at(d, o); const x = d < 0 ? d : d > P.length ? d - P.length : 0, l = this.lat(d); o[0] += o[2] * x + o[3] * l; o[1] += o[3] * x - o[2] * l; return o }
  private pose(dt: number) {
    const w = this.L.w, F = this.pt(this.d + FA, [0, 0, 0, 0]), r = this.pt(this.d - RA, [0, 0, 0, 0]), k = RA / (FA + RA), x = r[0] + (F[0] - r[0]) * k, z = r[1] + (F[1] - r[1]) * k, yaw = Math.atan2(F[0] - r[0], F[1] - r[1]), snap = this.snap || dt >= 1, py = this.yaw, y0 = this.vis.pos.y + 1.2; this.yaw = yaw
    const a = w.groundAt(F[0], F[1], snap ? 1e9 : y0), b = w.groundAt(r[0], r[1], snap ? 1e9 : y0), tilt = Math.atan2(a - b, FA + RA), turn = snap ? 0 : clamp(wrapPi(yaw - py) / Math.max(dt, .001), -.6, .6); this.nose = snap ? tilt : damp(this.nose, tilt, 9, dt); this.bank = damp(this.bank, turn * this.v * .0055, 3, dt)
    const y = b + (a - b) * k; this.vis.pos.set(x, snap ? y : damp(this.vis.pos.y, y, 16, dt) + (this.v > .3 ? Math.sin(this.d * 2.1) * Math.sin(this.d * .73) * .0022 * Math.min(1, this.v / 6) : 0), z); this.vis.quat.setFromEuler(this.L.E.set(-this.nose - this.acc * .006, yaw, this.bank, 'YXZ')); this.inv.copy(this.vis.quat).invert(); this.snap = false
    this.vis.steer = damp(this.vis.steer, clamp(wrapPi(Math.atan2(F[2], F[3]) - yaw), -.65, .65), 10, dt); const q = this.parts[0] ??= { pos: this.vis.pos, yaw, half: HL }; q.pos = this.vis.pos; q.yaw = yaw
  }
  /** From the bus to the city. */ out(x: number, y: number, z: number, o = this.V) { return o.set(x, y, z).applyQuaternion(this.vis.quat).add(this.vis.pos) }
  /** From the city to the bus. */ into(x: number, y: number, z: number, o = this.V) { return o.set(x, y, z).sub(this.vis.pos).applyQuaternion(this.inv) }
  /** Whether it is going to stop at the next stop. */
  calls(): boolean { const s = this.next, i = this.i; if (!s) return false; if (this.leg || i === 0 || i === this.way.stops.length - 1) return true; return this.L.waiting(this.dir, i) > 0 || this.L.hail(s) }
  press() { if (this.leg || !this.next) return false; this.leg = 1; if (this.ridden) { this.L.h.sfx('buschime', ...this.out(0, 2, 0).toArray() as [number, number, number], 1); this.L.h.say({ ja: '次、停まります。', read: '次、停まります。バスが停まってから、席をお立ちください。', id: `Bus akan berhenti di ${this.next.n[1]}.`, en: `The bus will stop at ${this.next.n[1]}.` }) } return true }
  private go(dt: number, city: City) {
    const W = this.way, P = this.L.eye, pd = Math.hypot(this.vis.pos.x - P.x, this.vis.pos.z - P.z); this.far = !this.ridden && pd > 330; const near = pd < 90
    if (this.far) { this.dwell = Math.max(0, this.dwell - dt); this.open = 0; this.acc = 0; this.v = this.dwell > 0 ? 0 : W.vm[Math.min(W.vm.length - 1, this.d / STEP | 0)] * .62; this.d += this.v * dt; while (this.next && this.d > this.next.d) this.i++; this.leg = 0; if (this.d >= this.path.length - .2) this.turnBack(); this.pose(dt); return }
    if (this.dwell > 0) { this.stand(dt, near) } else this.run(dt, city)
    this.open = damp(this.open, this.dwell > 1.5 ? 1 : 0, 5, dt); if (this.open < .004) this.open = 0; this.vis.spin += this.v * dt; this.vis.brake = this.v < .4 || this.acc < -.35 ? 1 : 0; this.vis.head = this.L.night > .25 || this.L.rain > .4 ? 1 : 0; const s = this.next, D = s ? s.d - this.d : 1e9; this.vis.ind = this.dwell > 0 ? this.dwell < 1.4 ? -1 : 1 : s && this.calls() && D < 42 ? 1 : this.at >= 0 && this.d - W.stops[this.at].d < 9 ? -1 : this.bend()
    this.pose(dt); for (const r of this.riders) this.move(r, dt)
  }
  private bend() { const a = this.path.at(this.d + 2), b = this.path.at(this.d + 24), t = wrapPi(Math.atan2(b[2], b[3]) - Math.atan2(a[2], a[3])); return Math.abs(t) > .7 ? Math.sign(t) : 0 }
  private turnBack() { if (this.ridden) return; this.put(this.dir ? 0 : 1, 0) }
  private stand(dt: number, near: boolean) {
    this.v = 0; this.acc = damp(this.acc, 0, 4, dt); const s = this.way.stops[this.at], last = this.at === this.way.stops.length - 1; this.stay += dt
    const busy = this.riders.some(r => r.path.length > 0) || !!this.goal || this.L.boarding(this), leaving = this.dwell - dt; this.dwell = busy && this.stay < 45 ? Math.max(leaving, 2.6) : last && this.ridden ? Math.max(leaving, 2.6) : leaving
    if (near && this.dwell < 1.5 && this.dwell + dt >= 1.5) { this.L.h.sfx('busdoor', ...this.out(1.2, 1.4, 1.5).toArray() as [number, number, number], .8) }
    if (this.dwell <= 0) { this.dwell = 0; if (last) { if (this.dir) this.turnBack(); return } if (near) this.L.h.sfx('busair', ...this.out(0, .5, -2).toArray() as [number, number, number], .6); this.told = -1; if (this.riders.some(r => r.seat >= 0 && this.L.R() < .13)) this.ring2 = 9 + this.L.R() * 14 } void s
  }
  /** Doors open: those who want to get off do so, those who wait get on. */
  private halt() {
    const S = this.way.stops, i = this.i, s = S[i], last = i === S.length - 1; this.at = i; this.i++; this.leg = 0; this.stay = 0; this.v = 0; this.ring2 = -1; this.dwell = i === 0 && !this.dir ? 32 : last && this.dir ? 12 : 8.5; const at = this.out(1.2, 1.4, 1.5).toArray() as [number, number, number]; this.L.h.sfx('busair', ...at, .7); this.L.h.sfx('busdoor', ...at, .8)
    if (this.ridden) this.L.h.say(last ? { ja: `終点、${s.n[0]}です。ご乗車ありがとうございました。`, read: `お待たせしました。終点、${s.k}です。お忘れ物のないよう、ご注意ください。`, id: `Pemberhentian terakhir: ${s.n[1]}. Terima kasih sudah naik.`, en: `Last stop: ${s.n[1]}. Thank you for riding.` } : { ja: `${s.n[0]}です。`, read: `${s.k}です。`, id: `Halte ${s.n[1]}.`, en: `${s.n[1]}.` })
    let n = 0; for (const r of this.riders) if (r.seat >= 0 && !r.path.length && (last || n < 3 && this.L.R() < .16)) { const z = SEATS[r.seat].z; r.path = [[SEATS[r.seat].x * .3, z + .1], [0, z + .1], [0, 3.35], [.4, 4.0], [DOOR_OUT[0], DOOR_OUT[1]], [2.1, 4.2]]; r.seat = -1; r.off = true; n++ }
    if (!last) for (const r of this.L.collect(this.dir, i)) { const free = SEATS.map((_, k) => k).filter(k => k !== this.sat && !this.riders.some(q => q.seat === k)); if (!free.length) break; const k = free[this.L.R() * free.length | 0], S = SEATS[k], q = this.into(r.x, 0, r.z); r.x = q.x; r.z = q.z; r.yaw = wrapPi(r.yaw - this.yaw); r.seat = k; r.path = [[2.2, .1 + n * .1], [DOOR_IN[0], .1], [0, .1], [0, S.z + .12], [S.x * .35, S.z + .12], [S.x, S.z + .06]]; this.riders.push(r); n++ }
  }
  private run(dt: number, city: City) {
    const W = this.way, d = this.d, L = this.L; let vt = W.vm[Math.min(W.vm.length - 1, d / STEP | 0)] * (1 - .1 * L.rain), gap = 1e9, ov = 0; const under = (D: number, a: number) => { vt = Math.min(vt, Math.sqrt(2 * a * Math.max(0, D))) }
    const s = this.next; if (s) { const D = s.d - d, on = this.calls(); if (this.ridden && this.told !== this.i && (D < W.path.length && (this.i === 0 || d - (W.stops[this.i - 1]?.d ?? -99) > 14))) { this.told = this.i; const last = this.i === W.stops.length - 1; L.h.sfx('busann', ...this.out(0, 2.4, 1).toArray() as [number, number, number], .6); L.h.say({ ja: `次は${last ? '終点' : ''}、${s.n[0]}です。`, read: `次は、${last ? '終点、' : ''}${s.k}、${s.k}です。${last ? '' : 'お降りの方は、ボタンを押してお知らせください。'}`, id: `Berikutnya ${last ? 'pemberhentian terakhir, ' : ''}${s.n[1]}.`, en: `Next ${last ? 'and last stop' : 'stop'}: ${s.n[1]}.` }) }
      if (this.ring2 > 0 && !this.leg) { this.ring2 -= dt; if (this.ring2 <= 0 || D < 100) { this.ring2 = -1; this.press() } }
      if (on) { under(D, .78); if (D < .3 && this.v < .55) { this.d = s.d; this.halt(); return } } if (D < -1.5) { this.i++; this.leg = 0 } }
    for (const q of W.sig) { const D = q.d - d - HL; if (D < -1 || D > 75) continue; const st = L.sig.state(q.it, q.ph); if (st === 'r' && D > -.5 || st === 'y' && D > this.v * this.v / 5.2) under(D - .4, 1.15) }
    const look = 9 + this.v * 2.6, p = this.p, mv = city.near(...((o: number[]) => [o[0], o[1]] as [number, number])(this.pt(d + HL + look * .5, p)), look * .5 + 5); this.held = null; this.squeeze = this.wait > 2.5 ? 5 : this.squeeze - dt; this.first = this.wait > 7 ? 5 : this.first - dt; let who: { ped: boolean; ai: boolean } | null = null
    if (mv.length) for (let k = HL + .4; k < HL + look && !who; k += 1.5) { this.pt(d + k, p); for (const o of mv) { if (o.tram === this || o.gate && p[2] * o.gate[0] + p[3] * o.gate[1] < .2) continue; const dx = o.x - p[0], dz = o.z - p[1], a = dx * p[2] + dz * p[3], l = Math.abs(dx * p[3] - dz * p[2]); if (Math.abs(a) > 1.5 || l > (o.ped ? 1.12 : 1.3) + o.r) continue; if (o.ped && this.wait > 3) city.aside(o, p, dt, this.wait > 14); if (o.tram?.cabin && (o.tram as LineBus).dir !== this.dir && (l > 1.35 || this.squeeze > 0)) continue; /* two buses of the line pass each other in a narrow road */ const ai = o.veh?.kind === 'ai', along = o.veh ? Math.sin(o.veh.body.yaw) * p[2] + Math.cos(o.veh.body.yaw) * p[3] : 1; if (ai && (along < -.7 && l > 1.35 || along < -.3 && this.squeeze > 0 || along < .6 && this.first > 0 && o.veh!.wait > 4 || this.wait > 75)) continue; /* cars that wait for each other across a junction let the bus through */ const g = Math.max(.02, k + a - o.r - HL); if (g < gap) { gap = g; ov = Math.max(0, o.vx * p[2] + o.vz * p[3]); who = { ped: !o.veh && !o.tram, ai }; this.held = o } } }
    if (who) { const safe = 2.2 + this.v * .5; vt = Math.min(vt, gap < safe ? ov * (gap / safe) ** 2 : Math.sqrt(ov * ov + 2 * 1.3 * (gap - safe))); if (who.ped && this.v < .4 && this.wait > 5 && this.ring <= 0) { L.h.sfx('horn', ...this.out(0, 1, HL).toArray() as [number, number, number], .6); this.ring = 9 } } this.ring -= dt; this.wait = this.v < .3 ? this.wait + dt : Math.max(0, this.wait - dt * 3)
    const aT = clamp((vt - this.v) / .55, gap < 4 ? -6 : -2.4, 1.02 * (1 - .045 * this.v)); this.acc = damp(this.acc, aT, aT < -2.4 ? 14 : 4.5, dt); this.v = Math.max(0, this.v + this.acc * dt); if (vt < .06 && this.v < .15) { this.v = 0; this.acc = Math.max(this.acc, 0) } this.d += this.v * dt; if (this.d >= this.path.length - .2) this.turnBack()
  }
  /** Someone walks along his path through the bus. */
  private move(r: Rider, dt: number) {
    r.anim.update(dt); if (!r.path.length) { if (r.seat >= 0) { r.yaw = dampAngle(r.yaw, 0, 9, dt); r.anim.play(this.L.clip(r, 'sit'), .3) } return }
    const [x, z] = r.path[0], dx = x - r.x, dz = z - r.z, D = Math.hypot(dx, dz), v = 1.05; if (D < .09) { r.path.shift(); if (!r.path.length && r.off) { this.riders.splice(this.riders.indexOf(r), 1); const o = this.out(r.x, 0, r.z); this.L.release(r, o.x, o.z, r.yaw + this.yaw) } return }
    const ahead = this.riders.some(q => q !== r && q.path.length && (q.x - r.x) * dx + (q.z - r.z) * dz > 0 && Math.hypot(q.x - r.x, q.z - r.z) < .55 && this.riders.indexOf(q) < this.riders.indexOf(r)); if (ahead) { r.anim.play(this.L.clip(r, 'idle'), .2); return }
    r.x += dx / D * Math.min(D, v * dt); r.z += dz / D * Math.min(D, v * dt); r.yaw = dampAngle(r.yaw, Math.atan2(dx, dz), 9, dt); r.anim.play(this.L.clip(r, 'walk'), .2); r.anim.rate = .85
  }
  /** Height of whatever is under someone at x, z of the bus; outside it is the pavement. */
  level(x: number, z: number) { return x < 1.16 ? floorAt(z) : null }
  // ------------------------------------------------------------ the player
  board() { this.from = this.here; this.ridden = true; this.px = DOOR_IN[0]; this.pz = DOOR_IN[1]; this.sat = -1; this.goal = [[.1, .1]]; this.face = -Math.PI / 2; this.told = this.dwell > 0 ? -1 : this.i }
  /** where the player got on */ from: Stop | null = null;
  leave() { this.from = null; this.ridden = false; this.sat = -1; this.goal = null; this.going = false }
  taken(k: number) { return this.riders.some(r => r.seat === k) }
  /** A free seat within reach. */
  seatNear(): number { let b = -1, bd = .78; SEATS.forEach((s, i) => { const d = Math.hypot(s.x - this.px, s.z - this.pz); if (d < bd && !this.taken(i)) { bd = d; b = i } }); return b }
  sit(k: number) { this.sat = k; this.goal = null }
  /** Walks to the front door; true once there. */
  toDoor(): boolean { if (this.sat < 0 && Math.hypot(this.px - DOOR_OUT[0], this.pz - DOOR_OUT[1]) < .75) return true; if (!this.goal) { if (this.sat >= 0) this.px = SEATS[this.sat].x * .3; this.sat = -1; this.goal = [...(this.pz < 3.3 ? [[0, Math.max(this.pz, -3.8)], [.02, 3.3]] : []), [.4, 3.9], [...DOOR_OUT]] } return false }
  /** Moves the player inside by the given heading (in the bus) and speed. Gives his place in the city, the way he faces and what he does. */
  ride(dt: number, heading: number, m: number) {
    let sp = 0; if (this.sat >= 0) { const s = SEATS[this.sat]; if (m > .4) { this.sat = -1; this.px = Math.abs(s.x) < .3 ? s.x : Math.sign(s.x) * .16; this.pz = s.z > -4 ? s.z + .05 : -3.9 } else { this.px = s.x; this.pz = s.z + .07; this.face = dampAngle(this.face, 0, 10, dt) } }
    if (this.sat < 0) { if (this.goal && m > .4 && this.goal.length !== 1) this.goal = null; if (this.goal) { const [x, z] = this.goal[0], dx = x - this.px, dz = z - this.pz, D = Math.hypot(dx, dz); sp = 1.35; if (D < .08) { this.goal.shift(); if (!this.goal.length) this.goal = null } else { this.px += dx / D * Math.min(D, sp * dt); this.pz += dz / D * Math.min(D, sp * dt); this.face = dampAngle(this.face, Math.atan2(dx, dz), 9, dt) } } else if (m > .12) { sp = 1.25 * m; const x = this.px + Math.sin(heading) * sp * dt, z = this.pz + Math.cos(heading) * sp * dt; if (canStand(x, z)) { this.px = x; this.pz = z } else if (canStand(this.px, z)) this.pz = z; else if (canStand(x, this.pz)) this.px = x; else if (Math.abs(this.px) > .02 && canStand(this.px - Math.sign(this.px) * sp * dt, z)) { this.px -= Math.sign(this.px) * sp * dt } this.face = dampAngle(this.face, heading, 10, dt) } }
    return { ...this.place(), walking: sp }
  }
  /** Where the player is now, in the city. */
  place() { const o = this.out(this.px, this.sat >= 0 ? SEATS[this.sat].y : floorAt(this.pz), this.pz); return { x: o.x, y: o.y, z: o.z, yaw: wrapPi(this.face + this.yaw) } }
}
export interface BusHooks { sfx(n: string, x: number, y: number, z: number, vol: number, rate?: number): void; say(s: Say): void }
export class BusLine {
  readonly ways: Way[]; readonly buses: LineBus[]; readonly group = new THREE.Group(); readonly R = rng(77); readonly E = new THREE.Euler(); eye = { x: 0, y: 0, z: 0 }; night = 0; rain = 0; private cabins: Cabin[]; private queue = new Map<number, { l: Rider[]; t: number }>(); private onFoot = false; private stood = 0; private people: People | null = null; private lastEye = { x: 1e9, z: 1e9 }; private drv: Rider; private q = new THREE.Quaternion(); private v = new THREE.Vector3(); private look = { x: 0, z: 1 }; private ask: LineBus | null = null
  constructor(readonly w: World, readonly sig: Signals, private crowd: Crowd, readonly h: BusHooks, lite: boolean) {
    this.ways = [way(w, sig, DATA.out), way(w, sig, DATA.back)]; this.cabins = Array.from({ length: lite ? 1 : 3 }, () => new Cabin()); this.group.name = 'busline'; for (const c of this.cabins) this.group.add(c.group); const l = this.ways.map(q => q.path.length)
    this.drv = this.person(true); this.buses = [[0, 0], [0, l[0] * .52], [1, l[1] * .08], [1, l[1] * .56]].map(([k, d]) => new LineBus(this, k as 0 | 1, d)); for (const b of this.buses) b.put(b.dir, b.d)
  }
  clip(r: { fem: boolean }, n: 'sit' | 'idle' | 'walk') { return this.crowd.clips[n === 'walk' ? n : n + (r.fem ? 'F' : '')] }
  person(driver = false): Rider { const N = this.crowd.names, l = N.map((_, i) => i).filter(i => !/Police|Male_Adult_12/.test(N[i]) && (!driver || /^Male_Adult/.test(N[i]))), av = l[this.R() * l.length | 0], fem = /Female/.test(N[av]); return { av, fem, hue: driver ? 0 : (this.R() - .5) * 2.4, val: driver ? .6 : .7 + this.R() * .5, scale: (fem ? .93 : .95) + this.R() * .06, anim: new Anim(this.crowd.clips[fem ? 'sitF' : 'sit']), x: 0, z: 0, yaw: 0, path: [], seat: -1, off: false } }
  /** How many people stand at a stop for this line. */
  waiting(dir: number, i: number) { return this.queue.get(dir * 100 + i)?.l.length ?? 0 }
  collect(dir: number, i: number): Rider[] { const q = this.queue.get(dir * 100 + i); if (!q) return []; const l = q.l; q.l = []; q.t = 70 + this.R() * 80; return l }
  /** The player stands at a stop, so the driver pulls in. */
  hail(s: Stop) { return this.onFoot && Math.hypot(this.eye.x - s.p[0], this.eye.z - s.p[1]) < 13 }
  /** The player is on his way to the open door. */
  boarding(b: LineBus) { if (!this.onFoot) return false; const q = b.into(this.eye.x, this.eye.y, this.eye.z, this.v); return q.x > 1 && q.x < 7 && Math.abs(q.z) < 7 }
  release(r: Rider, x: number, z: number, yaw: number) { const P = this.people; if (!P) return; const p = P.make('civ', r.av); p.hue = r.hue; p.val = r.val; P.at(p, x, z, yaw, this.eye.y + 2); p.state = 'idle'; p.t = .6 + this.R() * 2; p.anim.play(this.clip(r, 'idle'), 0) }
  /** The bus whose middle door the player stands at. */
  door(x: number, y: number, z: number): LineBus | null { for (const b of this.buses) if (b.dwell > 1.6 && b.open > .6 && !b.far && !(b.here && b.here === b.way.stops[b.way.stops.length - 1])) { const q = b.into(x, y, z, this.v); if (q.x > .9 && q.x < 3.4 && Math.abs(q.z - .1) < 1.7 && Math.abs(q.y) < 1.6) return b } return null }
  /** The stop the player is at, with the seconds until the next bus. */
  stopAt(x: number, z: number): { s: Stop; dir: 0 | 1; eta: number | null } | null {
    let r: { s: Stop; dir: 0 | 1; eta: number | null } | null = null, bd = 1; for (const dir of [0, 1] as const) this.ways[dir].stops.forEach((s, i) => { const d = Math.hypot(s.p[0] - x, s.p[1] - z) / (dir || i ? 7 : 13); if (d < bd && !(dir && i === this.ways[1].stops.length - 1)) { bd = d; r = { s, dir, eta: this.eta(dir, i) } } }); return r
  }
  eta(dir: number, i: number): number | null { const s = this.ways[dir].stops[i]; let e: number | null = null; for (const b of this.buses) { if (b.dir !== dir) continue; if (b.here === s) return 0; if (b.i > i || b.d > s.d) continue; const t = (s.d - b.d) / 6.4 + (b.dwell > 0 ? b.dwell : 0); if (e === null || t < e) e = t } return e }
  /** `foot`: the player stands or walks in the city; `on`: the bus he is in. */
  update(dt: number, P: { x: number; y: number; z: number }, foot: boolean, on: LineBus | null, people: People, cam: THREE.Camera, hour: number, night: number, rain: number) {
    this.people = people; this.eye = P; this.onFoot = foot; this.night = night; this.rain = rain; const e = cam.matrixWorld.elements; this.look.x = -e[8]; this.look.z = -e[10]; const jump = Math.hypot(P.x - this.lastEye.x, P.z - this.lastEye.z) > 60; this.lastEye = { x: P.x, z: P.z }; for (const b of this.buses) if (b.ridden !== (b === on)) { if (b === on) b.ridden = true; else b.leave() }
    // people who wait for this line
    this.ways.forEach((W, dir) => W.stops.forEach((s, i) => { if (i === W.stops.length - 1) return; const k = dir * 100 + i, d = Math.hypot(s.p[0] - P.x, s.p[1] - P.z), q = this.queue.get(k); if (d > 170) { if (q) this.queue.delete(k); return } if (q) { q.t -= dt; for (const r of q.l) r.anim.update(dt); if (q.t > 0 || q.l.length || d < 45) return }
      const n = hour > 6 && hour < 22 ? this.R() * 3.2 | 0 : this.R() * 1.3 | 0, l: Rider[] = []; if (!q || q.t <= 0) { const o = W.path.at(s.d), gx = o[3], gz = -o[2]; for (let j = 0; j < n; j++) { const r = this.person(), u = -.9 - j * .85; r.x = s.p[0] + o[2] * u + gx * .25; r.z = s.p[1] + o[3] * u + gz * .25; if (this.w.carriage(r.x, r.z) > -.15) { r.x += gx * .9; r.z += gz * .9 } if (this.w.carriage(r.x, r.z) > -.05) continue; r.yaw = Math.atan2(-gx - o[2] * .5, -gz - o[3] * .5); r.anim.play(this.clip(r, 'idle'), 0); l.push(r) } this.queue.set(k, { l, t: 0 }) } }))
    // nobody should have to wait for long: a bus from the far side of town is moved to just out of sight up the road
    const at = foot ? this.stopAt(P.x, P.z) : null; this.stood = at && at.eta !== 0 ? this.stood + dt : 0; if (at && (this.stood > 3 || jump)) { const S = this.ways[at.dir].stops, i = S.indexOf(at.s); if (at.eta === null || at.eta > 55) { const b = this.buses.filter(q => q !== on && !q.ridden && (jump || Math.hypot(q.vis.pos.x - P.x, q.vis.pos.z - P.z) > 260)).sort((a, b) => Math.hypot(b.vis.pos.x - P.x, b.vis.pos.z - P.z) - Math.hypot(a.vis.pos.x - P.x, a.vis.pos.z - P.z))[0]
      const back = jump ? 120 : 235, to = at.s.d - back > 5 ? at.s.d - back : 0, clear = !this.buses.some(q => q !== b && q.dir === at.dir && Math.abs(q.d - to) < 70); if (b && clear) { if (to) b.put(at.dir, to); else if (i === 0 && (jump || this.unseen(at.s.p[0], at.s.p[1]) || this.stood > 15)) b.put(0, 0); else if (i > 0) b.put(at.dir, 0) } } }
    if (on) { const S = on.way.stops, h = on.here, k = h ? S.indexOf(h) : on.i; showBoard({ now: S[k]?.n ?? null, next: S.slice(k + 1, k + 4).map(s => s.n), bell: !!on.leg, halt: !!h, clock: `${String(Math.floor(hour)).padStart(2, '0')}:${String(Math.floor(hour % 1 * 60)).padStart(2, '0')}` }) }
    this.ask = on
  }
  private unseen(x: number, z: number) { const dx = x - this.eye.x, dz = z - this.eye.z; return dx * this.look.x + dz * this.look.z < 0 }
  /** Hands the cabins to the buses close by, before the city is drawn. */
  dress(cam: THREE.Vector3, hide: boolean) { const l = hide ? [] : this.buses.map(b => ({ b, d: b === this.ask ? 0 : b.vis.pos.distanceTo(cam) })).filter(o => o.d < 85).sort((a, b) => a.d - b.d).slice(0, this.cabins.length); for (const b of this.buses) b.vis.model = 'busE'; this.cabins.forEach((c, i) => { const b = l[i]?.b; c.group.visible = !!b; if (b) { b.vis.model = 'busN'; c.pose(b.vis.pos, b.vis.quat, b.dir, b.open, b === this.ask || !this.ask && i === 0) } }); return l[0]?.b ?? null }
  /** Riders, drivers and those who wait; between the crowd's begin and end. */
  draw(cam: THREE.Vector3) {
    const C = this.crowd; for (const b of this.buses) { if (b.vis.model !== 'busN' || b.vis.pos.distanceTo(cam) > 60) continue; const put = (r: Rider, x: number, y: number, z: number, yaw: number) => { const o = b.out(x, y, z, this.v); if (Math.hypot(o.x - cam.x, o.z - cam.z) < .42) return; this.q.setFromAxisAngle(Y, yaw).premultiply(b.vis.quat); C.push(r.av, o.x, o.y, o.z, this.q, r.anim, r.hue, r.val, r.scale) }
      put(this.drv, -.6, .54, 3.95, 0); for (const r of b.riders) { const s = r.seat >= 0 && !r.path.length ? SEATS[r.seat] : null, l = b.level(r.x, r.z); let y = s ? s.y : l ?? 0; if (l === null) { const o = b.out(r.x, 0, r.z, this.v); y = b.into(o.x, this.w.groundAt(o.x, o.z, b.vis.pos.y + 1), o.z, this.v).y } put(r, r.x, y, r.z, r.yaw) } }
    for (const q of this.queue.values()) for (const r of q.l) { if (Math.hypot(r.x - cam.x, r.z - cam.z) > 130) continue; this.q.setFromAxisAngle(Y, r.yaw); C.push(r.av, r.x, this.w.groundAt(r.x, r.z), r.z, this.q, r.anim, r.hue, r.val, r.scale) }
  }
}
