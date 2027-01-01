import { SEASONS, daylight, season } from '../src/core/season'
import { DRINKS, DROP, TAKE, machineAt, onSale } from '../src/game/vending'
import { SIP, sipAt } from '../src/gfx/crowd'
import { complete, suggest } from '../src/core/settings'
import { describe, expect, it, vi } from 'vitest'
import { Path, rng, segDist, wrapPi } from '../src/core/mathx'
import { Body, FALLEN, SPECS, STAND, carVsCar, town } from '../src/sim/carphys'
import { SEATS, cockpit } from '../src/gfx/cockpit'
import { ROLE } from '../src/gfx/coach'
import type { ModelInfo } from '../src/gfx/fleet'
import { Weather } from '../src/sim/weather'
import { MOTO, withMotos, type World } from '../src/world/data'
import { Leaps, border } from '../src/core/mouse'
import * as THREE from 'three'
import { readFileSync } from 'node:fs'
import { other } from '../src/core/release'
import { splitWide, tiles } from '../src/gfx/split'
const flat = { groundAt: () => 0, heightAt: () => 0, carriage: () => 3, road: () => 3, half: 1e6 } as unknown as World, info = { w: 1.7, h: 1.45, L: 4.2, wheels: [], wheelBase: 2.5, a: 1.25, b: 1.25 } as unknown as ModelInfo
const drive = (b: Body, s: number, throttle: number, steer: number, hand = false) => { for (let t = 0; t < s; t += 1 / 60) b.step(1 / 60, { throttle, steer, hand }, flat) }
describe('math', () => {
  it('walks a path by arc length', () => { const p = new Path([0, 0, 10, 0, 10, 10]); expect(p.length).toBeCloseTo(20); const o = p.at(15); expect(o[0]).toBeCloseTo(10); expect(o[1]).toBeCloseTo(5); expect(p.nearest(11, 4).s).toBeCloseTo(14) })
  it('wraps angles and measures segments', () => { expect(wrapPi(Math.PI * 3)).toBeCloseTo(-Math.PI); expect(segDist(5, 3, 0, 0, 10, 0).d).toBeCloseTo(3) })
  it('has a repeatable generator', () => { const a = rng(7), b = rng(7); for (let i = 0; i < 20; i++) expect(a()).toBe(b()) })
})
describe('vehicle physics', () => {
  for (const m of ['keitruck', 'hatch', 'ae86', 'crown', 'bus', 'moto']) it(`${m} accelerates, turns left with positive steer, and stops`, () => {
    const b = new Body(m, info, SPECS[m]); b.place(flat, 0, 0, 0); drive(b, 5, 1, 0); expect(b.speed).toBeGreaterThan(5); expect(b.speed).toBeLessThanOrEqual(SPECS[m].vmax + .5); expect(Math.abs(b.x)).toBeLessThan(.05)
    const y = b.yaw; drive(b, 1, .3, 1); expect(b.yaw - y).toBeGreaterThan(.1); expect(Number.isFinite(b.x + b.z)).toBe(true); drive(b, 9, -1, 0); drive(b, 3, 0, 0, true); expect(Math.abs(b.speed)).toBeLessThan(.3) })
  it('does not spin out at full lock without the handbrake', () => { const b = new Body('ae86', info, SPECS.ae86); b.place(flat, 0, 0, 0); drive(b, 4, 1, 0); for (let i = 0; i < 180; i++) { b.step(1 / 60, { throttle: .5, steer: 1, hand: false }, flat); const side = Math.abs(b.vx * Math.cos(b.yaw) - b.vz * Math.sin(b.yaw)); expect(side).toBeLessThan(Math.abs(b.speed) * .6 + .5) } })
  it('takes a street corner at town speed, with the accelerator held down or not, without sliding', () => {
    for (const m of ['keitruck', 'hatch', 'crown', 'ae86']) for (const gas of [0, 1]) { const b = new Body(m, info, SPECS[m]); b.place(flat, 0, 0, 0); b.vz = 45 / 3.6; let t = 0, side = 0; while (b.yaw < Math.PI / 2 && t < 5) { drive(b, .01, gas, 1); t += 1 / 60; side = Math.max(side, Math.abs(Math.atan2(b.vx * Math.cos(b.yaw) - b.vz * Math.sin(b.yaw), b.speed))) }
      expect(t, m).toBeLessThan(2); expect(Math.max(b.x, b.z), m).toBeLessThan(17); expect(side, m).toBeLessThan(.2); drive(b, .6, gas, 0); expect(Math.abs(b.w), m).toBeLessThan(.05) } })
  it('stays calm at speed: a short touch of the key turns it only a little', () => { const b = new Body('hatch', info, SPECS.hatch); b.place(flat, 0, 0, 0); b.vz = 25; drive(b, .14, .4, 1); drive(b, 2, .4, 0); expect(b.yaw).toBeGreaterThan(.03); expect(b.yaw).toBeLessThan(.1) })
  it('swings its tail out with the handbrake and catches itself again', () => { const b = new Body('ae86', info, SPECS.ae86), side = () => Math.abs(Math.atan2(b.vx * Math.cos(b.yaw) - b.vz * Math.sin(b.yaw), b.speed)); b.place(flat, 0, 0, 0); b.vz = 15; drive(b, .9, .5, 1, true); expect(side()).toBeGreaterThan(.4); drive(b, 1.2, .5, 0); expect(side()).toBeLessThan(.05) })
  it('holds a bend instead of counting it twice: the sideways pull is what the path asks for', () => { const b = new Body('hatch', info, SPECS.hatch); b.place(flat, 0, 0, 0); b.vz = 12; drive(b, .8, .5, 1); const vx = b.vx, vz = b.vz, w = b.w; b.step(1 / 60, { throttle: .5, steer: 1, hand: false }, flat); expect(Math.hypot(b.vx - vx, b.vz - vz) * 60 / (w * Math.hypot(vx, vz))).toBeGreaterThan(.85) })
  it('keeps to town speed without the key for going fast, on the level, uphill and down, and eases back to it', () => {
    for (const m of Object.keys(SPECS)) for (const k of m === 'bicycle' ? [0, .03] : [0, .1, -.1]) { const S = SPECS[m], w = { ...flat, groundAt: (_: number, z: number) => z * k } as unknown as World, b = new Body(m, info, S), go = (s: number, easy: boolean) => { for (let t = 0; t < s; t += 1 / 60) b.step(1 / 60, { throttle: 1, steer: 0, hand: false, easy }, w) }; b.place(w, 0, 0, 0); go(16, true); expect(b.speed, m + k).toBeGreaterThan(town(S)[0] * .8); expect(b.speed, m + k).toBeLessThan(town(S)[0] * 1.06); if (k) continue; go(8, false); expect(b.speed, m).toBeGreaterThan(town(S)[0] * 1.5); go(16, true); expect(b.speed, m).toBeLessThan(town(S)[0] * 1.1) } })
  it('separates overlapping cars and conserves momentum', () => { const a = new Body('hatch', info, SPECS.hatch), b = new Body('hatch', info, SPECS.hatch); a.place(flat, 0, 0, 0); b.place(flat, 0, 4, 0); a.vz = 10; const i = carVsCar(a, b)!; expect(i.v).toBeGreaterThan(5); expect(a.vz + b.vz).toBeCloseTo(10, 5); expect(b.vz).toBeGreaterThan(a.vz) })
})
describe('motorcycles', () => {
  const two = { ...info, w: .84, L: 2.1, a: .747, b: .653, wheelBase: 1.4 } as ModelInfo, moto = () => { const b = new Body('moto', two, SPECS.moto); b.place(flat, 0, 0, 0); return b }
  it('take a street corner at town speed and lean into it, to the left and to the right', () => { for (const side of [1, -1]) { const b = moto(); b.vz = 45 / 3.6; let t = 0, lean = 0; while (Math.abs(b.yaw) < Math.PI / 2 && t < 5) { drive(b, .01, .5, side); t += 1 / 60; lean = Math.max(lean, -b.roll * side) } expect(t).toBeLessThan(2); expect(Math.max(Math.abs(b.x), b.z)).toBeLessThan(16); expect(lean).toBeGreaterThan(.4); expect(lean).toBeLessThanOrEqual(.75); drive(b, .8, .5, 0); expect(Math.abs(b.w)).toBeLessThan(.05); expect(Math.abs(b.roll)).toBeLessThan(.08) } })
  it('stand on their stand without a rider, lie on the side after a fall, and come upright again', () => { const b = moto(); b.rest = STAND; drive(b, 1.5, 0, 0, true); expect(b.roll).toBeCloseTo(STAND, 2); b.rest = -FALLEN; drive(b, 1.5, 0, 0, true); expect(b.roll).toBeCloseTo(-FALLEN, 2); b.rest = 0; drive(b, 1.5, 0, 0); expect(b.roll).toBeCloseTo(0, 2) })
  it('stand at the end of some rows of bicycles, always the same ones, with room beside them', () => {
    const row: number[][] = []; for (let i = 0; i < 300; i++) for (let k = 0; k < 4; k++) row.push([i * 7.3, k * .65 + (i % 9) * 11, 0, k & 1]); const a = withMotos(row), m = a.filter(q => q[3] === MOTO); expect(m.length).toBeGreaterThan(30); expect(m.length).toBeLessThan(200); expect(withMotos(row)).toEqual(a)
    for (const q of m) for (const o of a) if (o !== q) expect(Math.hypot(o[0] - q[0], o[1] - q[1])).toBeGreaterThanOrEqual(.8) })
})
describe('suspension', () => {
  it('evens out small bumps, keeps to a steady slope, and never leaves the ground for good', () => {
    const run = (h: (z: number) => number) => { const w = { ...flat, groundAt: (_: number, z: number) => h(z) } as unknown as World, b = new Body('hatch', info, SPECS.hatch); b.place(w, 0, 0, 0); b.vz = 14; let g = 0, c = 0, n = 0, off = 0; const Y: number[] = [], S: number[] = []; for (let i = 0; i < 240; i++) { b.step(1 / 60, { throttle: .5, steer: 0, hand: false }, w); Y.push(b.y); S.push(b.y + b.lift); if (i > 60) { off = Math.max(off, Math.abs(b.lift)); const j = Y.length - 1; g += Math.abs(Y[j] - 2 * Y[j - 1] + Y[j - 2]); c += Math.abs(S[j] - 2 * S[j - 1] + S[j - 2]); n++ } } return { ground: g / n, body: c / n, off } }
    const rough = run(z => Math.round(Math.sin(z * 1.9) * 1.4) / 100); expect(rough.body).toBeLessThan(rough.ground * .4); expect(rough.off).toBeLessThanOrEqual(.09); expect(run(z => z * .06).off).toBeLessThan(.004) })
})
/** A bare player and camera, in the story or strolling. */
const rig = async (stroll: boolean) => {
  vi.stubGlobal('matchMedia', () => ({ matches: false })); const { Cam, Player } = await import('../src/game/player'), clip = (name: string) => ({ name, dur: 1, loop: true, mate: [], speed: 1, air: 0, up: 0 }), clips = new Proxy({}, { get: (_, n) => clip(String(n)) })
  const w = { ...flat, waterAt: () => null, normalAt: (_x: number, _z: number, n: THREE.Vector3) => n.set(0, 1, 0), belts: [], ceilings: [], keepIn: () => {} } as unknown as World, city = { near: () => [], parkNear: () => [] }, col = { resolve: () => {}, ray: () => null }
  const p = new Player(w, col as never, city as never, { list: [] } as never, { names: [], clips, hipHeight: () => 1, hipAt: () => 0 } as never, {} as never, { sfx() {}, shake() {} } as never); p.calm = stroll; const s = complete(null), cam = new Cam(new THREE.PerspectiveCamera(), s, w, col as never); cam.fp = stroll
  const inp = (o: object = {}, ...held: string[]) => ({ enabled: true, mx: 0, my: 0, gas: 0, lx: 0, ly: 0, wheel: 0, is: (a: string) => held.includes(a), pressed: () => false, ...o }) as never; return { p, cam, s, inp } }
