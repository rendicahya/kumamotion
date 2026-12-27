// Outlines of SAKURA MACHI Kumamoto that its outside (sakura.ts) and inside (mall.ts) share: terrace edges traced from the GSI aerial photo, fitted to the storeys on the mall's own floor maps.
import { Path } from '../core/mathx'
import type { World } from './data'
type P2 = [number, number]
export type Px = [number, number][]
export const RISE = 5.2
/** Photo pixels → world; roofs lean away from the camera, so k shifts a point back by its floor. */
export const W = (p: Px, k = 0): number[] => p.flatMap(([x, y]) => [-455 + (x + 5 * k) * .125, 510 + (y - 5 * k) * .125])
const EDGE: Px[] = [
  [[1380, 365], [1440, 400], [1490, 450], [1512, 500], [1510, 570], [1490, 650], [1462, 730], [1472, 830], [1462, 920], [1432, 1030], [1418, 1110], [1415, 1200], [1395, 1330], [1360, 1430], [1310, 1480]],
  [[1372, 372], [1430, 415], [1468, 465], [1482, 520], [1470, 590], [1436, 670], [1402, 750], [1388, 830], [1368, 920], [1342, 1020], [1330, 1110], [1342, 1210], [1356, 1310], [1338, 1400], [1300, 1470]],
  [[1362, 378], [1412, 430], [1442, 485], [1446, 540], [1424, 610], [1384, 690], [1336, 770], [1314, 850], [1300, 940], [1288, 1040], [1280, 1130], [1294, 1220], [1308, 1320], [1306, 1400], [1290, 1462]],
  [[1350, 385], [1392, 440], [1412, 500], [1402, 560], [1362, 620], [1318, 690], [1292, 760], [1274, 850], [1228, 930], [1168, 985], [1060, 1030], [960, 1038]],
]
export function curve(p: number[], step = 1.6): number[] { // Catmull-Rom through the traced points
  const n = p.length / 2, o: number[] = [], q = (i: number, k: number) => p[Math.max(0, Math.min(n - 1, i)) * 2 + k]
  for (let i = 0; i < n - 1; i++) { const m = Math.max(1, Math.round(Math.hypot(q(i + 1, 0) - q(i, 0), q(i + 1, 1) - q(i, 1)) / step)); for (let j = 0; j < m; j++) { const t = j / m; for (const k of [0, 1]) { const a = q(i - 1, k), b = q(i, k), c = q(i + 1, k), d = q(i + 2, k); o.push(.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t * t * t)) } } }
  o.push(p[n * 2 - 2], p[n * 2 - 1]); return o
}
/** Shifts a clockwise line to its right-hand (inner) side. */
export function inset(p: number[], d: number): number[] { const P = new Path(p), o: number[] = []; for (let i = 0; i < P.n; i++) { const a = P.smoothAt(P.acc[i], 1.5); o.push(p[i * 2] - a[3] * d, p[i * 2 + 1] + a[2] * d) } return o }
/** South-east corner; u metres north along the square, v metres west into the building. */
const O: P2 = [-288.7, 694.7]
export const NORTH: P2 = [.1551, -.9879], IN: P2 = [-.9879, -.1551]
export const M = (u: number, v: number): P2 => [O[0] + u * NORTH[0] + v * IN[0], O[1] + u * NORTH[1] + v * IN[1]]
export const loc = (x: number, z: number): P2 => [(x - O[0]) * NORTH[0] + (z - O[1]) * NORTH[1], (x - O[0]) * IN[0] + (z - O[1]) * IN[1]]
/** v of a line at u; the line runs from north to south. */
const across = (l: number[]) => { const q: P2[] = []; for (let i = 0; i < l.length; i += 2) { const p = loc(l[i], l[i + 1]); if (!q.length || p[0] < q[q.length - 1][0] - .01) q.push(p) } return (u: number) => { if (u >= q[0][0]) return q[0][1]; for (let i = 1; i < q.length; i++) if (u >= q[i][0]) { const a = q[i - 1], b = q[i]; return a[1] + (b[1] - a[1]) * (a[0] - u) / (a[0] - b[0]) } return q[q.length - 1][1] } }
const ss = (a: number, b: number, x: number) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t) }, bump = (a: number, b: number, c: number, d: number) => (u: number) => ss(a, b, u) * (1 - ss(c, d, u))
const raw = EDGE.map((p, i) => curve(W(p, i + 1))), at = raw.map(across), blend = (l: number[], to: (u: number) => number, k: (u: number) => number) => { const o: number[] = []; for (let i = 0; i < l.length; i += 2) { const [u, v] = loc(l[i], l[i + 1]), t = k(u); if (t <= 0) o.push(l[i], l[i + 1]); else o.push(...M(u, v + (to(u) - v) * t)) } return o }
/** In the middle the terrace of the third storey bulges out over the main court while that of the second draws back behind it. */
const mid = bump(50, 58, 88, 96)
export const TERRACE = [blend(raw[0], u => at[1](u) - 1.3, mid), blend(raw[1], at[0], mid), blend(raw[2], at[1], bump(44, 58, 90, 104)), raw[3]]
/** Glass fronts of the four storeys, north to south. */
export const FRONT = [inset(raw[0], 3.4), inset(raw[1], 2.7), inset(TERRACE[2], 2.7), inset(raw[3], 2.7)]
export const front = FRONT.map(across), balcony = across(TERRACE[0])
/** The hall two storeys high behind the main entrance. */
export const COURT: P2 = [57.5, 88.5]
/** How far the shops reach, u from and to on each storey. */
export const REACH: P2[] = [[1, 134], [1, 134], [1, 134], [68, 124]]
export const level = (w: World) => w.heightAt(-262, 640) + .02
/** Pairs of escalators: storey they start on, foot, direction, whether closed below. */
export const RUN = 9, HALF = 1.65
export interface Lift { k: number; at: P2; d: P2; shut: boolean; /** plain stairs */ fix?: boolean }
const r2 = Math.SQRT1_2
/** Outline of the basement (storey -1) */
export const CELLAR = { u: [4.1, 131.2] as P2, v: [1.46, 82.4] as P2 }
export const STAIRS: Lift[] = [{ k: 0, at: [71.7, 15.3], d: [0, 1], shut: false }, { k: 1, at: [69.4, 32], d: [0, 1], shut: true }, { k: 0, at: [20.7, 15.8], d: [r2, r2], shut: true }, { k: 1, at: [35.7, 33.8], d: [0, 1], shut: true }, { k: 0, at: [89.6, 24.2], d: [1, 0], shut: true }, { k: 1, at: [89.6, 24.2], d: [1, 0], shut: false }, { k: 2, at: [89.6, 24.2], d: [1, 0], shut: false },
  // up from the basement: under the escalator of the court, by the south passage, and two to the red platform
  { k: -1, at: [71.7, 15.3], d: [0, 1], shut: true }, { k: -1, at: [16.85, 36.2], d: [0, -1], shut: true }, { k: -1, at: [94.5, 48.75], d: [-1, 0], shut: true }, { k: -1, at: [54.4, 48.75], d: [-1, 0], shut: true, fix: true }]
