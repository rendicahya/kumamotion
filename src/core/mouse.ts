// Looking around with the mouse where the browser cannot hold the pointer.
/** auto: held by the game until that turns out not to work; lock: always held; free: never */
export type MouseMode = 'auto' | 'lock' | 'free'
/** Over a remote desktop the pointer cannot be put back in the middle of the picture: as soon as it is near a border, every little movement is reported as a leap of a third of the picture or more, one way or the other. A hand does not do that between two events. */
export class Leaps {
  private at: number[] = []
  /** True when this movement is no movement of a hand, and must be ignored. */
  test(mx: number, my: number, w: number, h: number, now: number): boolean { if (Math.abs(mx) < w * .3 && Math.abs(my) < h * .3) return false; this.at = [...this.at.filter(t => now - t < 3000), now]; return true }
  /** Too many of them to be a hiccup. */
  get often() { return this.at.length >= 3 }
  clear() { this.at = [] }
}
/** How fast the view keeps turning while a free pointer rests against a border: −1 … 1, 0 anywhere else. */
export const border = (x: number, w: number, zone = .06): number => { const z = w * zone, k = x < z ? x / z - 1 : x > w - z ? (x - w) / z + 1 : 0; return Math.max(-1, Math.min(1, k)) }
