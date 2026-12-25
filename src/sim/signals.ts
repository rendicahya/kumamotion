// Fixed-time two-phase traffic lights, one controller per junction.
import type { World } from '../world/data'
export type Light = 'g' | 'y' | 'r'
export interface Head { x: number; z: number; nx: number; nz: number; it: number; ph: number }
const G = 17, Y = 3, R = 2.5, CYC = 2 * (G + Y + R)
export class Signals {
  readonly phaseOf: number[]; t = 0; private off: number[]
  constructor(w: World) {
    const ref = new Map<number, number>()
    this.phaseOf = w.j.signals.map(s => { const a = Math.atan2(s.t[1], s.t[0]); if (!ref.has(s.it)) { const big = w.j.signals.filter(q => q.it === s.it).sort((p, q) => q.big - p.big || q.l - p.l)[0]; ref.set(s.it, Math.atan2(big.t[1], big.t[0])) } const d = Math.abs(Math.sin(a - ref.get(s.it)!)); return d < .62 ? 0 : 1 })
    this.off = w.j.inter.map((q, i, l) => { const c = l.find((o, k) => k <= i && Math.hypot(o.c[0] - q.c[0], o.c[1] - q.c[1]) < 50)!.c; return ((c[0] * .06 + c[1] * .02) % CYC + CYC) % CYC }) // neighbours this close are one junction with one clock
  }
  update(dt: number) { this.t += dt }
  state(it: number, ph: number): Light { const c = (this.t + this.off[it] + (ph ? CYC / 2 : 0)) % CYC; return c < G ? 'g' : c < G + Y ? 'y' : 'r' }
  /** Seconds until the light for this phase turns red; 0 when not green. */
  greenLeft(it: number, ph: number): number { const c = (this.t + this.off[it] + (ph ? CYC / 2 : 0)) % CYC; return c < G ? G - c : 0 }
  /** Pedestrians cross the approach whose vehicles are red. */
  walk(it: number, ph: number): boolean { return this.walkLeft(it, ph) > 0 }
  /** Seconds of steady green man left, and seconds since it came on (only meaningful while it shows). */
  walkLeft(it: number, ph: number): number { return Math.max(0, this.greenLeft(it, 1 - ph) - 4.5) }
  walkFor(it: number, ph: number): number { return G - this.greenLeft(it, 1 - ph) }
}