export const along = (s: Lift, a: number, b: number): P2 => [s.at[0] + s.d[0] * a - s.d[1] * b, s.at[1] + s.d[1] * a + s.d[0] * b]
const slot = (s: Lift): P2[] => [along(s, 1.7, -HALF - .1), along(s, RUN + .1, -HALF - .1), along(s, RUN + .1, HALF + .1), along(s, 1.7, HALF + .1)]
/** What is left open in the floor of storey k. */
export const HOLES: P2[][][] = [[slot(STAIRS[7]), slot(STAIRS[8]), slot(STAIRS[9]), slot(STAIRS[10])], [[[69.5, 17.1], [74.9, 17.1], [74.9, 24.4], [69.5, 24.4]], slot(STAIRS[2]), slot(STAIRS[4])], [[[67.5, 33.5], [78.4, 33.5], [78.4, 61.6], [71.4, 61.6], [71.4, 41.1], [67.5, 41.1]], slot(STAIRS[3]), slot(STAIRS[5])], [slot(STAIRS[6])]]
export const inside = (u: number, v: number, l: P2[]) => { let c = false; for (let i = 0, j = l.length - 1; i < l.length; j = i++) if (l[i][1] > v !== l[j][1] > v && u < (l[j][0] - l[i][0]) * (v - l[i][1]) / (l[j][1] - l[i][1]) + l[i][0]) c = !c; return c }
