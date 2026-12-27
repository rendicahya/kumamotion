// Road graph with lanes (left-hand traffic), turn curves, A* routing, and the pavement graph for pedestrians.
import { Path, clamp, rng } from '../core/mathx'
import type { Collider } from '../world/collide'
import type { World } from '../world/data'
const CLASS: Record<string, number> = { trunk: 6, primary: 5, secondary: 4, tertiary: 3, trunk_link: 4, tertiary_link: 3, unclassified: 2, residential: 1, service: 0 }
/** Directed road edge. id = edge*2 + (reverse?1:0). */
export interface Dir { id: number; e: number; rev: boolean; from: number; to: number; lanes: Path[]; len: number; cls: number; name: string; sig: { it: number; ph: number; back: number } | null; stop: boolean; vmax: number; tin: number[]; tout: number[]; major: boolean; w: number; main: boolean; tight: boolean }
export interface Leg { path: Path; dir: Dir | null; lane: number; turn: number; stopAt: number }
export class RoadNet {
  readonly dirs: (Dir | null)[] = []; readonly out: number[][]; readonly clr: number[]; private turns = new Map<string, Leg>()
  private mid: Float64Array | null = null // centre and half length of every edge, to pass over the far ones quickly
  private mids() { if (this.mid) return this.mid; const m = this.mid = new Float64Array(this.dirs.length * 3); this.dirs.forEach((d, i) => { if (!d) { m[i * 3] = 1e9; return } const o = d.lanes[0].at(d.len / 2); m[i * 3] = o[0]; m[i * 3 + 1] = o[1]; m[i * 3 + 2] = d.len / 2 }); return m }
  private bad = new Set<number>(); // turns (from * 65536 + to) no car fits through
  constructor(readonly w: World, phaseOf: number[], private col: Collider | null = null) {
    const J = w.j, E = J.edges, ok = (i: number) => E[i].h in CLASS && !E[i].cv && w.str(E[i].n) !== '子飼商店街' /* the market lane belongs to shoppers */; this.out = J.nodes.map(() => []); this.clr = J.nodes.map(() => 2.2)
    const inc: number[][] = J.nodes.map(() => []); E.forEach((e, i) => { if (ok(i)) { inc[e.a].push(i); inc[e.b].push(i) } }); inc.forEach((l, n) => { if (l.length < 3) { this.clr[n] = l.length === 2 ? 1.2 : .1; return } for (const i of l) this.clr[n] = Math.max(this.clr[n], Math.min(11, Math.max(E[i].cl, E[i].cr) + 1.2)) })
    E.forEach((e, i) => { for (const rev of [false, true]) { if (!ok(i) || (rev && e.o === 1)) { this.dirs.push(null); continue }
      const P = w.paths[i], from = rev ? e.b : e.a, to = rev ? e.a : e.b, tw = e.cl + e.cr, n = e.o ? Math.max(1, e.nl) : Math.max(1, Math.round(e.nl / 2)), half = e.o ? tw : tw / 2, left = rev ? e.cr : e.cl, t0 = Math.min(P.length * .42, this.clr[from]), t1 = Math.min(P.length * .42, this.clr[to]), lanes: Path[] = []; let tight = false
      for (let k = 0; k < n; k++) { let off = left - (k + .5) * half / n; if (!e.o && tw < 5.6) off = Math.max(.15, left - half + half * .42); const pts: number[] = [], m = Math.max(1, Math.round((P.length - t0 - t1) / 3)); for (let j = 0; j <= m; j++) { const s = t0 + (P.length - t0 - t1) * j / m, o = P.smoothAt(rev ? P.length - s : s, 1.5), tx = rev ? -o[2] : o[2], tz = rev ? -o[3] : o[3]; pts.push(o[0] + tz * off, o[1] - tx * off) } const f = this.fit(new Path(pts), false, !!e.br); if (!f.ok) tight = true; lanes.push(f.path) }
      const si = J.signals.findIndex(s => s.e === i && s.end === (rev ? 0 : 1)), S = si >= 0 ? J.signals[si] : null, a = lanes[0].at(0), b = lanes[0].at(1e9), cls = CLASS[e.h], d: Dir = { id: this.dirs.length, e: i, rev, from, to, lanes, len: lanes[0].length, cls, name: w.str(e.n), sig: S ? { it: S.it, ph: phaseOf[si], back: Math.max(.5, S.d - t1) } : null, stop: false, vmax: e.d ? 13.9 : cls >= 3 ? 11.5 : tw > 7 ? 9.5 : 6.2, tin: [a[2], a[3]], tout: [b[2], b[3]], major: !!e.d, w: tw, main: false, tight }
      if (d.len < 1) { this.dirs.push(null); continue } this.dirs.push(d); this.out[from].push(d.id) } })
    if (this.col) for (const d of this.dirs) if (d) for (const o of this.out[d.to]) { const q = this.dirs[o]!; if (q.e !== d.e && !this.turnOk(d, q)) this.bad.add(d.id * 65536 + o) }
    this.connect()
    for (const d of this.dirs) if (d && !d.sig) d.stop = this.out[d.to].some(o => { const q = this.dirs[o]!; return q.e !== d.e && (q.cls > d.cls + 1 || (q.major && !d.major)) && Math.abs(q.tin[0] * d.tout[1] - q.tin[1] * d.tout[0]) > .4 })
  }
  /** Flag the largest strongly connected set: every goal and mission spot lives on it, so a route always exists. */
  private connect() { const seen = new Uint8Array(this.dirs.length), rin: number[][] = this.w.j.nodes.map(() => []); for (const d of this.dirs) if (d) rin[d.to].push(d.id); let best: number[] = []; for (const d of this.dirs) { if (!d || d.tight || seen[d.id]) continue; const flood = (f: (q: Dir) => number[]) => { const s = new Set([d.id]), st = [d.id]; while (st.length) for (const o of f(this.dirs[st.pop()!]!)) if (!s.has(o)) { s.add(o); st.push(o) } return s }, turn = (p: Dir, q: Dir) => !q.tight && !this.bad.has(p.id * 65536 + q.id) && (p.e !== q.e || this.out[p.to].length === 1), F = flood(q => this.out[q.to].filter(o => turn(q, this.dirs[o]!))), B = flood(q => rin[q.from].filter(o => turn(this.dirs[o]!, q))), c = [...F].filter(i => B.has(i)); for (const i of c) seen[i] = 1; seen[d.id] = 1; if (c.length > best.length) best = c } for (const i of best) this.dirs[i]!.main = true }
  private turnOk(a: Dir, b: Dir) { const p = this.turn(a, 0, b, 0).path; return this.fit(p, true, this.deck(a, b)).ok }
  private deck(a: Dir, b: Dir) { return !!(this.w.j.edges[a.e].br || this.w.j.edges[b.e].br) }
  /** Nudge a lane sideways past poles, platforms and house corners that intrude on it. ok = a car fits all the way. */
  private fit(path: Path, pin: boolean, deck: boolean): { path: Path; ok: boolean } {
    const col = this.col, w = this.w; if (!col) return { path, ok: true }; const n = Math.max(2, Math.ceil(path.length / 1.2)), P: number[][] = [], K = 9, Q = .2, M = K * 2 + 1; let hit = false; const Y: number[] = []
    const free = (o: number[], k: number, y: number) => { const x = o[0] + o[3] * k * Q, z = o[1] - o[2] * k * Q; return col.free(x, z, 1, w.groundAt(x, z, y + .6), 1.4) }
    for (let i = 0; i <= n; i++) { const o = [...path.at(path.length * i / n)]; P.push(o); Y.push(i ? w.groundAt(o[0], o[1], Y[i - 1] + .6) : deck ? w.groundAt(o[0], o[1]) : w.heightAt(o[0], o[1])); if (!hit && !free(o, 0, Y[i])) hit = true } if (!hit) return { path, ok: true }
    let c = new Float64Array(M); const back: Int8Array[] = []; for (let k = 0; k < M; k++) c[k] = pin && k !== K ? 1e6 : Math.abs(k - K) * .1
    for (let i = 1; i <= n; i++) { const m = new Float64Array(M), b = new Int8Array(M); for (let k = 0; k < M; k++) { let v = 1e9; for (let d = -2; d <= 2; d++) { const j = k + d; if (j < 0 || j >= M) continue; const q = c[j] + d * d * .5; if (q < v) { v = q; b[k] = j } } m[k] = v + Math.abs(k - K) * .1 + (free(P[i], k - K, Y[i]) ? 0 : 1000) + (pin && i === n && k !== K ? 1e6 : 0) } c = m; back.push(b) }
    let k = 0; for (let j = 1; j < M; j++) if (c[j] < c[k]) k = j; const ok = c[k] % 1e6 < 1000, ks = [k]; for (let i = n; i > 0; i--) { k = back[i - 1][k]; ks.unshift(k) } const pts: number[] = []; P.forEach((o, i) => { const a = ks[Math.max(0, i - 1)], e = ks[Math.min(n, i + 1)], f = ((i === 0 || i === n ? ks[i] : (a + ks[i] * 2 + e) / 4) - K) * Q; pts.push(o[0] + o[3] * f, o[1] - o[2] * f) }); return { path: new Path(pts), ok }
  }
  next(d: Dir): number[] { const all = this.exits(d), fit = all.filter(o => !this.dirs[o]!.tight && !this.bad.has(d.id * 65536 + o)); return fit.length ? fit : all }
  private exits(d: Dir): number[] { return this.out[d.to].filter(o => { const q = this.dirs[o]!; return !(q.e === d.e && this.out[d.to].length > 1) && !(q.tin[0] * d.tout[0] + q.tin[1] * d.tout[1] < -.8) }) }
  lane(d: Dir, k: number): Leg { return { path: d.lanes[clamp(k, 0, d.lanes.length - 1)], dir: d, lane: clamp(k, 0, d.lanes.length - 1), turn: 0, stopAt: d.sig ? Math.max(1, d.len - d.sig.back) : d.stop ? d.len - .6 : -1 } }
  /** Smooth connector between two lanes. */
  turn(a: Dir, la: number, b: Dir, lb: number): Leg {
    const k = `${a.id}:${la}:${b.id}:${lb}`; let t = this.turns.get(k); if (t) return t
    const p = a.lanes[la].at(1e9), q = b.lanes[lb].at(0), D = Math.hypot(q[0] - p[0], q[1] - p[1]), c = D * .42, n = Math.max(2, Math.ceil(D / 1.1)), pts: number[] = [], x = [p[0], p[0] + p[2] * c, q[0] - q[2] * c, q[0]], z = [p[1], p[1] + p[3] * c, q[1] - q[3] * c, q[1]]
    for (let i = 0; i <= n; i++) { const u = i / n, v = 1 - u, f = (g: number[]) => v * v * v * g[0] + 3 * v * v * u * g[1] + 3 * v * u * u * g[2] + u * u * u * g[3]; pts.push(f(x), f(z)) }
    const cr = p[3] * q[2] - p[2] * q[3], dt = p[2] * q[2] + p[3] * q[3]; t = { path: this.fit(new Path(pts), true, this.deck(a, b)).path, dir: null, lane: lb, turn: dt > .8 ? 0 : cr > 0 ? 1 : -1, stopAt: -1 }; this.turns.set(k, t); return t // +1 left, −1 right
  }
  /** Distance from a parked box (half length hl, half width hw) to the closest drivable lane line. */
  laneGap(x: number, z: number, yaw: number, hl: number, hw: number): number { let m = 1e9; const s = Math.sin(yaw), c = Math.cos(yaw), M = this.mids(); for (let i = 0; i < this.dirs.length; i++) { const dx = M[i * 3] - x, dz = M[i * 3 + 1] - z, r = M[i * 3 + 2] + 16; if (dx > r || dx < -r || dz > r || dz < -r) continue; const d = this.dirs[i]!; if (!d.main || Math.hypot(dx, dz) > r) continue; for (const l of d.lanes) for (const [f, k] of [[0, 0], [hl, hw], [hl, -hw], [-hl, hw], [-hl, -hw]]) m = Math.min(m, l.nearest(x + s * f + c * k, z + c * f - s * k).d) } return m }
  nearestDir(x: number, z: number, hx = 0, hz = 0, main = false): { d: Dir; s: number; dist: number; lane: number } | null {
    let best = 1e9, r: { d: Dir; s: number; dist: number; lane: number } | null = null
    const M = this.mids(); for (let i = 0; i < this.dirs.length; i++) { const d = this.dirs[i]; if (!d || (main && !d.main)) continue; if (Math.hypot(M[i * 3] - x, M[i * 3 + 1] - z) > M[i * 3 + 2] + (main ? 400 : 60)) continue; d.lanes.forEach((l, k) => { const q = l.nearest(x, z); let c = q.d; if (hx || hz) { const o = l.at(q.s), dt = o[2] * hx + o[3] * hz; if (dt < 0) c += (main ? 18 : 4) - dt * 4 } if (c < best) { best = c; r = { d, s: q.s, dist: q.d, lane: k } } }) }
    return r
  }
  /** A* over directed edges → list of dir ids from a to the edge nearest the goal. */
  route(x0: number, z0: number, x1: number, z1: number, hx = 0, hz = 0, main = false): { ids: number[]; pts: number[] } | null {
    const a = this.nearestDir(x0, z0, hx, hz, main), g = this.nearestDir(x1, z1, 0, 0, true); if (!a || !g) return null
    const N = this.w.j.nodes, goal = new Set([g.d.id]); { const o = this.dirs[g.d.id ^ 1]; if (o) goal.add(o.id) }
    const G = new Map<number, number>([[a.d.id, 0]]), from = new Map<number, number>(), open: [number, number][] = [[0, a.d.id]], done = new Set<number>()
    if (!(goal.has(a.d.id) && (a.d.id !== g.d.id || g.s >= a.s - 5))) while (open.length) { let bi = 0; for (let i = 1; i < open.length; i++) if (open[i][0] < open[bi][0]) bi = i; const [, c] = open.splice(bi, 1)[0]; if (done.has(c)) continue; done.add(c); const d = this.dirs[c]!; if (goal.has(c) && c !== a.d.id) { goal.clear(); goal.add(c); break }
      for (const o of this.out[d.to]) { const q = this.dirs[o]!; if (q.e === d.e && this.out[d.to].length > 1) continue; const turn = 1 - (q.tin[0] * d.tout[0] + q.tin[1] * d.tout[1]), c2 = G.get(c)! + q.len * (q.cls >= 3 ? 1 : 1.35) + this.clr[d.to] + turn * 6 + (q.tight || this.bad.has(c * 65536 + o) ? 900 : 0); if (c2 < (G.get(o) ?? 1e9)) { G.set(o, c2); from.set(o, c); const n = N[q.to]; open.push([c2 + Math.hypot(n[0] - x1, n[1] - z1), o]) } } }
    const end = [...goal].find(i => done.has(i) || i === a.d.id); if (end === undefined) return main ? null : this.route(x0, z0, x1, z1, hx, hz, true); const ids = [end]; while (from.has(ids[0]) && ids[0] !== a.d.id) ids.unshift(from.get(ids[0])!)
    const pts: number[] = [x0, z0]; ids.forEach((id, k) => { const p = this.dirs[id]!.lanes[0], s0 = k === 0 ? a.s : 0, l = k === ids.length - 1 ? p.nearest(x1, z1).s : p.length; for (let s = s0; s < l; s += 6) { const o = p.at(s); pts.push(o[0], o[1]) } const o = p.at(l); pts.push(o[0], o[1]) }); return { ids, pts }
  }
}
export interface Walk { id: number; path: Path; half: number; node: [number, number]; kind: number; w: number } // node: graph node at start / end
export interface WalkLink { to: number; rev: boolean; cross: { it: number; ph: number } | null; road: boolean; len: number }
/** Pavements, arcades and footpaths. Links between path ends are validated against walls lazily. */
export class WalkNet {
  readonly walks: Walk[] = []; private at: [number, number][][]; private links = new Map<number, WalkLink[]>(); readonly cells = new Map<number, [number, number][]>() // cell → [walk, s]
  constructor(readonly w: World, private col: Collider, private phaseOf: number[]) {
    const J = w.j, R = rng(12), e0 = (i: number) => J.edges[i].a, e1 = (i: number) => J.edges[i].b; this.at = J.nodes.map(() => []); const wid = J.nodes.map(() => 1); J.edges.forEach(e => { if (e.h in CLASS && !e.cv) for (const n of [e.a, e.b]) wid[n] = Math.max(wid[n], Math.max(e.cl, e.cr) + e.sw * .5) })
    J.edges.forEach((e, i) => { const P = w.paths[i], drv = e.h in CLASS && !e.cv;  const [px, pz] = P.at(0), park = px > 835 && px < 1370 && pz > -2340 && pz < -1690, campus = e.h === 'service' && (park || px > 1640 && px < 2140 && pz < -620 && pz > -1540); if (e.br && !drv && !park && P.length < 4) return; if (e.h === 'service' && !campus || e.h === 'foot' && P.length < (park ? 1 : 5)) return
      const offs: [number, number][] = campus ? [[Math.min(1.3, Math.max(.6, e.cl * .5)), .3], [-Math.min(1.3, Math.max(.6, e.cr * .5)), .3]] : w.str(e.n) === '子飼商店街' ? [[.55, .3], [-.55, .3]] : drv ? (e.sw > 1 ? [[e.cl + e.sw * .52, e.sw * .3], [-(e.cr + e.sw * .52), e.sw * .3]] : [[Math.max(.8, e.cl - .75), .25], [-Math.max(.8, e.cr - .75), .25]]) : e.cv || e.h === 'ped' ? [[Math.min(e.l, 6) * .42, Math.min(e.l, 6) * .3], [-Math.min(e.r, 6) * .42, Math.min(e.r, 6) * .3]] : [[0, .5]]; if (e.d) offs.pop(); let laid = 0
      for (const [o, h] of offs) { const t0 = Math.min(P.length * .4, drv ? wid[e.a] : 1), t1 = Math.min(P.length * .4, drv ? wid[e.b] : 1), m = Math.max(1, Math.round((P.length - t0 - t1) / 4)), pts: number[] = []; let bad = 0; for (let k = 0; k <= m; k++) { const q = P.smoothAt(t0 + (P.length - t0 - t1) * k / m, 2), x = q[0] + q[3] * o, z = q[1] - q[2] * o; pts.push(x, z); if (!w.city(x, z, 6)) bad++; if (k && col.ray(pts[pts.length - 4], w.groundAt(pts[pts.length - 4], pts[pts.length - 3]) + 1, pts[pts.length - 3], x, w.groundAt(x, z) + 1, z)) bad++ } if (bad) { if (drv && !laid && o && offs[offs.length - 1][0] === o && Math.max(e.cl, e.cr) < 3.4) offs.push([0, .2]) /* a lane whose sides are blocked: along the middle */; continue } laid++; for (const e of [0, 1] as const) { const q = J.inter.find(q => q.s && Math.hypot(q.c[0] - J.nodes[e ? e1(i) : e0(i)][0], q.c[1] - J.nodes[e ? e1(i) : e0(i)][1]) < 3); if (!q) continue; const n = e ? pts.length - 2 : 0; let b = q.k![0], bd = 1e9; for (const c of q.k!) { const d = Math.hypot(c[0] - pts[n], c[1] - pts[n + 1]); if (d < bd) { bd = d; b = c } } pts[n] = b[0]; pts[n + 1] = b[1] } const id = this.walks.push({ id: this.walks.length, path: new Path(pts), half: h, node: [e.a, e.b], kind: e.cv ? 3 : e.h === 'ped' ? 2 : drv ? 1 : 0, w: e.cv ? 6 : e.h === 'ped' ? (P.at(0)[0] > 1000 && P.at(0)[0] < 1120 && P.at(0)[1] > -320 && P.at(0)[1] < -255 ? .5 : 3) : (e.sw > 2.5 ? 2.2 : drv ? .7 : .5) * (P.at(0)[0] < 2313 ? 1 : P.at(0)[0] > 2590 && P.at(0)[1] < -1290 ? .12 : e.h === 'secondary' ? .6 : .3) /* quiet streets towards Mt Tatsuta */ }) - 1; this.at[e.a].push([id, 0]); this.at[e.b].push([id, 1])
        const p = this.walks[id].path; for (let s = R() * 6; s < p.length; s += 6) { const q = p.at(s), k = this.ck(q[0], q[1]); const c = this.cells.get(k); if (c) c.push([id, s]); else this.cells.set(k, [[id, s]]) } } })
    for (const l of w.lanes) { const p = new Path(l.p), id = this.walks.push({ id: this.walks.length, path: p, half: l.half, node: [-1, -1], kind: 2, w: l.w ?? 2.6 }) - 1; for (let s = 2; s < p.length; s += 6) { const q = p.at(s), k = this.ck(q[0], q[1]); const c = this.cells.get(k); if (c) c.push([id, s]); else this.cells.set(k, [[id, s]]) } if (l.join) this.join(id, 0, l.join === 'street') }
  }
  /** Parked bicycles stay off stairs, corners and walking lines: moved aside where there is room, else taken away. */
  tidy<T extends number[]>(bikes: T[]): T[] {
    const N = this.walks.length, M = new Float64Array(N * 3); this.walks.forEach((w, i) => { const m = w.path.at(w.path.length / 2); M[i * 3] = m[0]; M[i * 3 + 1] = m[1]; M[i * 3 + 2] = w.path.length / 2 + 2 })
    return bikes.filter(b => { if (this.w.groundAt(b[0], b[1]) - this.w.heightAt(b[0], b[1]) > .35) return false
      for (let k = 0; k < 2; k++) { let d = 1.05, px = 0, pz = 0; for (let i = 0; i < N; i++) { const dx = M[i * 3] - b[0], dz = M[i * 3 + 1] - b[1], r = M[i * 3 + 2]; if (dx > r || dx < -r || dz > r || dz < -r || Math.hypot(dx, dz) > r) continue; const w = this.walks[i]; if (!k) for (const e of [0, 1e9]) { const o = w.path.at(e); if (Math.hypot(o[0] - b[0], o[1] - b[1]) < 3.6) return false } const q = w.path.nearest(b[0], b[1]); if (q.d < d) { d = q.d; const o = w.path.at(q.s); px = o[0]; pz = o[1] } } if (d >= 1.05) return true
        if (k) return false; const l = d > .05 ? d : 1, x = px + (b[0] - px) / l * 1.12, z = pz + (b[1] - pz) / l * 1.12, y = this.w.groundAt(x, z); if (d <= .05 || !this.col.free(x, z, .3, y, 1.2) || this.w.carriage(x, z) > -.2 && this.w.carriage(b[0], b[1]) <= -.2) return false; b[0] = x; b[1] = z }
      return true })
  }
  /** Ties one end of a hand-laid lane to the nearest mapped walk, both ways. */
  private join(id: number, end: 0 | 1, street = false) {
    const p = this.walks[id].path.at(end ? 1e9 : 0); let b: [number, 0 | 1] | null = null, bd = 60
    for (const o of this.walks) { if (o.node[0] < 0 || (street && o.kind !== 1)) continue; for (const e of [0, 1] as const) { const q = o.path.at(e ? 1e9 : 0), d = Math.hypot(q[0] - p[0], q[1] - p[1]); if (d < bd && !this.col.ray(p[0], this.w.heightAt(p[0], p[1]) + 1, p[1], q[0], this.w.heightAt(q[0], q[1]) + 1, q[1])) { bd = d; b = [o.id, e] } } }
    if (!b) return; this.linksAt(b[0], b[1]).push({ to: id, rev: end === 1, cross: null, road: false, len: bd }); this.links.set(id * 2 + end, [{ to: b[0], rev: b[1] === 1, cross: null, road: false, len: bd }])
  }
  /** Shortest walk between two points as a polyline; `cross` marks the vertex where a signalled crossing starts. */
  route(x0: number, z0: number, x1: number, z1: number): { p: number[]; cross: Map<number, { it: number; ph: number }> } | null {
    const near = (x: number, z: number) => { let b = -1, bd = 1e9, s = 0; for (const w of this.walks) { const m = w.path.at(w.path.length / 2); if (Math.hypot(m[0] - x, m[1] - z) > w.path.length / 2 + 90) continue; const q = w.path.nearest(x, z); if (q.d < bd) { bd = q.d; b = w.id; s = q.s } } return b < 0 ? null : { id: b, s } }
    const A = near(x0, z0), B = near(x1, z1); if (!A || !B) return null; const len = (i: number) => this.walks[i].path.length, k0 = A.id * 2, D = new Map<number, number>(), from = new Map<number, [number, WalkLink]>(), open: [number, number][] = [[A.s, k0], [len(A.id) - A.s, k0 + 1]]; D.set(k0, A.s); D.set(k0 + 1, len(A.id) - A.s)
    let goal = -1, best = A.id === B.id ? Math.abs(A.s - B.s) : 1e9 // a state is "leaving walk id at its end e"
    while (open.length) {
      let m = 0; for (let i = 1; i < open.length; i++) if (open[i][0] < open[m][0]) m = i; const [c, k] = open[m]; open[m] = open[open.length - 1]; open.pop(); if (c > (D.get(k) ?? 1e9) + 1e-6) continue; if (c > best) break
      for (const l of this.linksAt(k >> 1, (k & 1) as 0 | 1)) { const cost = c + l.len + (l.cross ? 12 : l.road ? 25 : 0), pen = [1.25, 1.1, .85, .8][this.walks[l.to].kind]; if (l.to === B.id) { const q = cost + (l.rev ? len(l.to) - B.s : B.s) * pen; if (q < best) { best = q; goal = k; from.set(-1, [k, l]) } } const nk = l.to * 2 + (l.rev ? 0 : 1), nc = cost + len(l.to) * pen; if (nc < (D.get(nk) ?? 1e9)) { D.set(nk, nc); from.set(nk, [k, l]); open.push([nc, nk]) } }
    }
    const p: number[] = [], cross = new Map<number, { it: number; ph: number }>(), run = (id: number, a: number, b: number) => { const P = this.walks[id].path, n = Math.max(1, Math.round(Math.abs(b - a) / 3)); for (let i = 0; i <= n; i++) { const o = P.at(a + (b - a) * i / n); p.push(o[0], o[1]) } }
    if (goal < 0) { if (A.id !== B.id) return null; run(A.id, A.s, B.s); return { p, cross } }
    const chain: [number, WalkLink][] = [from.get(-1)!]; for (let i = 0; i < 4000 && chain[0][0] !== k0 && chain[0][0] !== k0 + 1; i++) { const f = from.get(chain[0][0]); if (!f) break; chain.unshift(f) }
    run(A.id, A.s, chain[0][0] & 1 ? len(A.id) : 0); chain.forEach(([, l], i) => { if (l.cross) cross.set(p.length / 2 - 1, l.cross); run(l.to, l.rev ? len(l.to) : 0, i === chain.length - 1 ? B.s : l.rev ? 0 : len(l.to)) }); return { p, cross }
  }
  private ck(x: number, z: number) { return Math.floor((x + 1600) / 32) * 128 + Math.floor((z + 1600) / 32) }
  /** How lively the surroundings are: 1 in the arcades, about .2 in a back lane. */
  busy(x: number, z: number): number { let a = 0; for (let i = -64; i <= 64; i += 32) for (let j = -64; j <= 64; j += 32) { const c = this.cells.get(this.ck(x + i, z + j)); if (c) for (const [w] of c) a += Math.min(6, this.walks[w].w) } return a }
  sample(x: number, z: number, r0: number, r1: number, R: () => number): [number, number] | null { for (let t = 0; t < 14; t++) { const a = R() * 6.283, d = r0 + Math.sqrt(R()) * (r1 - r0), c = this.cells.get(this.ck(x + Math.cos(a) * d, z + Math.sin(a) * d)); if (!c) continue; const q = c[(R() * c.length) | 0], w = this.walks[q[0]]; if (R() * 6 < w.w) return q } return null }
  linksAt(id: number, end: 0 | 1): WalkLink[] {
    const q0 = (i: number) => this.w.j.inter[i].r + 5, k = id * 2 + end, c = this.links.get(k); if (c) return c; const w = this.walks[id], n = w.node[end], p = w.path.at(end ? 1e9 : 0), out: WalkLink[] = []
    for (const [o, e] of this.at[n] ?? []) { if (o === id) continue; const q = this.walks[o].path.at(e ? 1e9 : 0), L = Math.hypot(q[0] - p[0], q[1] - p[1]); if (L > 38) continue; const y = this.w.groundAt(p[0], p[1]) + .9, y2 = this.w.groundAt(q[0], q[1]) + .9; if (Math.abs(y2 - y) > 3 || this.col.ray(p[0], y, p[1], q[0], y2, q[1])) continue; let road = 0; const m = Math.ceil(L / .8); for (let i = 1; i < m; i++) if (this.w.carriage(p[0] + (q[0] - p[0]) * i / m, p[1] + (q[1] - p[1]) * i / m) > .5) road++
      let cross: WalkLink['cross'] = null; if (road > 3) { const mx = (p[0] + q[0]) / 2, mz = (p[1] + q[1]) / 2, dx = (q[0] - p[0]) / L, dz = (q[1] - p[1]) / L; let b = 1e9; const sc = this.w.j.inter.findIndex(q => q.s && Math.hypot(q.c[0] - mx, q.c[1] - mz) < 24); if (sc >= 0) { if (Math.hypot(this.w.j.inter[sc].c[0] - mx, this.w.j.inter[sc].c[1] - mz) < q0(sc)) cross = { it: sc, ph: 0 }; else if (Math.abs(dz) > .8) continue } else this.w.j.signals.forEach((s, i) => { const Q = this.w.j.inter[s.it], D = Math.hypot(Q.c[0] - mx, Q.c[1] - mz); if (D < Q.r + 14 && Math.abs(s.t[0] * dx + s.t[1] * dz) < .6 && D < b) { b = D; cross = { it: s.it, ph: this.phaseOf[i] } } }) } out.push({ to: o, rev: e === 1, cross, road: road > 3, len: L }) }
    this.links.set(k, out); return out
  }
}
