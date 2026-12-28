// Trains of the Kumamoto Electric Railway and of the JR Hohi line, and the crossings that close for them.
import * as THREE from 'three'
import { Path, clamp } from '../core/mathx'
import type { VehVisual } from '../gfx/fleet'
import type { World } from '../world/data'
import type { Gate, Rail, RailOut } from '../world/rail'
import { below } from '../world/zones'
import { Tram, type City, type Mover } from './city'
/** A two-car train that shuttles between the ends of its line. */
export class Train extends Tram {
  dir: 1 | -1 = 1; protected i: number; private odo = 0; /** half a train, half a car, bogie from the middle of a car, top speed */ readonly half: number; private readonly car: number; private readonly bogie: number; private readonly top: number; protected halts: { s: number; hold: number; u: number; W: number; out?: boolean }[]
  /** where its doors open, while it stands at a platform */ exit: [number, number] | null = null
  /** about to run on to where the map ends */ leaves = false
  constructor(public rail: Rail, line: number, start: number, readonly tint: [number, number, number], end?: 'open' | 'on', model: 'rail' | 'jr' = 'rail') {
    super(rail.path, model, 0, line); [this.half, this.car, this.bogie, this.top] = model === 'jr' ? [20.2, 10.05, 6.9, 19] : [16.3, 8.05, 5, 12.5]; this.halts = rail.stops.map((h, i, a) => ({ s: h.at ?? h.s, u: h.u, W: h.W, hold: i === 0 && end !== 'open' || i === a.length - 1 ? 34 : 16 })); if (end === 'open') this.halts.unshift({ s: -40, u: 1, W: 2, hold: 45, out: true }); if (end === 'on') this.halts.push({ s: rail.path.length + 40, u: 1, W: 2, hold: 45, out: true }); if (model === 'jr') { this.halts[0].hold = 26; this.halts = [{ s: 50, u: 1, W: 2, hold: 16, out: true }, ...this.halts, { s: rail.path.length - 40, u: 1, W: 2, hold: 16, out: true }] } this.i = start; this.d = this.halts[start].s; this.dwell = 4 + start * 9; this.dir = start === this.halts.length - 1 ? -1 : 1; this.stand(); this.place()
  }
  get next() { return this.halts[this.i] }
  protected stand() { const h = this.next, n = this.halts[this.i + (this.i === 0 ? 1 : this.i === this.halts.length - 1 ? -1 : this.dir)]; this.leaves = !!n?.out; if (h.out) { this.exit = null; return } const o = this.path.at(h.s + this.dir * 6), u = (1.5 + h.W * .5) * h.u; this.exit = [o[0] + o[3] * u, o[1] - o[2] * u] }
  override step(dt: number, city: City) {
    if (this.dwell > 0) { this.dwell -= dt; this.v = 0; if (this.dwell <= 0) { if (this.i === 0) this.dir = 1; else if (this.i === this.halts.length - 1) this.dir = -1; this.i += this.dir; this.exit = null; this.leaves = false } this.place(); return }
    let gap = Math.max(0, (this.next.s - this.d) * this.dir); const p = [0, 0, 0, 0]; let stop = false
    if (this.d > 0 && this.d < this.path.length) for (let k = this.half + 1; k < this.half + 42 && !stop; k += 2) { const s = this.d + this.dir * k; if (s < 0 || s > this.path.length) break; this.path.at(s, p); if (below(p[0], p[1])) continue; for (const o of city.near(p[0], p[1], 1.1)) if (o.tram !== this && !o.gate) { gap = Math.min(gap, Math.max(0, k - this.half - 3)); stop = true; break } }
    if (stop && this.v > 2 && this.ring <= 0) { city.hooks.sfx('trainhorn', p[0], this.parts[0].pos.y + 2, p[1], 1); this.ring = 4 } this.ring -= dt
    const vt = Math.min(this.top, Math.sqrt(2 * .85 * Math.max(0, gap - .05))); this.v = this.v < vt ? Math.min(vt, this.v + .75 * dt) : Math.max(vt, this.v - (stop ? 2.4 : 1.1) * dt); this.d += this.v * this.dir * dt; this.odo += this.v * dt
    if (!stop && gap < .12) { this.dwell = this.next.hold; this.v = 0; this.stand() }
    this.place(); if (this.odo > 20) { this.odo -= 20; const q = this.parts[0].pos; if (this.v > 3) city.hooks.sfx('joint', q.x, q.y, q.z, clamp(this.v / 12, .3, 1), 1 / Math.max(3, this.v)) }
  }
  private pt(d: number): number[] { const p = this.path, o = p.at(d); if (d < 0) { o[0] += o[2] * d; o[1] += o[3] * d } else if (d > p.length) { o[0] += o[2] * (d - p.length); o[1] += o[3] * (d - p.length) } return o }
  protected place() { const B = this.bogie; this.parts = [1, -1].map((k, i) => { const c = this.d + this.dir * k * this.car, a = this.pt(c + B * this.dir), b = this.pt(c - B * this.dir), pos = this.parts[i]?.pos ?? new THREE.Vector3(); pos.set((a[0] + b[0]) / 2, (this.rail.y(c + B) + this.rail.y(c - B)) / 2, (a[1] + b[1]) / 2); return { pos, yaw: Math.atan2(a[0] - b[0], a[1] - b[1]) + (i ? Math.PI : 0), half: this.car } }) }
  /** Seconds until the nose reaches s, 0 while the train covers it, or null when it is not coming. */
  eta(s: number): number | null { const D = (s - this.d) * this.dir, H = this.half; if (Math.abs(D) < H + 3) return this.dwell > 9 && Math.abs(D) > H + 1 ? null : 0; if (this.dwell > 0) return null; if (D < 0 || (this.next.s - this.d) * this.dir < D - H) return null; return (D - H) / Math.max(this.v, 7) }
}
/** The JR Hohi line is a single track that opens into two at Tatsutaguchi. Two trains run at a time: they come in from both ends, pass each other in the station and leave again. Northbound takes the track by the station house. */
export class HohiTrain extends Train {
  mate!: HohiTrain; /** halts reached so far */ leg = 0; /** track in use */ k: number
  constructor(private tracks: Rail[], k: 0 | 1, line: number) { super(tracks[k], line, k * 2, [1, 1, 1], undefined, 'jr'); this.k = k; this.dwell = 3 }
  /** Riders stay on: it turns round out there and brings them back. */
  protected override stand() { super.stand(); this.leaves = false }
  private track(k: number) { this.k = k; this.rail = this.tracks[k]; this.path = this.rail.path; this.halts[1].s = this.rail.stops[0].at!; this.halts[1].u = this.rail.stops[0].u; this.halts[2].s = this.path.length - 40 }
  override step(dt: number, city: City) {
    if (this.dwell > 0) { if (this.mate.leg < this.leg) this.dwell = Math.max(this.dwell, 11); else if (this.dwell <= dt && this.leg && this.halts[this.i].out) { this.track(1 - this.k); this.d = this.halts[this.i].s } super.step(dt, city); return }
    super.step(dt, city); if (this.dwell > 0) this.leg++
  }
  /** Set down in the middle of a run: the other one is put where it belongs. */
  resume() { const m = this.mate; this.track(this.k); m.track(1 - this.k); m.i = 2 - this.i; m.dir = this.dir > 0 ? -1 : 1; m.leg = this.leg; m.v = this.v; m.dwell = this.dwell; m.d = m.path.length - this.d; if (m.dwell > 0) { m.d = m.halts[m.i].s; m.stand() } m.place(); if (this.dwell > 0) this.stand() }
}
/** Sets that rest in the yard beside Kita-Kumamoto station. */
export function yardTrains(w: World): VehVisual[] {
  const out: VehVisual[] = [], Y = new THREE.Vector3(0, 1, 0); for (const [i, z0, n, c, body] of [[3, -2392, 2, [.05, .22, .6], [1, 1, 1]], [6, -2425, 2, [.75, .06, .06], [1, .72, .16]], [7, -2420, 1, [.9, .8, .3], [.3, .62, .32]], [1, -2400, 2, [.85, .7, .2], [.85, .12, .14]]] as [number, number, number, [number, number, number], [number, number, number]][]) { const l = w.j.rail.yard[i], p = new Path(l.filter((_, k) => k % 4 < 2)), s = p.nearest(1365, z0).s; for (let k = 0; k < n; k++) { const a = p.at(s + k * 16.1 + 5), b = p.at(s + k * 16.1 - 5), x = (a[0] + b[0]) / 2, z = (a[1] + b[1]) / 2; out.push({ model: 'rail', pos: new THREE.Vector3(x, w.heightAt(x, z) + .19, z), quat: new THREE.Quaternion().setFromAxisAngle(Y, Math.atan2(a[0] - b[0], a[1] - b[1]) + (k ? 0 : Math.PI)), a: new THREE.Color(...body), b: new THREE.Color(...c), brake: 0, head: 0, ind: 0, siren: 0, dmg: 0, steer: 0, spin: 0, seed: k, still: true }) } } return out
}
interface State { g: Gate; on: number; off: number; lit: number; beat: number; entry: number; exit: number }
export class Crossings {
  private list: State[]; private clock = 0
  constructor(private out: RailOut, private trains: Train[]) { this.list = out.gates.map(g => ({ g, on: -1, off: 0, lit: -1, beat: 0, entry: 1, exit: 1 })) }
  /** Bells, lamps and arms; `x`, `z` is where the listener stands. */
  update(dt: number, x: number, z: number, sfx: (n: string, x: number, y: number, z: number, vol: number) => void) {
    this.clock += dt; let dirty = false
    for (const s of this.list) { const near = this.trains.some(t => s.g.rails.some(q => { if (q.r !== t.rail) return false; const e = t.eta(q.s); return e !== null && e < 17 })); if (near) { s.on = s.on < 0 ? 0 : s.on + dt; s.off = 0 } else if (s.on >= 0) { s.off += dt; if (s.off > .8) s.on = -1 }
      const down = s.on >= 0, a = clamp(s.entry + (down && s.on > 3 ? -dt : down ? 0 : dt) / 3.6), b = clamp(s.exit + (down && s.on > 5.5 ? -dt : down ? 0 : dt) / 3.6), lit = down ? Math.floor(this.clock / .55) % 2 : -1
      if (a !== s.entry || b !== s.exit || lit !== s.lit) { s.entry = a; s.exit = b; s.lit = lit; const e = (v: number) => v * v * (3 - 2 * v); this.out.pose(s.g, e(a), e(b), lit); dirty = true }
      if (down) { s.beat -= dt; if (s.beat <= 0) { s.beat += .46; if (s.beat < 0) s.beat = .46; if (Math.hypot(s.g.x - x, s.g.z - z) < 230) sfx('fumikiri', s.g.x, 0, s.g.z, a > 0 ? 1 : .55) } } else s.beat = 0 }
    if (dirty) this.out.flush()
  }
  /** While the lamps flash nobody drives or walks in; whoever is between the arms may leave. A driver also waits outside until there is room on the far side. */
  movers(out: Mover[], city: City) { for (const { g, on } of this.list) for (const e of g.ends) { const shut = on > .4, far = g.ends.find(q => q.k !== e.k), m = g.hw < 2.6 ? 0 : -e.k * g.hw / 2, at = (a: number, u: number): [number, number] => [g.x + g.t[0] * a + g.t[1] * u, g.z + g.t[1] * a - g.t[0] * u]; let full = false; if (!shut && far) for (let a = 0; a < 8 && !full; a += 2) full = city.near(...at(far.at + far.k * a, m), 1).some(o => o.veh?.kind === 'ai' && Math.hypot(o.vx, o.vz) < 1.2); if (shut || full) for (let u = shut ? -g.hw : m - 1; u <= (shut ? g.hw : m + 1) + .01; u += 1.1) out.push({ x: g.x + g.t[0] * (e.at + e.k * .5) + g.t[1] * u, z: g.z + g.t[1] * (e.at + e.k * .5) - g.t[0] * u, vx: 0, vz: 0, r: .5, veh: null, gate: [-g.t[0] * e.k, -g.t[1] * e.k], cars: !shut }) } }
}
