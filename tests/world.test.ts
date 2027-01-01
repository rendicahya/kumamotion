/// <reference types="node" />
// Runs against the shipped city data, so a bad rebuild of the pipeline fails here before it is deployed.
import { readFileSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'
import { beforeAll, describe, expect, it, vi } from 'vitest'
import { STAMPS, STORIES } from '../src/game/missions'
import { chirp, synthBell } from '../src/core/bellsynth'
import { BEAT, CrossBells, SITES, type Speaker } from '../src/sim/crossbell'
import { packWorld, readGrid, readGround, readPatch, unpackWorld, writeGround } from '../src/core/pack'
import { FINE, GRID, TILE, crop, tileName, tilesBeyond, tilesOf, unbundle } from '../src/core/tiles'
import { RoadNet } from '../src/sim/net'
import { Signals } from '../src/sim/signals'
import { World, type WorldJson } from '../src/world/data'
const bin = (f: string) => { const b = gunzipSync(readFileSync(`public/data/${f}`)); return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer }
let w: World, net: RoadNet, sig: Signals
beforeAll(() => { w = new World(unpackWorld<WorldJson>(bin('world.bin')), bin('height.bin'), bin('water.bin')); sig = new Signals(w); net = new RoadNet(w, sig.phaseOf) })
describe('city data', () => {
  it('has the expected scale', () => { expect(w.j.buildings.length).toBeGreaterThan(3000); expect(w.j.x1 - w.j.x0).toBeGreaterThan(3000); expect(w.j.tram.stops.length).toBeGreaterThanOrEqual(5) })
  it('puts the castle hill above downtown', () => { expect(w.heightAt(-117, -35) - w.heightAt(251, 268)).toBeGreaterThan(20) })
  it('names the real streets', () => { const n = new Set(w.j.edges.map(e => w.str(e.n))); for (const s of ['下通', '上通', '銀座通り', '国道3号']) expect([...n].some(q => q.includes(s)), s).toBe(true) })
  it('leaves no footbridge deck walling off a street', () => { for (const b of w.j.bridges as unknown as { foot: number; l: number; r: number }[]) if (b.foot) expect(b.l + b.r).toBeLessThan(5) })
})
describe('road network', () => {
  it('is mostly one connected system', () => { const d = net.dirs.filter(q => q); expect(d.filter(q => q!.main).length / d.length).toBeGreaterThan(.8) })
  it('can route between every pair of story and mission places', () => {
    const P: [number, number][] = [[200, 246], [70, 262], [486, 356], [522, 250], [195, -62], [-150, 500], [372, 336], [438, 661], [262, 118], [612, 306], [205, 250], [-258, -117], ...STORIES.map(s => s.at)]
    for (const a of P) for (const b of P) { if (a === b) continue; const r = net.route(...a, ...b, 0, 0, true); expect(r, `${a} → ${b}`).not.toBeNull(); expect(r!.pts.every(Number.isFinite)).toBe(true) }
  })
  it('continues from every connected lane', () => { for (const d of net.dirs) if (d?.main) expect(net.out[d.to].length).toBeGreaterThan(0) })
})
describe('the shape of the streets', () => {
  it('lays asphalt under every street, without gaps, and keeps the paint on it', async () => {
    const { data, info } = await (await import('sharp')).default('public/data/splatA.webp', { limitInputPixels: false }).raw().toBuffer({ resolveWithObject: true }), P = w.j.s / 2, car = (x: number, z: number) => (data[(Math.floor((z - w.j.z0) / P) * info.width + Math.floor((x - w.j.x0) / P)) * 3] - 127.5) / 127.5 * 6
    let all = 0, off = 0; w.j.edges.forEach((e, i) => { if (/foot|ped|service/.test(e.h) || e.cv) return; const p = w.paths[i]; for (let s = 1; s < p.length; s += 2) { const o = p.at(s); all++; if (car(o[0], o[1]) < .7) off++ } }); expect(off / all).toBeLessThan(.004)
    for (const l of [...w.j.marks.dash, ...w.j.marks.center]) for (let i = 0; i < l.length; i += 2) expect(car(l[i], l[i + 1])).toBeGreaterThan(.6)
  }, 30000)
  it('leaves no water above a road bridge', () => { for (const b of w.bridges) if (!b.foot) b.pts.forEach(p => { const y = w.waterAt(p[0], p[1]); if (y !== null) expect(p[2] - y, b.name + p).toBeGreaterThan(.1) }) })
})
describe('signals', () => { it('never gives crossing phases green together', () => { for (let t = 0; t < 400; t++) { sig.update(.5); w.j.inter.forEach((q, i) => { if (!q.s) expect(sig.walk(i, 0) && sig.walk(i, 1)).toBe(false) }) } })
  it('stops every car while people cross the Kokai scramble in all directions', () => { const it = w.j.inter.findIndex(q => q.s), g = new Signals(w), seen = new Set<string>(); expect(it).toBeGreaterThanOrEqual(0); expect(new Set(w.j.signals.flatMap((s, i) => s.it === it ? [g.phaseOf[i]] : [])).size).toBe(2); for (let t = 0; t < 1000; t++) { g.update(.25); const m = g.man(it, 0), c = [g.state(it, 0), g.state(it, 1)]; seen.add(m + c.join('')); if (m !== 'r') expect(c).toEqual(['r', 'r']); expect(c.filter(q => q !== 'r').length).toBeLessThan(2) } for (const k of ['grr', 'frr', 'rgr', 'rrg']) expect(seen.has(k), k).toBe(true) }) })
describe('getting across a junction', () => {
  it('puts no stop sign in the middle of a junction with lights', () => { const l = net.dirs.filter(d => d?.stub); expect(l.length).toBeGreaterThan(5); for (const d of l) { expect(d!.stop).toBe(false); expect(d!.sig).toBeNull() } })
  it('tells walkers how long the cars will still be held', () => { const g = new Signals(w); w.j.signals.slice(0, 40).forEach((s, i) => { const ph = w.j.inter[s.it].s ? 0 : g.phaseOf[i]; for (let k = 0; k < 40; k++) { g.update(1.7); if (!g.walk(s.it, ph)) continue; const left = g.openIn(s.it, ph), h = new Signals(w); h.update(g.t + left - .1); expect(h.state(s.it, ph)).toBe('r'); h.update(.2); expect(h.state(s.it, ph)).toBe('g'); expect(left).toBeGreaterThan(g.walkLeft(s.it, ph)) } }) })
})
describe('audible pedestrian signals', () => {
  beforeAll(() => { vi.spyOn(w, 'carriage').mockReturnValue(-2) }) // the road surface map is an image, which only the browser decodes
  it('finds every listed junction, with a speaker at both ends of each crossing', () => { const b = new CrossBells(w, new Signals(w)); expect(new Set(b.list.map(c => c.it)).size).toBe(SITES.length); for (const c of b.list) { expect(c.speakers.length % 2).toBe(0); } })
  it('calls only on a green man, inside its hours, with the kerbs taking turns', () => {
    const g = new Signals(w), b = new CrossBells(w, g), c = b.list.find(q => q.name === '通町筋' && q.speakers.some(s => s.bell === 'piyo'))!, P = c.speakers[0], own = new Set(c.speakers), log: [number, Speaker][] = []
    for (let i = 0; i < 4000; i++) { g.update(.02); b.update(12, P.x, P.z, s => { if (own.has(s)) { expect(g.walk(c.it, c.ph)).toBe(true); log.push([i * .02, s]) } }) }
    const beats = [...new Set(log.map(q => q[0]))]; expect(beats.length).toBeGreaterThan(8); beats.forEach((t, i) => { const now = new Set(log.filter(q => q[0] === t).map(q => q[1].bell)); expect(now.size).toBe(1); if (i && t - beats[i - 1] < 3) { expect(t - beats[i - 1]).toBeCloseTo(BEAT, 1); expect(now.has(log.find(q => q[0] === beats[i - 1])![1].bell)).toBe(false) } })
    let n = 0; for (let i = 0; i < 4000; i++) { g.update(.02); b.update(23, P.x, P.z, () => { n++ }) } expect(n).toBe(0)
  })
  it('sings at the measured pitches', () => {
    const sr = 48000, hz = (a: Float32Array, t0: number, t1: number) => { let n = 0; for (let i = t0 * sr | 0; i < (t1 * sr | 0); i++) if (a[i] <= 0 && a[i + 1] > 0) n++; return n / (t1 - t0) }, k = synthBell('kakko', sr)
    expect(Math.abs(hz(k, .005, .1) - 1109)).toBeLessThan(15); expect(Math.abs(hz(k, .4, .58) - 889)).toBeLessThan(10); expect(chirp(0)).toBe(2350); expect(chirp(.165)).toBeLessThan(1520); for (const b of ['piyo', 'piyopiyo', 'kakko', 'kakakko'] as const) expect(Math.max(...synthBell(b, sr))).toBeLessThanOrEqual(1.05)
  })
})
describe('the lantern nights', () => {
  it('burn from six to ten in the evening, in autumn', async () => { const { CLOSE, OPEN, STAND } = await import('../src/world/mizuakari'), { PLACES, TOURS } = await import('../src/game/places'); const p = PLACES.find(q => q.id === 'mizuakari')!, T = TOURS.find(q => q.id === 'mizuakari')!; expect([OPEN, CLOSE]).toEqual([18, 22]); for (const o of [p, T]) { expect(o.season).toBe('autumn'); expect(o.hour!).toBeLessThan(OPEN); expect(o.hour!).toBeGreaterThan(OPEN - .3) } expect(Math.hypot(p.at[0] - STAND[0], p.at[1] - STAND[1])).toBeLessThan(5); for (const s of T.stops) { const [x, z] = typeof s === 'string' ? PLACES.find(q => q.id === s)!.at : s; expect(w.live(x, z, 20)).toBe(true); expect(w.waterAt(x, z)).toBeNull() } })
})
describe('stamp rally', () => { it('keeps every landmark on the map with a unique id', () => { expect(new Set(STAMPS.map(s => s.id)).size).toBe(STAMPS.length); for (const s of STAMPS) expect(w.live(s.at[0], s.at[1], 20)).toBe(true) }) })
describe('tight storage', () => {
  it('gives the ground back within the slack it was given, and the city exactly', () => {
    const n = 64, m = 48, h = Int16Array.from({ length: n * m }, (_, i) => Math.round(900 + 400 * Math.sin(i % n / 9) + 250 * Math.cos(Math.floor(i / n) / 5) + (i * 7919 % 13) + (i % 501 ? 0 : 9000))), fine = new Uint8Array(12).fill(1), slack = Uint8Array.from(h, (_, i) => i % n < 20 ? 0 : 2); fine[5] = 0
    const back = (b: Uint8Array) => { const o = new Int16Array(n * m); readGround(new Uint8Array(b).buffer, (y, r) => o.set(r, y * n)); return o }, o = back(writeGround(h, n, m, fine, slack)); o.forEach((v, i) => { if (fine[(Math.floor(i / n) >> 4) * 4 + (i % n >> 4)]) expect(Math.abs(v - h[i])).toBeLessThanOrEqual(slack[i]) }); expect(Math.max(...o)).toBeGreaterThan(9000)
    expect(unpackWorld(new Uint8Array(packWorld(w.j)).buffer)).toEqual(w.j); expect(() => packWorld({ ...w.j, curbs: [[1.234, 5]] })).toThrow()
  })
})
describe('the city in squares', () => {
  const open = async (f: string) => unbundle(new Blob([readFileSync('public/' + f)])), raw = async (b: Blob) => { const u = gunzipSync(new Uint8Array(await b.arrayBuffer())); return u.buffer.slice(u.byteOffset, u.byteOffset + u.byteLength) as ArrayBuffer }
  it('covers the same grid as the whole files, each part of it once', () => {
    expect(GRID).toEqual({ x0: w.j.x0, z0: w.j.z0, nx: w.j.nx, nz: w.j.nz, s: w.j.s })
    for (const size of [1536, 1152, 960]) for (const [x, z] of [[-117, -35], [3900, -1400], [1300, -3100], [-5000, 9000]]) { const c = crop({ x, z, size }), own = tilesOf(c), all = [...own.map(t => tileName(...t)), ...tilesBeyond(c)]; expect(new Set(all).size).toBe(all.length); expect(all.length).toBe(Math.ceil(c.N / TILE) * Math.ceil(c.NZ / TILE)); for (const i of [c.i0, c.i0 + c.M - 1]) for (const j of [c.j0, c.j0 + c.M - 1]) expect(own.some(t => t[0] === Math.floor(i / TILE) && t[1] === Math.floor(j / TILE))).toBe(true) }
  })
  it('holds the same ground, water and roads', async () => {
    const r = readGrid(await raw((await open('tile/rough.bin'))[0])), sharp = (await import('sharp')).default, road = await sharp('public/lite/splatA.webp', { limitInputPixels: false }).raw().toBuffer(), N = w.j.nx
    for (const [ti, tj] of [[2, 6], [4, 5], [3, 1], [9, 8], [0, 0]]) { const b = await open(tileName(ti, tj)), X = ti * TILE, Y = tj * TILE, W = Math.min(TILE, N - X), T = Math.min(TILE, w.j.nz - Y); let worst = 0
      readPatch(await raw(b[0]), { c: r.h, n: r.n, m: r.m, x: X, y: Y }, (y, l) => { for (let x = 0; x < W; x++) worst = Math.max(worst, Math.abs(l[x] - w.h[(Y + y) * N + X + x])) }); expect(worst).toBeLessThanOrEqual(5)
      const s = new Int16Array(await raw(b[1])); expect(s.length).toBe(W * T); let bad = 0; for (let y = 0; y < T; y++) for (let x = 0, v = 0; x < W; x++) if ((v += s[y * W + x]) !== w.wy[(Y + y) * N + X + x]) bad++; expect(bad).toBe(0)
      const { data, info } = await sharp(new Uint8Array(await b[2].arrayBuffer())).raw().toBuffer({ resolveWithObject: true }); expect([info.width, info.height]).toEqual([W, T]); let off = 0; for (let y = 0; y < T; y++) for (let x = 0; x < W * 3; x++) off = Math.max(off, Math.abs(data[y * W * 3 + x] - road[((Y + y) * N + X) * 3 + x])); expect(off).toBeLessThanOrEqual(3)
      for (const [i, k] of [[3, FINE.land], [4, FINE.photo]] as const) { const m = await sharp(new Uint8Array(await b[i].arrayBuffer())).metadata(); expect([m.width, m.height]).toEqual([W * k, T * k]) } }
  }, 30000)
})
describe('files for the light settings', () => {
  it('has a half-size copy of every image they replace', async () => {
    const sharp = (await import('sharp')).default, size = async (f: string) => { const m = await sharp(`public/${f}`, { limitInputPixels: false }).metadata(); return [m.width, m.height] }
    for (const f of ['data/splatA', 'data/splatB', 'tex/mat_a', 'tex/shop_a', 'tex/avatars', 'tex/signs', 'tex/veh']) { const [a, b] = [await size(f + '.webp'), await size(f.replace(/^\w+/, 'lite') + '.webp')]; expect(b, f).toEqual(a.map(v => v / 2)) }
    expect((await size('lite/splatA.webp'))[0]).toBe(w.j.nx)
  })
})
describe('going anywhere on the map', () => {
  it('always lands outdoors, on dry ground, inside the city', async () => {
    const { landing } = await import('../src/game/landing'), { Collider } = await import('../src/world/collide'), col = new Collider(), J = w.j
    for (let i = 0; i < 200; i++) { const x = J.x0 + (J.x1 - J.x0) * ((i * .618) % 1), z = J.z0 + (J.z1 - J.z0) * ((i * .377) % 1), [X, Z] = landing(w, col, x, z); expect(w.live(X, Z, 8), `${x},${z}`).toBe(true); expect(w.waterAt(X, Z)).toBeNull() }
  })
})
describe('the Kumamoto Electric Railway', () => {
  it('shuttles between its halts and shuts every crossing in time', async () => {
    const { Rail } = await import('../src/world/rail'), { Train, Crossings } = await import('../src/sim/trains'), r = new Rail(w, w.j.rail.fuji); r.stops = [[20, 1], [1100, -1], [2290, -1]].map(([s, u]) => ({ n: '', en: '', s, u, W: 3, len: 36, roof: 0 }))
    const city = { near: () => [], hooks: { sfx() { /* silent */ } } } as never, train = new Train(r, 8, 0, [1, 1, 1]), at = [300, 1300, 2000].map(s => ({ s, p: r.path.at(s) })), out = { gates: at.map(({ s, p }) => ({ x: p[0], z: p[1], t: [p[3], -p[2]], hw: 3, rails: [{ r, s }], ends: [], arms: [], lamps: [], name: '' })), pose(g: { arm?: number }, a: number) { g.arm = a }, flush() { /* nothing drawn */ } }, X = new Crossings(out as never, [train]); const halts = new Set<number>(); let shut = 0
    for (let i = 0; i < 20 * 900; i++) { train.step(.05, city); X.update(.05, 0, 0, () => { /* silent */ }); if (train.dwell > 0) halts.add(Math.round(train.d)); at.forEach(({ s }, k) => { if (Math.abs(s - train.d) < 17) { shut++; expect((out.gates[k] as { arm?: number }).arm).toBeLessThan(.01) } }) }
    expect([...halts].sort((a, b) => a - b)).toEqual([20, 1100, 2290]); expect(shut).toBeGreaterThan(300); expect(out.gates.every(g => (g as { arm?: number }).arm !== undefined)).toBe(true)
  })
})