describe('moving about', () => {
  it('is as fast while strolling as in the story: walking, running and sprinting', async () => {
    for (const [held, v] of [['walk', 1.4], ['', 3.15], ['sprint', 5.9]] as const) for (const stroll of [false, true]) { const { p, inp } = await rig(stroll); for (let i = 0; i < 120; i++) p.update(1 / 60, inp({ my: 1 }, held), 0); expect(Math.hypot(p.vx, p.vz)).toBeCloseTo(v, 1) } })
  it('goes fast in a car, on a motorcycle and on a bicycle only while Shift is held', async () => { for (const model of ['hatch', 'moto', 'bicycle']) { const { p, inp } = await rig(true), b = new Body(model, info, SPECS[model]), v = { model, kind: 'player', body: b, ctl: {} } as never as NonNullable<typeof p.car>, top = (...held: string[]) => { b.place(flat, 0, 0, 0); for (let i = 0; i < 720; i++) { p.update(1 / 60, inp({ my: 1, gas: 1 }, ...held), 0); b.step(1 / 60, v.ctl, flat) } return b.speed }; p.car = v; p.mode = 'car'; const slow = top(); expect(slow).toBeCloseTo(town(b.spec)[0], 0); expect(top('sprint', 'boost')).toBeGreaterThan(slow * 1.7); b.place(flat, 0, 0, 0); p.update(1 / 60, inp({}, 'boost'), 0); expect(v.ctl.throttle).toBe(0) } })
  it('turns the view with the mouse on foot, and with the vehicle on a bicycle, a motorcycle or in a car', async () => {
    for (const stroll of [false, true]) for (const view of [0, 1]) for (const model of ['', 'bicycle', 'moto', 'hatch'] as const) {
      const { p, cam, s, inp } = await rig(stroll); s.cams.stroll.view = view; if (model) { const b = new Body(model, info, SPECS[model]); b.place(flat, 0, 0, .7); p.car = { model, body: b } as never; p.mode = 'car'; p.follow() } cam.update(1 / 60, inp(), p); const yaw = cam.yaw, pitch = cam.pitch
      for (let i = 0; i < 30; i++) cam.update(1 / 60, inp({ lx: 40, ly: 25 }), p); if (!model) { expect(Math.abs(wrapPi(cam.yaw - yaw))).toBeGreaterThan(.1); continue } expect(cam.yaw).toBeCloseTo(.7); expect(cam.pitch).toBeCloseTo(pitch)
      p.car!.body.yaw = 1.5; p.follow(); for (let i = 0; i < 90; i++) cam.update(1 / 60, inp({ lx: -40 }), p); expect(cam.yaw).toBeCloseTo(1.5, 2) } })
})
describe('getting on', () => {
  it('takes what stands free while strolling, the one in front of him first, and nothing out of the traffic', async () => { const { p } = await rig(true), at = (model: string, x: number, z: number, kind = 'parked') => { const b = new Body(model, info.L ? { ...info, w: .7, L: 2 } as ModelInfo : info, SPECS[model]); b.place(flat, x, z, 0); return { model, kind, body: b, locked: false } }, near = (...l: object[]) => { (p.city as unknown as { vehiclesNear: () => object[] }).vehiclesNear = () => l }
    const m = at('moto', 1.1, 0), c = at('bicycle', -1.1, 0); near(at('hatch', 1, 0, 'ai'), at('moto', 1, 0, 'ai'), at('crown', 1, 0, 'police')); expect(p.nearestCar()).toBeNull(); const car = at('hatch', 1, 0); near(car); expect(p.nearestCar()).toBe(car); near(c, m); p.yaw = Math.PI / 2; expect(p.nearestCar()).toBe(m); p.yaw = -Math.PI / 2; expect(p.nearestCar()).toBe(c); p.calm = false; near(at('moto', 1, 0, 'ai')); expect(p.nearestCar()).not.toBeNull() })
  it('leaves the motorcycle on its stand, or lying where he fell', async () => { for (const fall of [false, true]) { const { p } = await rig(true), b = new Body('moto', info, SPECS.moto); b.place(flat, 0, 0, 0); p.car = { model: 'moto', kind: 'player', body: b, ctl: {} } as never; p.mode = 'car'; if (fall) p.throwOff(3, 0, 2, 40); else p.exit(); expect(Math.abs(b.rest)).toBe(fall ? FALLEN : STAND); expect(p.hp).toBe(100); expect(p.mode).toBe(fall ? 'fly' : 'foot') } })
})
describe('at the wheel, through one\'s own eyes', () => {
  it('gives every vehicle with four wheels a seat on the right, under its roof and behind its windscreen', () => { expect(Object.keys(SEATS).sort()).toEqual(Object.keys(SPECS).filter(m => !SPECS[m].two).sort()); for (const s of Object.values(SEATS)) { expect(s.eye[0]).toBeLessThan(-.3); expect(-s.eye[0]).toBeLessThan(s.w - .3); expect(s.eye[1]).toBeLessThan(s.top[0] - .12); expect(s.eye[1]).toBeGreaterThan(s.base[0] + .15); expect(s.eye[2]).toBeLessThan(s.top[1] - .25) } })
  it('leaves the view of the road free, from 8 degrees up to 7 down', () => { for (const [name, s] of Object.entries(SEATS)) { const m = cockpit(s), v = (i: number) => new THREE.Vector3(m.p[i * 3], m.p[i * 3 + 1], m.p[i * 3 + 2]), eye = new THREE.Vector3(...s.eye), hit = new THREE.Vector3(); expect(m.p.every(Number.isFinite) && m.n.every(Number.isFinite), name).toBe(true); expect(Math.max(...m.i)).toBeLessThan(m.p.length / 3)
    for (const up of [-7, -3, 0, 4, 8]) for (const side of [-12, 0, 12]) { const a = up * Math.PI / 180, b = side * Math.PI / 180, ray = new THREE.Ray(eye, new THREE.Vector3(Math.sin(b) * Math.cos(a), Math.sin(a), Math.cos(b) * Math.cos(a))); let n = 0; for (let i = 0; i < m.i.length; i += 3) { if (m.r[m.i[i] * 2] === ROLE.paint) continue; if (ray.intersectTriangle(v(m.i[i]), v(m.i[i + 1]), v(m.i[i + 2]), true, hit)) n++ } expect(n, `${name} ${up} up ${side} aside`).toBe(0) } } })
  it('looks ahead along the car, and back while V is held', async () => { const { p, cam, inp } = await rig(true), b = new Body('hatch', info, SPECS.hatch), d = new THREE.Vector3(); b.place(flat, 5, 9, .7); p.car = { model: 'hatch', body: b } as never; p.mode = 'car'; p.follow(); expect(cam.first(p)).toBe(true); for (const [held, s] of [['', 1], ['back', -1]] as const) { cam.update(1 / 60, inp({}, held), p); cam.cam.getWorldDirection(d); expect(d.x * s).toBeGreaterThan(.6); expect(d.z * s).toBeGreaterThan(.7) } expect(Math.hypot(cam.cam.position.x - 5, cam.cam.position.z - 9)).toBeLessThan(.6) })
})
describe('playing without a connection', () => {
  const home = 'https://x.io/kumamotion/', wait = (n: number) => new Promise<void>(r => setTimeout(r, n))
  /** The service worker with a store and a network of its own. */
  const worker = (net: (url: string) => Promise<unknown>, store: Record<string, string>) => {
    const on: Record<string, (e: object) => void> = {}, C = { match: async (k: string | { url: string }) => { const u = typeof k === 'string' ? k : k.url; return u in store ? { ok: true, from: store[u] } : undefined }, keys: async () => Object.keys(store).map(url => ({ url })) }
    new Function('addEventListener', 'registration', 'location', 'caches', 'fetch', 'skipWaiting', 'clients', readFileSync('public/sw.js', 'utf8').replace('PATIENCE = 6000', 'PATIENCE = 30'))((n: string, f: (e: object) => void) => { on[n] = f }, { scope: home }, { origin: 'https://x.io' }, { open: async () => C }, (r: string | { url: string }) => net(typeof r === 'string' ? r : r.url), () => {}, {})
    return async (url: string, mode = 'navigate') => { let a: Promise<{ from: string }> | undefined; on.fetch({ request: { url: new URL(url, home).href, method: 'GET', mode }, respondWith: (p: Promise<{ from: string }>) => { a = p } }); return a ? (await a).from : 'untouched' } }
  const kept = { [home + '?go=index-A']: 'copy', [home + 'assets/index-A.js']: 'script' }, up = async () => ({ ok: true, from: 'network' }), down = async () => { throw new Error('offline') }
  it('opens the newest release, and the copy when there is no answer, a bad one or a late one', async () => {
    expect(await worker(up, kept)('')).toBe('network'); expect(await worker(down, kept)('')).toBe('copy'); expect(await worker(down, kept)('?new=5#x')).toBe('copy'); expect(await worker(async () => ({ ok: false, from: 'error' }), kept)('')).toBe('copy'); expect(await worker(async () => { await wait(200); return { ok: true, from: 'network' } }, kept)('')).toBe('copy'); await expect(worker(down, {})('')).rejects.toThrow('offline') })
  it('stays on the release the game was started with, and leaves everything else alone', async () => { const w = worker(up, kept); expect(await w('?go=index-A')).toBe('copy'); expect(await w('assets/index-A.js', 'no-cors')).toBe('script'); expect(await w('assets/index-B.js', 'no-cors')).toBe('network'); expect(await w('version.txt?at=1', 'cors')).toBe('untouched'); expect(await w('data/world.bin', 'cors')).toBe('untouched') })
  it('knows a newer release from no news', () => { expect(other('index-B\n', 'index-A')).toBe(true); expect(other('index-A\n', 'index-A')).toBe(false); for (const s of ['', '<!doctype html>', 'Sign in to the hotel network']) expect(other(s, 'index-A')).toBe(false) })
})
describe('settings', () => {
  it('keeps the camera and the map as they were left, and mends what makes no sense', () => {
    const a = complete({ cams: { stroll: { view: 3, zoom: 1.2 }, story: { view: 1, zoom: .7 }, car: { view: 2, zoom: 1.5 } }, scope: 2, map: { mini: true, zoom: 2.4, bikes: false } }); expect(complete(JSON.parse(JSON.stringify(a)))).toEqual(a); expect(a.cams.car).toEqual({ view: 2, zoom: 1.5 }); expect(a.map).toEqual({ mini: true, zoom: 2.4, bikes: false })
    const b = complete({ sens: 2, cams: { car: { view: 9, zoom: NaN } }, map: null } as never); expect(b.sens).toBe(2); expect(b.cams.car).toEqual({ view: 0, zoom: 1 }); expect(b.cams.stroll.view).toBe(0); expect(b.map).toEqual({ mini: false, zoom: 1.1, bikes: true }); expect(complete(null).cams).not.toBe(complete(null).cams) })
})
describe('seasons', () => {
  it('gives long summer days and short winter ones', () => {
    const len = (k: keyof typeof SEASONS) => { season.now = k; const [up, down] = daylight(); return down - up }
    const [a, b, c, d] = [len('spring'), len('summer'), len('autumn'), len('winter')]; season.now = 'autumn'
    expect(b).toBeGreaterThan(a); expect(a).toBeGreaterThan(c); expect(c).toBeGreaterThan(d); expect(b).toBeLessThan(14.5); expect(d).toBeGreaterThan(9.8)
  })
})
describe('first graphics setting', () => {
  it('starts modest graphics processors on a light setting and leaves strong ones alone', () => {
    const A = (n: string) => `ANGLE (Vendor, ${n} (0x00003EA0) Direct3D11 vs_5_0 ps_5_0, D3D11)`
    for (const n of ['Intel(R) UHD Graphics 620', 'Intel(R) HD Graphics 4000', 'NVIDIA GeForce GT 710', 'NVIDIA GeForce 940MX', 'AMD Radeon(TM) R5 Graphics', 'Microsoft Basic Render Driver']) expect(suggest(A(n)), n).toBe('lite')
    for (const n of ['Intel(R) Iris(R) Xe Graphics', 'NVIDIA GeForce MX350', 'AMD Radeon(TM) Graphics', 'AMD Radeon(TM) Vega 8 Graphics']) expect(suggest(A(n)), n).toBe('low')
    for (const n of ['NVIDIA GeForce RTX 3060', 'NVIDIA GeForce GTX 1060', 'NVIDIA GeForce GTX 980', 'AMD Radeon RX 580', 'Apple M2']) expect(suggest(A(n)), n).toBe('high')
    expect(suggest('', 2)).toBe('lite'); expect(suggest('', 4)).toBe('low'); expect(suggest('')).toBe('high')
  })
})

