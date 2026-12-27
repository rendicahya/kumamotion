// Kumamoto Castle: large and small keeps modelled tier by tier, generic yagura for the remaining PLATEAU footprints, white-plaster long walls.
import * as THREE from 'three'
import { rng } from '../core/mathx'
import { Geo, L, type RGB } from '../gfx/solid'
import type { Collider } from './collide'
import type { Building, World } from './data'
import { minRect } from './buildings'
import { ChunkGeo } from './roads'
type P3 = [number, number, number]
const BLACK: RGB = [.115, .105, .1], WHITE: RGB = [.93, .925, .9], TILE: RGB = [.4, .41, .43], RIDGE: RGB = [.58, .58, .57], STONE: RGB = [.44, .42, .385], DARK: RGB = [.03, .03, .032]
interface RoofStyle { tile: RGB; lay: number; ridge: RGB; rim: RGB; body: RGB }
const CASTLE: RoofStyle = { tile: TILE, lay: L.tile, ridge: RIDGE, rim: WHITE, body: BLACK }; let ST = CASTLE
/** Runs f with another roof finish (shrines borrow the castle's roof shapes). */
export function withRoof(s: RoofStyle, f: () => void) { ST = s; f(); ST = CASTLE }
/** Footprints that oldtown.ts replaces: Jōsaien, the Inari shrine and Katō shrine. */
export const inOldtown = (x: number, z: number, b: Building): boolean => (b.u === 9 && ((x > -380 && x < -278 && z > 150 && z < 305) || (x > 48 && x < 92 && z > 60 && z < 97) || (x > -216 && x < -145 && z > -180 && z < -137))) || (x > -293 && x < -290 && z > 276 && z < 279)
/** True for footprints that castle.ts replaces. */
export const inCastle = (name: string, x: number, z: number, b: Building): boolean => (/天守|本丸御殿|櫓|数寄屋丸|長局|不開門/.test(name) && b.u === 9) || (b.u === 9 && b.s === 1 && x > -370 && x < 46 && z > -120 && z < 180 && !inOldtown(x, z, b))
export class Frame { // local frame: a = along width (x), b = depth (z)
  readonly c: number; readonly s: number
  constructor(readonly g: Geo, readonly x: number, readonly z: number, readonly r: number) { this.c = Math.cos(r); this.s = Math.sin(r) }
  p(a: number, y: number, b: number): P3 { return [this.x + a * this.c + b * this.s, y, this.z - a * this.s + b * this.c] }
  /** side k: 0 front(+b) 1 right(+a) 2 back 3 left → point at along u (left→right from outside) and outward o */
  side(k: number, u: number, o: number, y: number): P3 { return k === 0 ? this.p(u, y, o) : k === 1 ? this.p(o, y, -u) : k === 2 ? this.p(-u, y, -o) : this.p(-o, y, u) }
}
function walls(f: Frame, w: number, d: number, y0: number, y1: number, o: { band?: number; win?: number; white?: boolean; seed?: number } = {}) {
  const band = o.band ?? .28, yb = y1 - (y1 - y0) * band, R = rng(o.seed ?? 5)
  for (let k = 0; k < 4; k++) { const hw = (k & 1 ? d : w) / 2, hd = (k & 1 ? w : d) / 2, q = (u0: number, u1: number, v0: number, v1: number, out: number, c: RGB, l: number) => f.g.quad(f.side(k, u0, hd + out, v0), f.side(k, u1, hd + out, v0), f.side(k, u1, hd + out, v1), f.side(k, u0, hd + out, v1), c, l)
    q(-hw, hw, y0, y1, 0, WHITE, L.plaster); if (o.white) continue
    q(-hw - .06, hw + .06, y0, yb, .08, BLACK, L.wood); const n = Math.max(2, Math.floor(hw * 2 / 1.9)); for (let i = 0; i <= n; i++) { const u = -hw + 2 * hw * i / n; q(u - .05, u + .05, y0, yb, .115, [.07, .065, .06], L.plain) } f.g.quad(f.side(k, -hw - .06, hd, yb), f.side(k, hw + .06, hd, yb), f.side(k, hw + .06, hd + .08, yb), f.side(k, -hw - .06, hd + .08, yb), BLACK, L.plain)
    const m = o.win ?? Math.max(1, Math.round(hw * 2 / 5.5)), wh = Math.min(1.15, (yb - y0) * .42); for (let i = 0; i < m; i++) { const u = (i + .5) / m * 2 * hw - hw, ww = Math.min(1.7, hw / m * .8) * (R() < .3 ? 1.5 : 1), y = y0 + (yb - y0) * .42; q(u - ww, u + ww, y, y + wh, .12, DARK, L.plain); for (let j = 0; j <= 8; j++) { const x = u - ww + 2 * ww * j / 8; q(x - .04, x + .04, y, y + wh, .15, BLACK, L.plain) } const a = f.side(k, u - ww - .1, hd + .12, y + wh), b = f.side(k, u + ww + .1, hd + .12, y + wh), c = f.side(k, u + ww + .1, hd + .75, y + wh * .52), e = f.side(k, u - ww - .1, hd + .75, y + wh * .52); f.g.quad(e, c, b, a, BLACK, L.wood); f.g.quad(c, e, a, b, [.06, .055, .05], L.plain) } }
}
/** Curved, corner-lifted skirt roof from eave rectangle (w,d) at ye up to inner rectangle (iw,id) at yt. */
export function skirt(f: Frame, w: number, d: number, ye: number, iw: number, id: number, yt: number, lift = .55) {
  const N = 14, M = 5, th = .28
  for (let k = 0; k < 4; k++) { const ew = (k & 1 ? d : w) / 2, ed = (k & 1 ? w : d) / 2, tw = (k & 1 ? id : iw) / 2, td = (k & 1 ? iw : id) / 2; const P = (i: number, j: number, dy = 0): P3 => { const t = i / N * 2 - 1, v = j / M, u = t * (ew + (tw - ew) * v), o = ed + (td - ed) * v, h = ye + (yt - ye) * (v * .72 + v * v * .28) + lift * Math.abs(t) ** 5 * (1 - v) ** 2; return f.side(k, u, o, h + dy) }; const sl = Math.hypot(ed - td, yt - ye)
    for (let i = 0; i < N; i++) for (let j = 0; j < M; j++) { const u0 = (i / N * 2 - 1) * ew, u1 = ((i + 1) / N * 2 - 1) * ew; f.g.quad(P(i, j), P(i + 1, j), P(i + 1, j + 1), P(i, j + 1), ST.tile, ST.lay, [u0, j / M * sl, u1, (j + 1) / M * sl]) }
    for (let i = 0; i < N; i++) { f.g.quad(P(i, 0, -th), P(i + 1, 0, -th), P(i + 1, 0), P(i, 0), ST.ridge, L.plain); f.g.quad(P(i, 0, -th - .16), P(i + 1, 0, -th - .16), P(i + 1, 0, -th), P(i, 0, -th), ST.rim, L.plaster); const a = P(i, 0, -th - .16), b = P(i + 1, 0, -th - .16), t0 = i / N * 2 - 1, t1 = (i + 1) / N * 2 - 1, c = f.side(k, t1 * tw, td - .2, ye - th + .35), e = f.side(k, t0 * tw, td - .2, ye - th + .35); f.g.quad(b, a, e, c, ST.rim, L.plaster) }
    let pv = P(N, 0, .08); for (let j = 1; j <= M; j++) { const q = P(N, j, .1); f.g.rod(pv, q, .15, ST.ridge, L.plain, 5); pv = q } }
}
/** Gabled pediment (chidori-hafu) sitting on side k of a roof. */
export function gable(f: Frame, k: number, u: number, out: number, back: number, y: number, hw: number, h: number) {
  const N = 6, prof = (t: number) => h * (1 - t) ** 1.25, th = .3
  for (const s of [1, -1]) for (let i = 0; i < N; i++) { const t0 = i / N, t1 = (i + 1) / N, x0 = u + s * hw * t0, x1 = u + s * hw * t1, y0 = y + prof(t0), y1 = y + prof(t1); const a = f.side(k, x0, out, y0), b = f.side(k, x1, out, y1), c = f.side(k, x1, back, y1), d = f.side(k, x0, back, y0), dn = (p: P3, v: number): P3 => [p[0], p[1] - v, p[2]]; if (s > 0) { f.g.quad(a, b, c, d, ST.tile, ST.lay); f.g.quad(dn(b, th), b, a, dn(a, th), ST.ridge, L.plain) } else { f.g.quad(b, a, d, c, ST.tile, ST.lay); f.g.quad(dn(a, th), a, b, dn(b, th), ST.ridge, L.plain) }
    const w0 = f.side(k, x0, out - .12, y0 - th), w1 = f.side(k, x1, out - .12, y1 - th), bw = .55 + .25 * t0; const p = [dn(w0, bw), dn(w1, bw), w1, w0] as P3[]; if (s > 0) f.g.quad(p[0], p[1], p[2], p[3], ST.rim, L.plaster); else f.g.quad(p[1], p[0], p[3], p[2], ST.rim, L.plaster)
    const z0 = f.side(k, x0, out - .55, y0 - th - .3), z1 = f.side(k, x1, out - .55, y1 - th - .3), g0 = f.side(k, x0, out - .55, y - .2), g1 = f.side(k, x1, out - .55, y - .2); if (z1[1] > g1[1]) { if (s > 0) f.g.quad(g0, g1, z1, z0, ST.body, L.wood); else f.g.quad(g1, g0, z0, z1, ST.body, L.wood) } }
  f.g.rod(f.side(k, u, out + .1, y + h + .12), f.side(k, u, back, y + h + .12), .19, ST.ridge, L.plain, 6); const o = f.side(k, u, out + .15, y + h + .1); f.g.box(o[0], o[1], o[2], .2, .55, .2, f.r, ST.ridge, L.plain); const m = f.side(k, u, out - .02, y + h - 1.35); f.g.box(m[0], m[1] - .2, m[2], .36, .72, .36, f.r + (k & 1 ? 0 : 0), ST.rim, L.plaster, { bottom: true })
}
/** Hip-and-gable top roof with ridge along local x. */
export function irimoya(f: Frame, w: number, d: number, ye: number, h: number, shachi = false) {
  const gw = w * .74, gd = d * .56, ym = ye + h * .42; skirt(f, w, d, ye, gw, gd, ym, .6); const hw = gw / 2, hd = gd / 2, N = 5, yt = ye + h
  for (const s of [1, -1]) for (let i = 0; i < N; i++) { const t0 = i / N, t1 = (i + 1) / N, pr = (t: number) => ym + (yt - ym) * (t * .8 + t * t * .2), a = f.p(-hw - .5, pr(t0), s * hd * (1 - t0)), b = f.p(hw + .5, pr(t0), s * hd * (1 - t0)), c = f.p(hw + .5, pr(t1), s * hd * (1 - t1)), e = f.p(-hw - .5, pr(t1), s * hd * (1 - t1)); if (s > 0) f.g.quad(a, b, c, e, ST.tile, ST.lay); else f.g.quad(b, a, e, c, ST.tile, ST.lay)
    for (const q of [1, -1]) { const X = q * (hw + .5), X2 = q * (hw + .1), p0 = f.p(X, pr(t0), s * hd * (1 - t0)), p1 = f.p(X, pr(t1), s * hd * (1 - t1)), dn = (v: P3, k: number): P3 => [v[0], v[1] - k, v[2]]; const fl = q * s > 0; const Q = (A: P3, B: P3, C: P3, D: P3, c: RGB, l: number) => fl ? f.g.quad(B, A, D, C, c, l) : f.g.quad(A, B, C, D, c, l); Q(dn(p1, .62), dn(p0, .62), p0, p1, ST.rim, L.plaster); const g0 = f.p(X2, ym - .1, s * hd * (1 - t0)), g1 = f.p(X2, ym - .1, s * hd * (1 - t1)), h0 = f.p(X2, pr(t0) - .2, s * hd * (1 - t0)), h1 = f.p(X2, pr(t1) - .2, s * hd * (1 - t1)); Q(g1, g0, h0, h1, ST.body, L.wood) } }
  f.g.rod(f.p(-hw - .6, yt + .16, 0), f.p(hw + .6, yt + .16, 0), .26, ST.ridge, L.plain, 7); for (const q of [1, -1]) { const o = f.p(q * (hw + .5), yt, 0); f.g.box(o[0], o[1] - .1, o[2], .25, .8, .25, f.r, ST.ridge, L.plain); if (shachi) { let a = f.p(q * (hw + .2), yt + .35, 0); for (let i = 1; i <= 5; i++) { const t = i / 5, b = f.p(q * (hw + .2 - Math.sin(t * 2.2) * .5), yt + .35 + t * 1.25, 0); f.g.rod(a, b, .24 * (1 - t * .7), [.42, .43, .42], L.metal, 6); a = b } } }
}
/** Concave dry-stone base (武者返し) from top rectangle flaring outwards to the ground. */
function stoneBase(f: Frame, w: World, tw: number, td: number, yt: number, flare: number, col: Collider) {
  const N = 9; for (let k = 0; k < 4; k++) { const hw = (k & 1 ? td : tw) / 2, hd = (k & 1 ? tw : td) / 2, gy = Math.min(...[-1, 0, 1].map(t => { const o = f.side(k, t * hw, hd + flare, 0); return w.heightAt(o[0], o[2]) })) - .6, H = yt - gy; const at = (j: number) => { const v = j / N; return { o: flare * (1 - v) ** 1.9, y: gy + H * v } }
    for (let j = 0; j < N; j++) { const a = at(j), b = at(j + 1); f.g.quad(f.side(k, -hw - a.o, hd + a.o, a.y), f.side(k, hw + a.o, hd + a.o, a.y), f.side(k, hw + b.o, hd + b.o, b.y), f.side(k, -hw - b.o, hd + b.o, b.y), STONE, L.stone, [-hw, H * j / N, hw, H * (j + 1) / N]) }
    const c0 = f.side(k, -hw - flare * .8, hd + flare * .8, 0), c1 = f.side(k, hw + flare * .8, hd + flare * .8, 0); col.addSeg({ ax: c0[0], az: c0[2], bx: c1[0], bz: c1[2], y0: gy - 2, y1: yt }) }
}
function keep(g: Geo, w: World, col: Collider) {
  const f = new Frame(g, -116.8, -35.2, .03), B = 54.2 // large keep, ridge east–west
  stoneBase(f, w, 31.5, 33, B, 7, col)
  walls(f, 33.5, 35, B - .05, B + 2.1, { white: true }); skirt(f, 36.6, 38.1, B + 1.15, 33.4, 34.9, B + 1.95, .2); for (let k = 0; k < 4; k++) for (let i = 0; i < 11; i++) { const hw = (k & 1 ? 35 : 33.5) / 2, hd = (k & 1 ? 33.5 : 35) / 2, o = f.side(k, (i / 10 * 2 - 1) * hw * .97, hd + .55, B + .15); g.box(o[0], o[1], o[2], .33, .75, .33, f.r, WHITE, L.plaster, { bottom: true }) }
  walls(f, 33, 34.5, B + 1.7, B + 6.7, { band: .3, win: 3, seed: 2 }); skirt(f, 38.6, 40.2, B + 6.7, 26.4, 27.4, B + 11.2, .8)
  walls(f, 26, 27, B + 10.6, B + 13.5, { band: .32, win: 3, seed: 3 }); skirt(f, 29.6, 30.6, B + 13.4, 25, 26, B + 15.1, .6)
  walls(f, 24.6, 25.6, B + 14.8, B + 19.2, { band: .3, win: 3, seed: 4 }); skirt(f, 29.4, 30.4, B + 19, 14.4, 15, B + 24.2, .85)
  walls(f, 14, 14.6, B + 23.6, B + 26, { band: .3, win: 2, seed: 5 }); skirt(f, 16.8, 17.4, B + 25.9, 12.6, 13.2, B + 27.2, .5)
  for (const k of [1, 3]) { gable(f, k, 0, 18.7, 12, B + 7.2, 11.2, 7.6); gable(f, k, 0, 14.1, 6.4, B + 19.5, 7.2, 5.4) } for (const k of [0, 2]) { gable(f, k, -8.2, 19.2, 13, B + 7.3, 5.2, 4.2); gable(f, k, 8.2, 19.2, 13, B + 7.3, 5.2, 4.2); gable(f, k, 0, 14.6, 6.8, B + 19.5, 7.6, 5.8) }
  { const y0 = B + 27, y1 = B + 30.9, W = 12, D = 12.6; for (let k = 0; k < 4; k++) { const hw = (k & 1 ? D : W) / 2, hd = (k & 1 ? W : D) / 2, q = (u0: number, u1: number, v0: number, v1: number, o: number, c: RGB, l: number) => g.quad(f.side(k, u0, hd + o, v0), f.side(k, u1, hd + o, v0), f.side(k, u1, hd + o, v1), f.side(k, u0, hd + o, v1), c, l); q(-hw, hw, y0, y0 + 1.15, 0, BLACK, L.wood); q(-hw, hw, y0 + 1.15, y1 - .8, -.35, [.07, .08, .09], L.glass); q(-hw, hw, y1 - .8, y1, 0, BLACK, L.wood); for (let i = 0; i <= 8; i++) { const u = -hw + 2 * hw * i / 8, o = f.side(k, u, hd - .1, y0 + 1.15); g.box(o[0], o[1], o[2], .1, y1 - y0 - 1.9, .1, f.r, BLACK, L.wood) } for (const h of [.5, .85, 1.15]) g.rod(f.side(k, -hw - .3, hd + .32, y0 + h), f.side(k, hw + .3, hd + .32, y0 + h), .045, BLACK, L.wood, 4) }
    irimoya(f, 16.2, 17, y1 - .1, 5.4, true); for (const k of [0, 2]) gable(f, k, 0, 8.9, 5, y1 + .3, 3.1, 1.6) }
  const s = new Frame(g, -121.2, -65.5, .03) // small keep
  stoneBase(s, w, 24.5, 19.5, B - .3, 6.4, col); walls(s, 25, 20, B - .5, B + 4.3, { band: .22, win: 4, seed: 8 }); skirt(s, 28.4, 23.4, B + 4.2, 12.6, 9.4, B + 8.4, .7)
  walls(s, 12.2, 9, B + 7.8, B + 10.2, { band: .2, win: 2, seed: 9 }); skirt(s, 14.6, 11.4, B + 10.1, 11, 7.9, B + 11.4, .4); walls(s, 10.8, 8.6, B + 11.2, B + 15, { band: .16, win: 3, seed: 10 }); irimoya(s, 14.4, 12, B + 15, 4.4)
  const c = new Frame(g, -119, -55.5, .03); stoneBase(c, w, 18, 8, B - .4, 4, col); walls(c, 19, 9, B - .5, B + 4.2, { band: .24, win: 2, seed: 12 }); skirt(c, 21, 10, B + 4.1, 14, 1, B + 7.6, .3)
}
function yagura(g: Geo, w: World, b: Building, name: string, col: Collider, seed: number) {
  const ps = b.p.map(p => ({ p, r: minRect(p.l[0].map((v, i) => i % 4 < 2 ? v / 100 : v)) })).filter(q => q.r.w * q.r.d > 14); if (!ps.length) return
  const palace = /御殿|数寄屋|長局/.test(name), list = palace ? ps.filter(q => q.r.w * q.r.d > 60).slice(0, 6) : [ps.reduce((a, c) => a.r.w * a.r.d > c.r.w * c.r.d ? a : c)]
  list.forEach(({ p: P, r }, i) => { const mid = (): number => { const c = Math.cos(r.r), s = Math.sin(r.r), h: number[] = []; for (let a = -2; a <= 2; a++) for (let b = -2; b <= 2; b++) { const u = a / 4 * r.w, v = b / 4 * r.d; h.push(w.heightAt(r.x + c * u + s * v, r.z - s * u + c * v)) } return h.sort((a, b) => a - b)[12] }, G = palace ? Math.max(P.g, mid()) : P.g /* the palace spans a sunken passage: its floor is level with the court */, p = { ...P, g: G, t: Math.max(P.t, G + 11) }, along = r.w >= r.d, W = Math.max(r.w, r.d), D = Math.min(r.w, r.d), rot = along ? r.r : r.r + Math.PI / 2, f = new Frame(g, r.x, r.z, rot), top = Math.max(p.t, p.g + 4), H = top - p.g, uto = /宇土/.test(name) || (H > 20 && !palace), five = uto || /五階/.test(name)
    for (let k = 0; k < 4; k++) { const hw = (k & 1 ? D : W) / 2, hd = (k & 1 ? W : D) / 2, a = f.side(k, -hw, hd, 0), c = f.side(k, hw, hd, 0); col.addSeg({ ax: a[0], az: a[2], bx: c[0], bz: c[2], y0: p.g - 2, y1: p.g + 6 }) }
    if (five) { const S = Math.min(D, 19), t = new Frame(g, f.p(W / 2 - S / 2, 0, 0)[0], f.p(W / 2 - S / 2, 0, 0)[2], rot), u = H / 24; if (W - S > 6) { const e = new Frame(g, f.p(-S / 2, 0, 0)[0], f.p(-S / 2, 0, 0)[2], rot); walls(e, W - S + 1, D * .72, p.g - .5, p.g + 5.4 * u, { seed }); irimoya(e, W - S + 2.4, D * .72 + 2.6, p.g + 5.3 * u, 4) }
      const w1 = S * .94; walls(t, w1, w1, p.g - .5, p.g + 5.8 * u, { seed, win: 3, band: uto ? .55 : .3 }); skirt(t, w1 + 3, w1 + 3, p.g + 5.7 * u, w1 * .76, w1 * .76, p.g + 9 * u, .6); walls(t, w1 * .74, w1 * .74, p.g + 8.6 * u, p.g + 13 * u, { seed: seed + 1, win: 2, band: uto ? .5 : .3 }); skirt(t, w1 * .74 + 2.8, w1 * .74 + 2.8, p.g + 12.9 * u, w1 * .5, w1 * .5, p.g + 16 * u, .55); for (const k of [1, 3]) gable(t, k, 0, w1 / 2 + 1, w1 * .3, p.g + 6 * u, w1 * .3, 3.6 * u); walls(t, w1 * .48, w1 * .48, p.g + 15.6 * u, p.g + 19.6 * u, { seed: seed + 2, win: 3 }); irimoya(t, w1 * .48 + 3, w1 * .48 + 3, p.g + 19.5 * u, 4.6 * u, true); return }
    const wh = palace ? H * .52 : Math.min(H * .62, H > 9 ? 7 : 4.6), yb = p.g - .5, e = p.g + wh
    if (!palace && H > 9.5) { const m = yb + (e - yb) * .52; walls(f, W, D, yb, m, { seed }); skirt(f, W + 2.2, D + 2.2, m - .1, W * .94, D * .88, m + 1.3, .35); walls(f, W * .92, D * .86, m + 1, e + 1.6, { seed: seed + 1 }); irimoya(f, W * .92 + 2.4, D * .86 + 2.4, e + 1.5, Math.min(4.2, D * .42)) }
    else { walls(f, W - (palace ? 2 : 0), D - (palace ? 2 : 0), yb, e, { seed, white: palace && i % 2 === 1, band: palace ? .62 : .3 }); irimoya(f, W + 1.8, D + 1.8, e - .1, Math.min(7, Math.max(1.6, D * .42))) } })
}
/** White-plaster wall with black boards and tiled coping (長塀). */
function longWall(g: ChunkGeo, w: World, pts: number[][], col: Collider, h = 2.4) {
  const lvl = (ax: number, az: number, tx: number, tz: number, d: number, Ln: number) => { let s = 0, n = 0; for (let o = -14; o <= 14; o += 2) { const q = Math.min(Ln, Math.max(0, d + o)); let m = -1e9; for (const e of [-3, -1.5, 0, 1.5, 3]) m = Math.max(m, w.heightAt(ax + tx * q + tz * e, az + tz * q - tx * e)); s += m; n++ } return s / n + .12 } // stands on the upper side of the bank
  for (let i = 0; i < pts.length - 1; i++) { const [ax, az] = pts[i], [bx, bz] = pts[i + 1], Ln = Math.hypot(bx - ax, bz - az), n = Math.max(1, Math.round(Ln / 3)), tx = (bx - ax) / Ln, tz = (bz - az) / Ln, nx = tz, nz = -tx, rot = Math.atan2(nx, nz); for (let k = 0; k < n; k++) { const d = (k + .5) / n * Ln, x = ax + tx * d, z = az + tz * d, y = lvl(ax, az, tx, tz, d, Ln), G = g.at(x, z), hl = Ln / n / 2 + .01; if (y - w.heightAt(x, z) > .05) G.box(x, w.heightAt(x, z) - 1, z, hl, y - w.heightAt(x, z) + 1, .3, rot, STONE, L.stone); G.box(x, y - .6, z, hl, h + .6, .13, rot, WHITE, L.wall); G.box(x, y - .3, z, hl, h * .62 + .3, .17, rot, BLACK, L.wood); const f = (u: number, o: number, v: number): P3 => [x + tx * u + nx * o, y + v, z + tz * u + nz * o]; G.quad(f(hl, .55, h - .05), f(-hl, .55, h - .05), f(-hl, 0, h + .38), f(hl, 0, h + .38), TILE, L.tile); G.quad(f(-hl, -.55, h - .05), f(hl, -.55, h - .05), f(hl, 0, h + .38), f(-hl, 0, h + .38), TILE, L.tile); G.quad(f(-hl, .55, h - .06), f(hl, .55, h - .06), f(hl, -.55, h - .06), f(-hl, -.55, h - .06), WHITE, L.wall); G.rod(f(-hl, 0, h + .42), f(hl, 0, h + .42), .1, RIDGE, L.plain, 5) } col.addSeg({ ax, az, bx, bz, y0: 0, y1: lvl(ax, az, tx, tz, Ln / 2, Ln) + h }) }
}
const WALLS: number[][][] = [
  [[-185.4, 284.7], [32.6, 199.3]], [[-334.3, -172.4], [-342.4, -17.7]], [[28.6, 188.4], [36.5, 193.1], [47.7, 173.9]], [[-300.5, 155], [-295.8, 152.4], [-285.1, 193.9]], [[-284.3, 197.6], [-274.1, 231.6], [-276, 255.1], [-282.7, 259.5]], [[-276.8, 40.9], [-274.4, 85.2]], [[-358.9, 14.5], [-361.2, 100.9]], [[-347.1, 7.5], [-327.2, 7.7]], [[-353.1, 112.2], [-319.5, 111.5]],
]
export function buildCastle(w: World, col: Collider, solid: THREE.Material): THREE.Group {
  const grp = new THREE.Group(); grp.name = 'castle'; const G = new ChunkGeo(), k = new Geo(); keep(k, w, col); const add = (g: Geo) => { const b = g.build(); if (b) { const m = new THREE.Mesh(b, solid); m.castShadow = m.receiveShadow = true; grp.add(m) } }; add(k)
  w.j.buildings.forEach((b, i) => { const name = w.str(b.n), l = b.p[0].l[0]; let x = 0, z = 0; for (let q = 0; q < l.length; q += 4) { x += l[q] / 100; z += l[q + 1] / 100 } x /= l.length / 4; z /= l.length / 4; if (!inCastle(name, x, z, b) || /天守/.test(name)) return; yagura(G.at(x, z), w, b, name, col, i) })
  for (const p of WALLS) longWall(G, w, p, col)
  { // Katō Kiyomasa in bronze: seated in armour on a camp stool, tall eboshi helmet, command baton in his right hand
    const x = -207.5, z = 344.1, y = w.heightAt(x, z), g = G.at(x, z), br: RGB = [.3, .27, .2], dk: RGB = [.2, .19, .15], f = new Frame(g, x, z, .5), Y = y + 3.4, S = 1.32, p = (a: number, v: number, b: number): P3 => f.p(a * S, Y + v * S, b * S)
    g.box(x, y - .2, z, 2.4, 1.2, 2.4, .5, STONE, L.stone); g.box(x, y + 1, z, 1.3, 2.25, 1.3, .5, [.7, .68, .64], L.granite); g.box(x, y + 3.25, z, 1.42, .15, 1.42, .5, [.74, .72, .68], L.granite); { const a = f.p(0, y + 2.1, 1.31), b = f.p(0, 0, 1.31); void b; g.box(a[0], a[1], a[2], .55, .75, .03, .5, dk, L.metal) }
    /** Body part: rings of (height, half width, half depth, shift forward) joined into a smooth skin. */
    const skin = (rs: [number, number, number, number][], ca = 0, c2: RGB = br, tilt = 0, n = 14) => { const R = (i: number, k: number): [P3, P3] => { const [v, hw, hd, sh] = rs[i], q = k / n * 6.2832, A = f.p(Math.sin(q), 0, Math.cos(q)); return [p(ca + Math.sin(q) * hw + tilt * v, v, sh + Math.cos(q) * hd), [A[0] - f.x, .15, A[2] - f.z]] }; for (let i = 0; i + 1 < rs.length; i++) for (let k = 0; k < n; k++) { const [a, na] = R(i, k), [b, nb] = R(i, k + 1), [c3, nc] = R(i + 1, k + 1), [d, nd] = R(i + 1, k); g.quadN([a, b, c3, d], [na, nb, nc, nd], [0, 0, 1, 0, 1, 1, 0, 1], c2, L.metal) } }
    for (const s of [-1, 1]) { g.rod(p(s * .24, .52, -.05), p(s * .42, .56, .42), .19 * S, br, L.metal, 9); g.rod(p(s * .42, .56, .42), p(s * .4, .08, .52), .13 * S, br, L.metal, 9); g.box(...p(s * .41, 0, .6), .13 * S, .1 * S, .24 * S, .5 + s * .2, dk, L.metal); skin([[.3, .02, .02, .5], [.34, .16, .12, .5], [.58, .17, .15, .46], [.66, .02, .02, .46]], s * .42) // thighs, shins, boots, knee guards
      g.rod(p(s * .4, 1.32, 0), p(s * .56, 1, .12), .115 * S, br, L.metal, 8); g.rod(p(s * .56, 1, .12), p(s * .44, .78, .46), .09 * S, br, L.metal, 8); skin([[.98, .25, .2, 0], [1.2, .22, .19, 0], [1.42, .13, .14, 0], [1.47, .01, .01, 0]], s * .44) } // arms under wide shoulder plates
    skin([[.3, .5, .42, .08], [.55, .46, .38, .04], [.72, .33, .26, 0], [.98, .36, .27, 0], [1.25, .4, .26, 0], [1.42, .26, .19, 0], [1.5, .11, .11, 0], [1.56, .1, .1, .01]]); skin([[1.54, .09, .1, .02], [1.62, .125, .14, .03], [1.74, .135, .15, .03], [1.84, .12, .14, .02]]); skin([[1.6, .24, .2, -.05], [1.72, .2, .19, -.03], [1.79, .17, .18, 0]], 0, dk) // skirt, cuirass, neck, head, neck guard
    skin([[1.78, .19, .21, .02], [1.88, .165, .19, .01], [2.1, .14, .17, -.03], [2.42, .115, .145, -.1], [2.62, .085, .11, -.17], [2.7, .02, .03, -.2]], 0, br); { const a = p(0, 1.8, .26); g.box(a[0], a[1], a[2], .17 * S, .035 * S, .08 * S, .5, dk, L.metal, { bottom: true }) } { const a = p(0, 1.57, .16); g.box(a[0], a[1], a[2], .07 * S, .11 * S, .04 * S, .5, dk, L.metal, { bottom: true }) } // helmet with its brim, beard
    g.rod(p(-.46, .7, .5), p(-.6, 1.25, .82), .025 * S, dk, L.metal, 6); skin([[1.2, .03, .03, .82], [1.3, .09, .09, .84], [1.6, .07, .07, .92], [1.72, .01, .01, .94]], -.61, dk); g.rod(p(.36, .62, -.35), p(.62, .5, .45), .035 * S, dk, L.metal, 6); g.box(...p(0, 0, -.08), .42 * S, .42 * S, .36 * S, .5, dk, L.metal); col.addPost({ x, z, r: 2.6, y0: y - 1, y1: y + 6 }) }
  G.into(grp, solid, true); return grp
}
