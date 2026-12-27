// What the sky is doing and what it leaves behind: clouds, rain, snowfall, wet streets, a white cover that melts.
import { damp } from '../core/mathx'
/** `white`: clear sky over the snow that has fallen. */
export type Kind = 'clear' | 'cloudy' | 'rain' | 'snow' | 'white'
const CLOUD: Record<Kind, number> = { clear: .3, cloudy: .72, rain: .93, snow: .9, white: .22 }
export class Weather {
  kind: Kind = 'clear'; /** seconds until the next change */ t = 300; cloud = .32; /** falling now, 0..1 */ rain = 0; snow = 0; /** on the ground, 0..1 */ wet = 0; cover = 0
  constructor(private R: () => number = Math.random) {}
  /** Lets the weather turn to this by itself. */
  turn(k: Kind, t = 260) { this.kind = k; this.t = t }
  /** The weather as it is some time after it has settled in. */
  pick(k: Kind) { this.turn(k, 1500); this.cloud = CLOUD[k]; this.rain = k === 'rain' ? 1 : 0; this.snow = k === 'snow' ? 1 : 0; this.cover = k === 'white' ? 1 : k === 'snow' ? .8 : 0; this.wet = k === 'rain' ? 1 : this.cover ? .45 : 0 }
  /** cold: only then does it snow by itself. It does on a few days of a Kumamoto winter. */
  step(dt: number, cold: boolean) {
    if ((this.t -= dt) <= 0) { const k = this.R(); this.turn(this.kind === 'snow' && k < .6 ? 'white' : k < .56 ? 'clear' : k < .82 ? 'cloudy' : cold && this.R() < .5 ? 'snow' : 'rain', 200 + this.R() * 260) }
    const k = this.kind; this.cloud = damp(this.cloud, CLOUD[k], .06, dt); this.rain = damp(this.rain, k === 'rain' && this.cloud > .75 ? 1 : 0, .12, dt); this.snow = damp(this.snow, k === 'snow' && this.cloud > .75 ? 1 : 0, .12, dt)
    this.cover = Math.min(1, Math.max(0, this.cover + dt * (this.snow > .15 ? this.snow / 170 : this.rain > .3 ? -1 / 60 : k === 'white' ? -1 / 1500 : -1 / 260)))
    const wet = this.rain > .15 ? 1 : this.snow > .15 || this.cover > .06 ? .45 : 0; this.wet = damp(this.wet, wet, wet > this.wet ? .1 : .012, dt)
  }
}