describe('weather', () => {
  const run = (w: Weather, s: number, cold = false) => { for (let t = 0; t < s; t += .1) w.step(.1, cold) }
  it('lets snow settle while it falls and melt afterwards', () => { const w = new Weather(() => .3); w.turn('snow', 400); run(w, 300); expect(w.snow).toBeGreaterThan(.9); expect(w.cover).toBeGreaterThan(.9); expect(w.rain).toBeLessThan(.01); w.turn('clear', 1e9); run(w, 330); expect(w.cover).toBe(0) })
  it('keeps the snow for a while under a clear sky, but not under rain', () => { const w = new Weather(); w.pick('white'); run(w, 200); expect(w.cover).toBeGreaterThan(.8); w.turn('rain', 1e9); run(w, 120); expect(w.cover).toBe(0) })
  it('snows by itself only in the cold', () => { for (const cold of [false, true]) { const seen = new Set<string>(), w = new Weather(rng(3)); for (let i = 0; i < 400; i++) { w.t = 0; w.step(.01, cold); seen.add(w.kind) } expect(seen.has('snow')).toBe(cold); expect(seen.has('rain')).toBe(true) } })
})

describe('mouse over a remote desktop', () => {
  it('ignores leaps and notices when they keep coming', () => { const l = new Leaps(); expect(l.test(90, -40, 1600, 900, 0)).toBe(false); expect(l.test(700, 0, 1600, 900, 10)).toBe(true); expect(l.often).toBe(false); l.test(-690, 5, 1600, 900, 30); l.test(702, 0, 1600, 900, 60); expect(l.often).toBe(true) })
  it('does not add up single hiccups', () => { const l = new Leaps(); for (const t of [0, 4000, 8000, 12000]) l.test(700, 0, 1600, 900, t); expect(l.often).toBe(false) })
  it('keeps turning only at the border', () => { expect(border(800, 1600)).toBe(0); expect(border(0, 1600)).toBe(-1); expect(border(1600, 1600)).toBe(1); expect(border(1552, 1600)).toBeCloseTo(.5) })
})
describe('tiles', () => {
  const wide = () => { const g = new THREE.PlaneGeometry(1000, 1000, 40, 40); g.rotateX(-Math.PI / 2); return g }
  it('keeps every triangle and gives each tile bounds of its own', () => { const g = wide(), l = tiles(g, 200); expect(l.length).toBeGreaterThan(20); expect(l.reduce((s, o) => s + o.index!.count, 0)).toBe(g.index!.count); for (const o of l) expect(o.boundingSphere!.radius).toBeLessThan(200) })
  it('replaces wide meshes only, not those that are shown and hidden by distance', () => { const G = new THREE.Group(), a = new THREE.Mesh(wide()), b = new THREE.Mesh(wide()); b.userData.ranged = true; a.receiveShadow = true; G.add(a, b); splitWide(G, 100); expect(G.children).toContain(b); expect(G.children).not.toContain(a); expect(G.children.length).toBeGreaterThan(20); expect(G.children.filter(o => o !== b).every(o => o.receiveShadow)).toBe(true) })
})
describe('vending machines', () => {
  const pair = [[0, 0, 0, 0], [1.15, 0, 0, 1], [0, 9, Math.PI / 2, 2]]
  it('serve whoever stands before them, the nearer one first', () => { expect(machineAt(pair, .1, .9)).toBe(pair[0]); expect(machineAt(pair, 1, .9)).toBe(pair[1]); expect(machineAt(pair, .9, 9)).toBe(pair[2]) })
  it('cannot be used from behind or from afar', () => { expect(machineAt(pair, 0, -.9)).toBeNull(); expect(machineAt(pair, -.9, 9)).toBeNull(); expect(machineAt(pair, 0, 3)).toBeNull() })
  it('sell warm cans only in the cold months', () => { expect(onSale(false).some(d => d.hot)).toBe(false); expect(onSale(true)).toHaveLength(DRINKS.length) })
  it('let the can fall, be taken, raised and lowered again', () => { expect(DROP).toBeLessThan(TAKE); expect(sipAt(0)).toBe(0); expect(sipAt(SIP)).toBe(0); expect(sipAt(1.4)).toBe(1); expect(sipAt(2.2)).toBe(0); expect(sipAt(3)).toBe(1) })
})
