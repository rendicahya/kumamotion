// Stroll mode: place notes, benches, guided walks and the sound of the surroundings. No missions, no police.
import { daylight, season } from '../core/season'
import type { Audio } from '../core/audio'
import { t } from '../core/i18n'
import type { Input } from '../core/input'
import { clamp, dampAngle, wrapPi } from '../core/mathx'
import type { City } from '../sim/city'
import type { WalkNet } from '../sim/net'
import type { People } from '../sim/people'
import type { Signals } from '../sim/signals'
import type { Collider } from '../world/collide'
import type { World } from '../world/data'
import { key, type Hud } from './hud'
import type { Save } from './missions'
import { PLACES, TOURS, type Place, type Tour } from './places'
import type { Cam, Player } from './player'
interface Walk { tour: Tour; i: number; p: number[]; cross: Map<number, { it: number; ph: number }>; k: number; hold: number; stuck: number; best: number }
export class Stroll {
  on = false; tour: Walk | null = null; private seen = new Set<string>(); private cardT = 0; private card: HTMLElement; private scanT = 0; private amb = { green: 0, crowd: 0, river: 0, road: 0 }; private idle = 0; private look: [number, number, number] | null = null
  constructor(private w: World, private col: Collider, private walk: WalkNet, private sig: Signals, private player: Player, private cam: Cam, private hud: Hud, private audio: Audio, private save: Save, private city: City, private people: People, private clock: { hour: number }) { this.card = document.createElement('div'); this.card.className = 'card'; hud.root.append(this.card) }
  begin() { this.on = true; this.player.calm = true; this.cam.fp = true; this.cam.view = 0; this.cam.snap = true; this.hud.root.classList.add('calm'); this.hud.objective(''); this.hud.timerText(null); this.seen.clear() }
  end() { this.on = false; this.stopTour(); this.player.calm = false; this.player.seat = null; this.cam.fp = false; this.cam.view = 0; this.cam.snap = true; this.hud.root.classList.remove('calm'); this.card.classList.remove('on'); this.audio.ambient(null) }
  /** Jumps to a place, onto its nearest path, facing what is worth seeing. */
  /** The heading closest to want that does not stare into a wall. */
  private view(x: number, z: number, want: number) { const y = this.w.groundAt(x, z) + 1.5; let best = want, score = -1; for (let k = 0; k < 16; k++) { const a = want + (k & 1 ? 1 : -1) * Math.ceil(k / 2) * .3927, h = this.col.ray(x, y, z, x + Math.sin(a) * 60, y, z + Math.cos(a) * 60), s = Math.min(45, (h?.t ?? 1) * 60) - Math.ceil(k / 2) * 3; if (s > score) { score = s; best = a } } return best }
  goTo(p: Place | [number, number]) { this.stopTour(); const at = Array.isArray(p) ? p : p.at, s = !Array.isArray(p) && p.from ? [...p.from] : this.path(at[0], at[1]); this.player.seat = null; this.player.teleport(s[0], s[1], 0); const l = Array.isArray(p) ? null : p.look ?? null, q = l ?? [at[0], 0, at[1]]; const far = Math.hypot(q[0] - s[0], q[2] - s[1]) > 4; this.cam.yaw = this.player.yaw = l || Array.isArray(p) && far ? Math.atan2(q[0] - s[0], q[2] - s[1]) : this.view(s[0], s[1], far ? Math.atan2(q[0] - s[0], q[2] - s[1]) : s[2] ?? 0); this.cam.pitch = l ? -.06 : .02; this.cam.snap = true; this.card.classList.remove('on'); this.cardT = 0; this.scanT = .9; if (!Array.isArray(p)) this.seen.delete(p.id) }
  private path(x: number, z: number): number[] { let b = 1e9, r = [x, z, 0]; for (const w of this.walk.walks) { const m = w.path.at(w.path.length / 2); if (w.node[0] < 0 || Math.hypot(m[0] - x, m[1] - z) > w.path.length / 2 + 80) continue; const q = w.path.nearest(x, z); if (q.d < b) { b = q.d; const o = w.path.at(q.s); r = [o[0], o[1], Math.atan2(o[2], o[3])] } } return r }
  startTour(T: Tour) { this.stopTour(); const at = this.point(T.stops[0]); if (Math.hypot(at[0] - this.player.x, at[1] - this.player.z) > 60) { const p = PLACES.find(q => q.id === T.stops[0]); this.goTo(p ?? at) } if (T.hour !== undefined) this.clock.hour = T.hour; this.player.seat = null; this.tour = { tour: T, i: 0, p: [], cross: new Map(), k: 0, hold: 3.5, stuck: 0, best: 1e9 }; this.hud.help(t(`Tur dimulai. Gerakkan mouse untuk melihat sekeliling. Tekan ${key('W')} untuk berhenti dan berjalan sendiri.`, `The walk begins. Move the mouse to look around. Press ${key('W')} to stop and walk on your own.`), 8) }
  stopTour() { this.tour = null; this.player.auto = null; this.look = null }
  private point(s: string | [number, number]): [number, number] { return typeof s === 'string' ? PLACES.find(p => p.id === s)!.at : s }
  private leg(T: Walk): boolean { // plan the way to stop i
    const P = this.player, id = T.tour.stops[T.i]; if (id === 'roof') { const l = this.w.lanes.find(q => q.join === true); if (!l) return false; const r = this.walk.route(P.x, P.z, l.p[0], l.p[1]); T.p = [...(r?.p ?? []), ...l.p]; T.cross = r?.cross ?? new Map() } else { const a = this.point(id), r = this.walk.route(P.x, P.z, a[0], a[1]); if (!r) return false; T.p = r.p; T.cross = r.cross }
    let k = 0, b = 1e9; for (let i = 0; i < Math.min(12, T.p.length / 2); i++) { const d = Math.hypot(T.p[i * 2] - P.x, T.p[i * 2 + 1] - P.z); if (d < b) { b = d; k = i } } T.k = k; T.stuck = 0; T.best = 1e9; return true }
  private guide(dt: number, inp: Input) {
    const T = this.tour!, P = this.player; if (inp.enabled && (Math.abs(inp.my) > .5 || Math.abs(inp.mx) > .5)) { this.stopTour(); this.hud.help(t('Tur dihentikan. Silakan jalan sendiri.', 'Walk ended. You are on your own now.'), 4); return }
    if (T.hold > 0) { T.hold -= dt; P.auto = null; if (T.hold <= 0) { this.look = null; T.i++; if (T.i >= T.tour.stops.length) { this.stopTour(); this.hud.help(t('Tur selesai. Selamat melanjutkan jalan-jalan!', 'That is the end of the walk. Enjoy the rest of your stroll!'), 7); return } if (!this.leg(T)) T.hold = .01 } }
    else {
      const n = T.p.length / 2, x = T.p[T.k * 2], z = T.p[T.k * 2 + 1], d = Math.hypot(x - P.x, z - P.z), c = T.cross.get(T.k - 1); if (d < (T.stuck > .6 ? 2.2 : 1)) { T.k++; T.stuck = 0; T.best = 1e9; if (T.k >= n) { const pl = PLACES.find(q => q.id === T.tour.stops[T.i]); T.hold = 8; this.look = pl?.look ?? null; P.auto = null; return } } else if (d < T.best - .15) { T.best = d; T.stuck = 0 } else if (P.auto) T.stuck += dt; if (T.stuck > 2.4 && !c) for (let q = Math.min(n - 1, T.k + 4); q > T.k; q--) { const X = T.p[q * 2], Z = T.p[q * 2 + 1]; if (T.cross.has(q) || T.cross.has(q - 1) || Math.hypot(X - P.x, Z - P.z) > 16 || this.col.ray(P.x, P.y + 1, P.z, X, this.w.groundAt(X, Z) + 1, Z)) continue; T.k = q; T.stuck = 0; T.best = 1e9; return } // cut a corner that is blocked
      if (T.stuck > 6.4) { if (location.hash.includes('dev')) console.log('tour stuck', T.tour.id, T.i, P.x | 0, P.z | 0, 'to', x | 0, z | 0); P.x = x; P.z = z; P.y = this.w.groundAt(x, z, P.y + 2.5); T.stuck = 0; T.best = 1e9 }
      const start = T.k > 0 && c ? Math.hypot(T.p[T.k * 2 - 2] - P.x, T.p[T.k * 2 - 1] - P.z) < 1.6 : false; P.auto = start && !this.sig.walk(c!.it, c!.ph) ? null : { x, z, sp: 1.5 }; if (P.auto && T.stuck > .5) { const side = (Math.floor(T.stuck / 1.6) % 2 ? -1 : 1) * 2.4 / (d || 1), back = T.stuck % 1.6 < .5 ? .6 : 0; P.auto.x = P.x + (x - P.x) / (d || 1) * (1 - back * 2) + (z - P.z) * side; P.auto.z = P.z + (z - P.z) / (d || 1) * (1 - back * 2) - (x - P.x) * side }
    }
    if (this.idle > 2.2) { let a: number | null = null; if (this.look && T.hold > 0) { a = Math.atan2(this.look[0] - P.x, this.look[2] - P.z); const h = this.look[1] - P.y - 1.6, D = Math.hypot(this.look[0] - P.x, this.look[2] - P.z); this.cam.pitch += (-Math.atan2(h, D) * .8 - this.cam.pitch) * Math.min(1, dt * .9) } else if (T.k * 2 < T.p.length && T.hold <= 0) { const k = Math.min(T.p.length / 2 - 1, T.k + 2); a = Math.atan2(T.p[k * 2] - P.x, T.p[k * 2 + 1] - P.z); this.cam.pitch += (.02 - this.cam.pitch) * Math.min(1, dt * .8) } if (a !== null && Math.abs(wrapPi(a - this.cam.yaw)) > .01) this.cam.yaw = dampAngle(this.cam.yaw, a, 1.3, dt) }
  }
  private note(p: Place) { const got = p.stamp && !this.save.stamps.includes(p.stamp); if (got) this.save.stamps.push(p.stamp!); this.card.innerHTML = `<b>${p.name[0]}</b>${p.name[0] === p.name[1] ? '' : `<i>${t(p.name[1], p.name[2])}</i>`}<p>${t(...p.fact)}</p>${got ? `<small>${t('Stempel baru di buku stempelmu', 'New stamp in your stamp book')}</small>` : ''}`; this.card.classList.add('on'); this.cardT = 12 }
  update(dt: number, inp: Input, use: boolean): string {
    const P = this.player; this.idle = inp.lx || inp.ly ? 0 : this.idle + dt; if (this.tour) this.guide(dt, inp)
    if (this.cardT > 0) { this.cardT -= dt; if (this.cardT <= 0) this.card.classList.remove('on') }
    this.scanT -= dt; if (this.scanT <= 0) { this.scanT = .5; this.scan(); for (const p of PLACES) { const d = Math.hypot(P.x - p.at[0], P.z - p.at[1]), up = p.minY === undefined || P.y > p.minY; if (d < p.r && up && !this.seen.has(p.id) && this.cardT < 4 && P.mode !== 'tram') { if (p.id === 'sakura' && P.y > 25) continue; this.seen.add(p.id); this.note(p); break } if (d > p.r + 90) this.seen.delete(p.id) } }
    const [up, dn] = daylight(), hr = this.clock.hour, night = hr < up - .9 || hr > dn + .35 ? 1 : 0; this.audio.ambient({ ...this.amb, night, dusk: !night && (hr > dn - 1.1 || hr < up), season: season.now, rain: 0, arcade: this.w.inArcade(P.x, P.z) }, dt)
    if (P.seat) return `${key('W')} ${t('Berdiri', 'Stand up')}`; if (P.mode !== 'foot' || this.tour) return ''
    for (const s of this.w.seats) if (Math.abs(s[0] - P.x) < 1.5 && Math.abs(s[2] - P.z) < 1.5 && Math.abs(s[1] - P.y) < 1) { if (use) { const open = (a: number) => this.col.ray(s[0], s[1] + 1.2, s[2], s[0] + Math.sin(a) * 40, s[1] + 1.2, s[2] + Math.cos(a) * 40)?.t ?? 1, yaw = open(s[3] + Math.PI) > open(s[3]) + .15 ? wrapPi(s[3] + Math.PI) : s[3], a = [Math.sin(yaw), Math.cos(yaw)]; const k = -P.people.benchTaken(s[0], s[2]) * .46; P.seat = [s[0] + a[0] * .1 + a[1] * k, s[1], s[2] + a[1] * .1 - a[0] * k, yaw]; this.cam.yaw = yaw; this.cam.pitch = 0 } return `${key('E')} ${t('Duduk', 'Sit down')}` } return ''
  }
  private scan() {
    const P = this.player, A = this.amb; let g = 0, c = 0, r = 0, v = 0; for (const T of this.w.j.trees) if (Math.abs(T[0] - P.x) < 38 && Math.abs(T[1] - P.z) < 38) g += T[3]; for (const p of this.people.list) { const d = Math.hypot(p.x - P.x, p.z - P.z); if (d < 26) c += 1 - d / 26 } for (let k = 0; k < 24; k++) { const a = k * .785, d = [7, 18, 34][(k / 8) | 0]; if (this.w.waterAt(P.x + Math.sin(a) * d, P.z + Math.cos(a) * d) !== null) r = Math.max(r, 1.1 - d / 40) } for (const q of this.city.all) { const d = Math.hypot(q.body.x - P.x, q.body.z - P.z); if (d < 60) v += clamp(Math.hypot(q.body.vx, q.body.vz) / 12) * (1 - d / 60) ** 2 }
    A.green = clamp(g / 24); A.crowd = clamp(c / 9); A.river = r; A.road = clamp(v / 2.4) }
}
export { PLACES, TOURS }
