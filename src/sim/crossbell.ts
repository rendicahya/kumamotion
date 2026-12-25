// Audible pedestrian signals: which junctions have them, when they sound, and from which kerb.
// Sites and hours: Kumamoto Prefectural Police list of audible pedestrian signals, end of March 2026.
import type { World } from '../world/data'
import type { Signals } from './signals'
export type Bell = 'piyo' | 'piyopiyo' | 'kakko' | 'kakakko'
/** alt: the two kerbs answer each other with different calls. same: both kerbs call together. */
export type Way = 'alt' | 'same'
export const SITES: [x: number, z: number, way: Way, from: number, to: number, name: string][] = [
  [116, 169, 'alt', 7, 22, '熊本市役所前'], [-133, 484, 'same', 8, 20, '花畑町電停'], [-270, 716, 'alt', 8, 20, '辛島公園北西角'], [556, 389, 'alt', 7, 21, '水道町'],
  [113, 563, 'same', 7.5, 21, '銀座通り中央'], [-6, 525, 'alt', 8, 21, '銀座通り中央西'], [-412, 497, 'same', 7.5, 20, '桜橋南'], [-40, 361, 'same', 8, 22, '熊本城・市役所前電停南'],
  [-9, 317, 'alt', 6, 22, '熊本市役所南西角'], [-174, 612, 'alt', 8, 22, '花畑公園南東角'], [-393, 696, 'alt', 7, 21, '桜町バスターミナル南口'],
  [321, 309, 'alt', 7.5, 22, '通町筋'], [276, 289, 'alt', 7.5, 22, '通町筋'], [-215, 366, 'same', 8, 22, '行幸橋南側'], [986, 673, 'alt', 7, 23, '九品寺'], [613, 211, 'alt', 7, 20, '水道町北'],
  [693, -55, 'same', 7, 20, '熊本中央警察署前'], [714, -174, 'same', 7.5, 22, '明午橋通り'], [765, -524, 'same', 7.5, 20, '藤崎宮北'], [829, -776, 'alt', 8, 20, '浄行寺'], [778, 495, 'same', 7.5, 22, '大甲橋東']
]
/** Seconds between calls, and the pause after the light turns green. */
export const BEAT = 1.5, LEAD = .3
export interface Speaker { x: number; y: number; z: number; bell: Bell; turn: 0 | 1 | null }
export interface Crossing { it: number; ph: number; way: Way; from: number; to: number; name: string; speakers: Speaker[] }
interface Strip { mx: number; mz: number; a: number; b: number; n: [number, number]; t: [number, number]; ph: number }
export class CrossBells {
  readonly list: Crossing[] = []; private beat: number[]
  constructor(w: World, private sig: Signals) {
    const J = w.j
    for (const [x, z, way, from, to, name] of SITES) {
      const it = J.inter.findIndex(q => Math.hypot(q.c[0] - x, q.c[1] - z) < 12); if (it < 0) continue; const Q = J.inter[it], strips: Strip[] = []
      for (const c of J.marks.cw) { // the walkway runs across the road, i.e. square to the lane direction t
        const D = Math.hypot(c.c[0] - Q.c[0], c.c[1] - Q.c[1]); if (!c.s || D > Q.r + 14 || J.inter.some((o, i) => i !== it && Math.hypot(o.c[0] - c.c[0], o.c[1] - c.c[1]) - o.r < D - Q.r)) continue
        let ph = -1, best = 1e9; J.signals.forEach((s, i) => { if (s.it !== it || Math.abs(s.t[0] * c.t[0] + s.t[1] * c.t[1]) < .8) return; const p = w.paths[s.e].nearest(c.c[0], c.c[1]).d; if (p < best) { best = p; ph = sig.phaseOf[i] } }); if (ph < 0) continue
        let n: [number, number] = [c.t[1], -c.t[0]]; if (Math.abs(n[0]) > Math.abs(n[1]) ? n[0] < 0 : n[1] < 0) n = [-n[0], -n[1]] // points east or south
        // the two halves of a divided road are one crossing
        const twin = strips.find(s => { const dx = c.c[0] - s.mx, dz = c.c[1] - s.mz, u = dx * s.n[0] + dz * s.n[1]; return s.ph === ph && Math.abs(s.n[0] * n[0] + s.n[1] * n[1]) > .94 && Math.abs(dx * s.t[0] + dz * s.t[1]) < 5 && u - c.w / 2 < s.b + 9 && u + c.w / 2 > s.a - 9 })
        if (twin) { const u = (c.c[0] - twin.mx) * twin.n[0] + (c.c[1] - twin.mz) * twin.n[1]; twin.a = Math.min(twin.a, u - c.w / 2); twin.b = Math.max(twin.b, u + c.w / 2) } else strips.push({ mx: c.c[0], mz: c.c[1], a: -c.w / 2, b: c.w / 2, n, t: c.t, ph })
      }
      // north–south walks get the chick, east–west walks the cuckoo; a skewed junction gives the chick to the phase nearer north–south
      const ns = [0, 1].map(p => { const l = strips.filter(s => s.ph === p); return l.length ? l.reduce((a, s) => a + Math.abs(s.n[1]), 0) / l.length : -1 }), chick = ns[0] < 0 ? (ns[1] > .707 ? 1 : -1) : ns[1] < 0 ? (ns[0] > .707 ? 0 : -1) : ns[0] >= ns[1] ? 0 : 1
      for (const ph of [0, 1]) {
        const speakers: Speaker[] = [], c = ph === chick
        for (const s of strips) if (s.ph === ph) for (const end of [0, 1] as const) {
          let o = end ? s.b - 1 : s.a + 1, x = 0, z = 0, dry = 1e9; const k = end ? .5 : -.5; for (let i = 0; i < 24 && dry > -.9; i++, o += k) { const X = s.mx + s.n[0] * o, Z = s.mz + s.n[1] * o, d = w.carriage(X, Z); if (d < dry) { dry = d; x = X; z = Z } } if (dry > 0) continue // where two staggered halves meet in mid-road there is no kerb, so no post
          const far = c ? s.n[1] > 0 === !!end : s.n[0] > 0 === !!end // south or east kerb
          speakers.push({ x, y: w.groundAt(x, z) + 3.3, z, bell: way === 'same' ? (c ? 'piyo' : 'kakko') : c ? (far ? 'piyopiyo' : 'piyo') : far ? 'kakakko' : 'kakko', turn: way === 'same' ? null : far ? 1 : 0 })
        }
        if (speakers.length) this.list.push({ it, ph, way, from, to, name, speakers })
      }
    }
    this.beat = this.list.map(() => -1)
  }
  /** Calls `play` for every speaker that starts a call in this step. */
  update(hour: number, x: number, z: number, play: (s: Speaker) => void) {
    this.list.forEach((c, i) => {
      const s0 = c.speakers[0], left = this.sig.walkLeft(c.it, c.ph); if (left <= 0 || hour < c.from || hour >= c.to || Math.hypot(s0.x - x, s0.z - z) > 130) { this.beat[i] = -1; return }
      const e = this.sig.walkFor(c.it, c.ph) - LEAD, k = Math.floor(e / BEAT); if (k < 0 || k === this.beat[i]) return
      const late = e - k * BEAT > .25; this.beat[i] = k; if (late || left < .5) return // arriving in the middle of a call: wait for the next one
      for (const s of c.speakers) if (s.turn === null || s.turn === k % 2) play(s)
    })
  }
}
