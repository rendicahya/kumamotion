// Fixed-time traffic lights, one controller per junction. A scramble junction has a third phase in which only people move.
import type { World } from '../world/data'
export type Light = 'g' | 'y' | 'r'
/** Pedestrian light: steady green, flashing green (do not start), red. */
export type Man = 'g' | 'f' | 'r'
export interface Head { x: number; z: number; nx: number; nz: number; it: number; ph: number }
const G = 17, Y = 3, R = 2.5, CYC = 2 * (G + Y + R), FLASH = 4.5
/** Scramble: green per road, everyone-walks phase and how long of it one may still set out. */
const SG = 19, SP = SG + Y + R, SW = 26, SGO = 13, SCYC = 2 * SP + SW + 1
export class Signals {
  readonly phaseOf: number[]; t = 0; private off: number[]; private scr: boolean[]
  constructor(w: World) {
    const ref = new Map<number, number>()
    this.phaseOf = w.j.signals.map(s => { const a = Math.atan2(s.t[1], s.t[0]); if (!ref.has(s.it)) { const big = w.j.signals.filter(q => q.it === s.it).sort((p, q) => q.big - p.big || q.l - p.l)[0]; ref.set(s.it, Math.atan2(big.t[1], big.t[0])) } const d = Math.abs(Math.sin(a - ref.get(s.it)!)); return d < .62 ? 0 : 1 })
    this.off = w.j.inter.map((q, i, l) => { const c = l.find((o, k) => k <= i && Math.hypot(o.c[0] - q.c[0], o.c[1] - q.c[1]) < 50)!.c; return ((c[0] * .06 + c[1] * .02) % CYC + CYC) % CYC }) // neighbours this close are one junction with one clock
    this.scr = w.j.inter.map(q => !!q.s)
  }
  update(dt: number) { this.t += dt }
  scramble(it: number): boolean { return this.scr[it] }
  /** Seconds since this phase turned green, within its cycle. */
  private at(it: number, ph: number): number { return this.scr[it] ? (this.t + this.off[it] + (ph ? SCYC - SP : 0)) % SCYC : (this.t + this.off[it] + (ph ? CYC / 2 : 0)) % CYC }
  /** Seconds since everyone may walk at a scramble; negative while cars have the junction. */
  private all(it: number): number { return this.at(it, 0) - 2 * SP }
  state(it: number, ph: number): Light { const c = this.at(it, ph), g = this.scr[it] ? SG : G; return c < g ? 'g' : c < g + Y ? 'y' : 'r' }
  /** Seconds until the light for this phase turns red; 0 when not green. */
  greenLeft(it: number, ph: number): number { return Math.max(0, (this.scr[it] ? SG : G) - this.at(it, ph)) }
  /** Pedestrians cross the approach whose vehicles are red; at a scramble they all cross at once. */
  walk(it: number, ph: number): boolean { return this.walkLeft(it, ph) > 0 }
  /** Seconds of steady green man left, and seconds since it came on (only meaningful while it shows). */
  walkLeft(it: number, ph: number): number { if (this.scr[it]) { const a = this.all(it); return a < 0 ? 0 : Math.max(0, SGO - a) } return Math.max(0, this.greenLeft(it, 1 - ph) - FLASH) }
  walkFor(it: number, ph: number): number { return this.scr[it] ? this.all(it) : G - this.greenLeft(it, 1 - ph) }
  /** Seconds until cars get the green to drive over this crossing (at a scramble: over any of them). */
  openIn(it: number, ph: number): number { return this.scr[it] ? SCYC - this.at(it, 0) : CYC - this.at(it, ph) }
  man(it: number, ph: number): Man { if (this.walk(it, ph)) return 'g'; if (this.scr[it]) { const a = this.all(it); return a >= 0 && a < SGO + 8 ? 'f' : 'r' } return this.greenLeft(it, 1 - ph) > .6 ? 'f' : 'r' }
}
