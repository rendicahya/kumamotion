/// <reference types="node" />
// Runs against the shipped city data, so a bad rebuild of the pipeline fails here before it is deployed.
import { readFileSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'
import { beforeAll, describe, expect, it } from 'vitest'
import { STAMPS, STORIES } from '../src/game/missions'
import { RoadNet } from '../src/sim/net'
import { Signals } from '../src/sim/signals'
import { World, type WorldJson } from '../src/world/data'
const bin = (f: string) => { const b = gunzipSync(readFileSync(`public/data/${f}`)); return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer }
let w: World, net: RoadNet, sig: Signals
beforeAll(() => { w = new World(JSON.parse(new TextDecoder().decode(bin('world.bin'))) as WorldJson, bin('height.bin'), bin('water.bin')); sig = new Signals(w); net = new RoadNet(w, sig.phaseOf) })
describe('city data', () => {
  it('has the expected scale', () => { expect(w.j.buildings.length).toBeGreaterThan(3000); expect(w.half).toBeGreaterThan(700); expect(w.j.tram.stops.length).toBeGreaterThanOrEqual(5) })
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
describe('signals', () => { it('never gives crossing phases green together', () => { for (let t = 0; t < 400; t++) { sig.update(.5); w.j.inter.forEach((_, i) => { expect(sig.walk(i, 0) && sig.walk(i, 1)).toBe(false) }) } }) })
describe('stamp rally', () => { it('keeps every landmark on the map with a unique id', () => { expect(new Set(STAMPS.map(s => s.id)).size).toBe(STAMPS.length); for (const s of STAMPS) expect(Math.max(...s.at.map(Math.abs))).toBeLessThan(w.half - 20) }) })
