// Wanted system: patrol cars pursue along the road graph, box in, and deploy officers who arrest on contact.
import * as THREE from 'three'
import { clamp, wrapPi } from '../core/mathx'
import type { Collider } from '../world/collide'
import type { World } from '../world/data'
import type { City, Vehicle } from './city'
import type { RoadNet } from './net'
import type { Ped, People, Target } from './people'
interface Unit { v: Vehicle; pts: number[]; i: number; re: number; stuck: number; rev: number; cops: Ped[]; out: boolean; px: number; pz: number; pt: number }
export class Police {
  heat = 0; stars = 0; seen = 0; hidden = 0; units: Unit[] = []; arrest = 0; private spawnT = 0; private met = false; private dir = new THREE.Vector3(); lastX = 0; lastZ = 0
  constructor(private w: World, private col: Collider, private city: City, private net: RoadNet, private people: People, private note: (stars: number, up: boolean) => void) {}
  get searching() { return this.stars > 0 && this.hidden > 1.5 }
  get cool() { return 9 + this.stars * 5 }
  crime(p: number) { this.heat = Math.min(5.6, this.heat + p * (this.heat < 1 ? 1 : .32)); const s = clamp(Math.floor(this.heat), 0, 5); if (s > this.stars) { this.stars = s; this.note(s, true); this.spawnT = Math.min(this.spawnT, 2.5) } this.hidden = 0 }
  set(s: number) { this.heat = s; if (s > this.stars) { this.stars = s; this.note(s, true); this.spawnT = 1.5 } this.hidden = 0 }
  clear(quiet = false) { const had = this.stars; this.met = false; this.heat = 0; this.stars = 0; this.hidden = 0; this.arrest = 0; for (const u of this.units) { u.v.vis.siren = 0; u.v.kind = 'dyn'; u.v.idle = 0; for (const c of u.cops) { c.role = 'civ'; c.state = 'idle'; c.t = 6; c.mission = false } } this.units = []; if (had && !quiet) this.note(0, false) }
  /* The timer for losing the police runs slowly until they first see the player (met). */
  private spawn(t: Target, cam: THREE.Camera) { cam.getWorldDirection(this.dir); for (let k = 0; k < 500; k++) { const d = this.net.dirs[(Math.random() * this.net.dirs.length) | 0]; if (!d || d.cls < 1 || d.w < 5.2 || d.len < 14) continue; const s = d.len * .5, p = d.lanes[0].at(s), dx = p[0] - t.x, dz = p[1] - t.z, r = Math.hypot(dx, dz); if (r < 55 || r > 150 || !d.main) continue; if ((dx * this.dir.x + dz * this.dir.z) / r > .35 && r < 130) continue; if (this.city.near(p[0], p[1], 6).length) continue; const v = this.city.make('crown', 'police', { cop: true }); v.body.place(this.w, p[0], p[1], Math.atan2(p[2], p[3])); const yaw = Math.atan2(-dx, -dz); if (Math.abs(wrapPi(yaw - v.body.yaw)) > 1.7) v.body.place(this.w, p[0], p[1], v.body.yaw + Math.PI); v.vis.siren = 1; v.mission = true; this.city.add(v); this.units.push({ v, pts: [], i: 0, re: 0, stuck: 0, rev: 0, cops: [], out: false, px: p[0], pz: p[1], pt: 0 }); v.body.vx = Math.sin(v.body.yaw) * 8; v.body.vz = Math.cos(v.body.yaw) * 8; return } }
  private steer(u: Unit, t: Target, dt: number) {
    const v = u.v, b = v.body, dx = t.x - b.x, dz = t.z - b.z, D = Math.hypot(dx, dz), y = b.y + .9, clear = D < 60 && !this.col.ray(b.x, y, b.z, t.x, t.y + .9, t.z); let gx = t.x, gz = t.z, vt = 13 + this.stars * 2.2; const tv = Math.hypot(t.vx, t.vz)
    if (clear && D < 45) { const lead = clamp(D / 18, 0, 1.3); gx += t.vx * lead; gz += t.vz * lead; if (this.stars < 3 && tv > 3) vt = Math.min(vt, tv + 1.5 + D * .35) } else { u.re -= dt; if (u.re <= 0) { u.re = 1.4 + Math.random() * .8; const r = this.net.route(b.x, b.z, t.x, t.z, Math.sin(b.yaw), Math.cos(b.yaw)); if (r) { u.pts = r.pts; u.i = 0 } } const la = 7 + Math.abs(b.speed) * .55; while (u.i < u.pts.length / 2 - 1 && Math.hypot(u.pts[u.i * 2] - b.x, u.pts[u.i * 2 + 1] - b.z) < la) u.i++; if (u.pts.length) { gx = u.pts[u.i * 2]; gz = u.pts[u.i * 2 + 1] } }
    const near = D < (t.inCar ? 8.5 : 10) && tv < 2.2; const er = wrapPi(Math.atan2(gx - b.x, gz - b.z) - b.yaw); vt = Math.min(vt, Math.max(5, vt * (1.25 - Math.abs(er) * 1.1))); if (near) vt = 0
    // look for obstacles straight ahead
    const s = Math.sin(b.yaw), c = Math.cos(b.yaw); let dodge = 0; for (const o of this.city.near(b.x + s * 9, b.z + c * 9, 9)) { if (o.veh === v || o.veh?.kind === 'player') continue; const f = (o.x - b.x) * s + (o.z - b.z) * c, l = (o.x - b.x) * c - (o.z - b.z) * s; if (f > 1 && f < 6 + b.speed * .8 && Math.abs(l) < 1.7) { dodge -= (l >= 0 ? 1 : -1) * (1 - f / 22) * .8; vt = Math.min(vt, 9) } }
    if (u.rev > 0) { u.rev -= dt; v.ctl.throttle = -.9; v.ctl.steer = clamp(-er * 1.6, -1, 1); v.ctl.hand = false; return } v.ctl.steer = clamp(er * 1.9 + dodge, -1, 1); const e = vt - b.speed; v.ctl.throttle = near ? (b.speed > .5 ? -1 : 0) : clamp(e * .4, -1, 1); v.ctl.hand = near && b.speed < 1; if (!near && Math.abs(b.speed) < .7) { u.stuck += dt; if (u.stuck > 1.4) { u.stuck = 0; u.rev = 1.1 + Math.random() * .7 } } else u.stuck = 0
  }
  update(dt: number, t: Target, cam: THREE.Camera): boolean {
    if (!this.stars) { this.heat = Math.max(0, this.heat - dt * .03); return false } const want = [0, 1, 2, 3, 5, 6][this.stars]; this.spawnT -= dt; if (this.units.length < want && this.spawnT <= 0) { this.spawn(t, cam); this.spawnT = 4.5 - this.stars * .5 }
    let vis = false; const y = t.y + 1.1
    this.units = this.units.filter(u => { const b = u.v.body, D = Math.hypot(b.x - t.x, b.z - t.z); if (u.v.dead) return false; if (Math.hypot(b.x - u.px, b.z - u.pz) > 12) { u.px = b.x; u.pz = b.z; u.pt = 0 } else u.pt += dt; if (u.pt > 7 && !u.out && D > 45) { u.v.mission = false; u.v.dead = true; this.spawnT = Math.min(this.spawnT, .5); return false } if (D > 260 || b.hp <= 0) { u.v.mission = false; u.v.kind = 'dyn'; u.v.vis.siren = 0; return false } if (D < 65 && !this.col.ray(b.x, b.y + 1.2, b.z, t.x, y, t.z)) vis = true
      if (!u.out) { this.steer(u, t, dt); if (D < 11 && Math.hypot(b.vx, b.vz) < 1.5 && Math.hypot(t.vx, t.vz) < 4) { u.out = true; const n = this.stars > 2 ? 2 : 1; for (let i = 0; i < n; i++) { const p = this.people.make('cop'), sd = i ? 1 : -1; this.people.at(p, b.x + Math.cos(b.yaw) * sd * 1.5, b.z - Math.sin(b.yaw) * sd * 1.5, b.yaw, b.y + 1); p.state = 'cop'; p.mission = true; p.car = u.v; u.cops.push(p) } } } else { u.v.ctl.throttle = 0; u.v.ctl.hand = true; u.v.ctl.steer = 0; if (D > 32 || (t.inCar && Math.hypot(t.vx, t.vz) > 6 && D > 14)) { u.out = false; for (const c of u.cops) if (c.state === 'cop' || c.state === 'getup') c.gone = true; u.cops = [] } } return true })
    let grab = false; for (const u of this.units) for (const c of u.cops) { const D = Math.hypot(c.x - t.x, c.z - t.z); if (D < 30 && c.state === 'cop' && !this.col.ray(c.x, c.y + 1.5, c.z, t.x, y, t.z)) vis = true; if (c.state === 'cop' && D < (t.inCar ? 2.3 : 1.35) && Math.hypot(t.vx, t.vz) < (t.inCar ? 1.2 : 2.6)) grab = true }
    this.arrest = grab ? this.arrest + dt : Math.max(0, this.arrest - dt * .8); if (vis) { this.hidden = 0; this.lastX = t.x; this.lastZ = t.z } else { let n = 1e9; for (const u of this.units) n = Math.min(n, Math.hypot(u.v.body.x - t.x, u.v.body.z - t.z)); this.hidden += dt * (!this.met || n < 60 ? .3 : 1) } if (vis) this.met = true; if (this.hidden > this.cool) this.clear(); return this.arrest > 1.5
  }
}
