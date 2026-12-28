// The inside of a low-floor city bus, its doors, panes, destination signs and next-stop display. Same coordinates as the body in coach.ts: +Z ahead, +X the kerb side.
import * as THREE from 'three'
import { SignGeo, signMaterial, type Rect } from '../world/buildings'
import { KUMA, kumaBody } from './coach'
import { stdMat } from './shared'
type C3 = readonly [number, number, number]; type P3 = readonly [number, number, number]
/** kinds of surface: plain, seat cloth, metal, lamp, floor, stop button, IC reader */
const K = { plain: 0, cloth: 1, metal: 2, lamp: 3, floor: 4, bell: 5, reader: 6 } as const
const IW = 1.17, LOW = .36, MID = .55, HIGH = .74, CEIL = 2.62, FRONT = 5.08, BACK = -5.12, STEP = [-.95, -1.25]
/** Height of the floor at z. */
export const floorAt = (z: number) => z > STEP[0] ? LOW : z > STEP[1] ? MID : HIGH
export interface Seat { x: number; y: number; z: number; /** the window is on this side */ side: 1 | -1 }
const seat = (x: number, z: number): Seat => ({ x, y: floorAt(z), z, side: x > 0 ? 1 : -1 })
/** All places to sit, front to back. */
export const SEATS: Seat[] = [seat(.93, 1.95), seat(.93, 1.2), ...[1.95, 1.2, .45, -.3].map(z => seat(-.93, z)), ...[-1.8, -2.6, -3.4].flatMap(z => [.94, .49, -.49, -.94].map(x => seat(x, z))), ...[-.94, -.47, 0, .47, .94].map(x => seat(x, -4.4))]
/** Where one can walk: x0, z0, x1, z1. */
const AISLE = [[-.34, -1.2, .34, 3.5], [-.2, -3.95, .2, -1.1], [-.34, -.4, .92, .62], [.16, 3.4, .92, 4.42]]
export const canStand = (x: number, z: number) => AISLE.some(r => x >= r[0] && z >= r[1] && x <= r[2] && z <= r[3])
/** Just inside the two doors. */
export const DOOR_IN = [.8, .1] as const, DOOR_OUT = [.72, 4.2] as const

const WHITE: C3 = [.74, .75, .73], GREY: C3 = [.34, .35, .36], DARK: C3 = [.05, .052, .056], ORANGE: C3 = [.78, .25, .02], STEEL: C3 = [.6, .61, .62]
class Kit {
  p: number[] = []; n: number[] = []; c: number[] = []; q: number[] = []; k: number[] = []; i: number[] = []
  quad(a: P3, b: P3, c: P3, d: P3, col: C3, kind: number = K.plain) {
    const o = this.p.length / 3, x = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], y = [d[0] - a[0], d[1] - a[1], d[2] - a[2]], n = [x[1] * y[2] - x[2] * y[1], x[2] * y[0] - x[0] * y[2], x[0] * y[1] - x[1] * y[0]], l = Math.hypot(...n) || 1, X = Math.hypot(...x), Y = Math.hypot(...y)
    for (const v of [a, b, c, d]) { this.p.push(...v); this.n.push(n[0] / l, n[1] / l, n[2] / l); this.c.push(...col); this.k.push(kind) } this.q.push(0, 0, X, 0, X, Y, 0, Y); this.i.push(o, o + 1, o + 2, o, o + 2, o + 3)
  }
  box(x: number, y: number, z: number, hx: number, hy: number, hz: number, col: C3, kind: number = K.plain) {
    const v = (a: number, b: number, c: number): P3 => [x + a * hx, y + b * hy, z + c * hz]
    this.quad(v(-1, -1, 1), v(1, -1, 1), v(1, 1, 1), v(-1, 1, 1), col, kind); this.quad(v(1, -1, -1), v(-1, -1, -1), v(-1, 1, -1), v(1, 1, -1), col, kind); this.quad(v(1, -1, 1), v(1, -1, -1), v(1, 1, -1), v(1, 1, 1), col, kind); this.quad(v(-1, -1, -1), v(-1, -1, 1), v(-1, 1, 1), v(-1, 1, -1), col, kind); this.quad(v(-1, 1, 1), v(1, 1, 1), v(1, 1, -1), v(-1, 1, -1), col, kind); this.quad(v(-1, -1, -1), v(1, -1, -1), v(1, -1, 1), v(-1, -1, 1), col, kind)
  }
  rod(a: P3, b: P3, r: number, col: C3, kind: number = K.metal, seg = 7) {
    const d = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]), L = d.length(); d.divideScalar(L); const s = new THREE.Vector3(Math.abs(d.y) > .9 ? 1 : 0, Math.abs(d.y) > .9 ? 0 : 1, 0).cross(d).normalize(), t = d.clone().cross(s), o = this.p.length / 3
    for (let i = 0; i <= seg; i++) { const w = i / seg * 6.2832, c = Math.cos(w), e = Math.sin(w), n = [s.x * c + t.x * e, s.y * c + t.y * e, s.z * c + t.z * e]; for (const v of [a, b]) { this.p.push(v[0] + n[0] * r, v[1] + n[1] * r, v[2] + n[2] * r); this.n.push(...n); this.c.push(...col); this.k.push(kind); this.q.push(0, 0) } if (i < seg) { const j = o + i * 2; this.i.push(j, j + 2, j + 3, j, j + 3, j + 1) } }
  }
  build() { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(this.p), 3)); g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(this.n), 3)); g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(this.c), 3)); g.setAttribute('aQ', new THREE.BufferAttribute(new Float32Array(this.q), 2)); g.setAttribute('aK', new THREE.BufferAttribute(new Float32Array(this.k), 1)); g.setIndex(this.i); g.computeBoundingSphere(); return g }
}
type Span = [number, number]
/** A side wall with openings; s = 1 for the kerb side. */
function side(g: Kit, s: 1 | -1) {
  const X = s * IW, O = s * (KUMA.W / 2 - .01), wall = (z0: number, z1: number, y0: number, y1: number, c: C3) => { const a: P3 = [X, y0, z0], b: P3 = [X, y0, z1], d: P3 = [X, y1, z1], e: P3 = [X, y1, z0]; if (s > 0) g.quad(a, b, d, e, c); else g.quad(b, a, e, d, c) }
  const doors: Span[] = s > 0 ? KUMA.doors : [], win: Span[] = [...KUMA.win, ...(s < 0 ? [KUMA.cab] : [])], hit = (l: Span[], z: number) => l.some(q => z > q[0] && z < q[1]), Z = [...new Set([BACK, FRONT, ...win.flat(), ...doors.flat(), STEP[0]])].sort((a, b) => a - b)
  for (let i = 0; i + 1 < Z.length; i++) { const a = Z[i], b = Z[i + 1], m = (a + b) / 2, door = hit(doors, m); if (!door) { wall(a, b, LOW, 1.12, GREY); wall(a, b, 1.12, 1.38, WHITE); if (!hit(win, m)) wall(a, b, 1.38, 2.42, a > 3.5 ? DARK : WHITE) } if (!door) wall(a, b, 2.42, 2.45, DARK) }
  // the reveals of windows and doors
  const reveal = (z0: number, z1: number, y0: number, y1: number, c: C3) => { const q = (a: P3, b: P3, d: P3, e: P3) => s > 0 ? g.quad(b, a, e, d, c) : g.quad(a, b, d, e, c); q([X, y0, z1], [X, y0, z0], [O, y0, z0], [O, y0, z1]); q([X, y1, z0], [X, y1, z1], [O, y1, z1], [O, y1, z0]); q([X, y0, z0], [X, y1, z0], [O, y1, z0], [O, y0, z0]); q([X, y1, z1], [X, y0, z1], [O, y0, z1], [O, y1, z1]) }
  for (const [a, b] of win) if (!doors.some(d => a >= d[0] - .01 && b <= d[1] + .01)) { const cut = doors.find(d => d[0] < b && d[1] > a); reveal(cut && cut[0] <= a ? cut[1] : a, cut && cut[1] >= b ? cut[0] : b, 1.38, 2.42, DARK) } for (const [a, b] of doors) reveal(a, b, .34, CEIL, DARK)
  // sloping panel for notices above the windows, then the air duct
  const T: P3[] = [[X, 2.42, 0], [s * 1.0, 2.6, 0]], slope = (z0: number, z1: number, c: C3) => { const [p, q] = T; if (s > 0) g.quad([p[0], p[1], z0], [p[0], p[1], z1], [q[0], q[1], z1], [q[0], q[1], z0], c); else g.quad([p[0], p[1], z1], [p[0], p[1], z0], [q[0], q[1], z0], [q[0], q[1], z1], c) }; slope(BACK, FRONT, WHITE)
  for (let z = -4.4; z < 3; z += 1.32) { g.box(s * .84, CEIL - .012, z, .09, .012, .16, DARK); g.box(s * .84, CEIL - .02, z, .03, .014, .1, STEEL) }
}
function strap(g: Kit, x: number, z: number, y: number) { g.box(x, y - .07, z, .013, .07, .018, [.7, .7, .68]); const N = 14, r = .048, c = y - .19; for (let i = 0; i < N; i++) { const a = i / N * 6.2832, b = (i + 1) / N * 6.2832; g.rod([x + Math.sin(a) * r, c + Math.cos(a) * r, z], [x + Math.sin(b) * r, c + Math.cos(b) * r, z], .0085, [.82, .82, .78], K.plain, 5) } }
function button(g: Kit, x: number, y: number, z: number, nx: number, nz: number) { const hx = nx ? .014 : .036, hz = nz ? .014 : .036; g.box(x + nx * .014, y, z + nz * .014, hx, .062, hz, [.72, .5, .04]); g.box(x + nx * .03, y - .014, z + nz * .03, nx ? .008 : .022, .024, nz ? .008 : .022, [.75, .05, .03], K.bell) }
function interior(): THREE.BufferGeometry {
  const g = new Kit(), F: C3 = [.3, .31, .32]; side(g, 1); side(g, -1)
  // floor with its two steps up to the rear
  const flat = (z0: number, z1: number, y: number) => g.quad([-IW, y, z1], [IW, y, z1], [IW, y, z0], [-IW, y, z0], F, K.floor); flat(STEP[0], FRONT, LOW); flat(STEP[1], STEP[0], MID); flat(BACK, STEP[1], HIGH); for (const [z, a, b] of [[STEP[0], LOW, MID], [STEP[1], MID, HIGH]]) { g.quad([-IW, a, z], [IW, a, z], [IW, b, z], [-IW, b, z], GREY); g.box(0, b + .002, z - .025, .5, .004, .025, [.8, .55, .04]) }
  for (const [a, b] of KUMA.doors) g.box(IW - .05, LOW + .003, (a + b) / 2, .05, .004, (b - a) / 2, [.8, .55, .04])
  g.quad([-1.0, 2.6, BACK], [1.0, 2.6, BACK], [1.0, 2.6, FRONT], [-1.0, 2.6, FRONT], [.8, .8, .78]); for (const s of [1, -1]) for (let z = -4.6; z < 3; z += 1.36) g.box(s * .52, 2.592, z + .6, .05, .012, .6, [1, .98, .94], K.lamp)
  // both ends
  g.quad([-IW, HIGH, BACK], [IW, HIGH, BACK], [IW, 1.38, BACK], [-IW, 1.38, BACK], GREY); g.quad([-IW, 2.42, BACK], [IW, 2.42, BACK], [IW, 2.62, BACK], [-IW, 2.62, BACK], WHITE); for (const s of [1, -1]) g.box(s * 1.09, 1.9, BACK, .09, .52, .03, WHITE)
  g.quad([IW, LOW, FRONT], [-IW, LOW, FRONT], [-IW, 1.24, FRONT], [IW, 1.24, FRONT], DARK); g.box(-.42, 1.1, 4.92, .74, .13, .17, DARK); g.box(-.55, 1.26, 4.94, .3, .05, .1, DARK); g.box(-.55, 1.27, 4.835, .2, .045, .006, [.03, .05, .06], K.reader); g.box(0, 2.56, 4.98, 1.1, .05, .1, DARK)
  for (const x of [-.72, .3]) { g.rod([x, 2.52, 4.95], [x, 2.3, 4.86], .008, DARK); g.box(x, 2.22, 4.86, .13, .08, .012, DARK) }
  // driver's place
  g.box(-.6, .62, 3.85, .24, .26, .22, DARK); g.box(-.6, .93, 3.88, .24, .05, .24, [.04, .06, .16], K.cloth); g.box(-.6, 1.32, 3.62, .23, .36, .05, [.04, .06, .16], K.cloth); { const c: P3 = [-.6, 1.2, 4.5], N = 18, r = .225, T = .5, P = (a: number): P3 => [c[0] + Math.cos(a) * r, c[1] + Math.sin(a) * r * Math.sin(T), c[2] + Math.sin(a) * r * Math.cos(T)]; for (let i = 0; i < N; i++) g.rod(P(i / N * 6.2832), P((i + 1) / N * 6.2832), .015, DARK, K.plain, 5); for (const a of [.5, 2.64, 4.71]) g.rod(c, P(a), .012, DARK, K.plain, 5); g.rod(c, [-.6, .8, 4.75], .035, DARK, K.plain) }
  g.box(-.78, .95, 3.44, .39, .6, .02, GREY); g.rod([-.38, LOW, 3.44], [-.38, 2.6, 3.44], .017, ORANGE); g.rod([-1.15, 1.6, 3.44], [-.38, 1.6, 3.44], .014, STEEL); g.box(-.78, 2.16, 3.44, .39, .42, .006, [.6, .62, .62])
  // fare box with its card reader, handrail to the door
  g.box(-.1, .72, 4.2, .12, .37, .15, [.42, .44, .46]); g.box(-.1, 1.13, 4.2, .13, .045, .17, [.62, .64, .65]); g.box(-.1, 1.18, 4.14, .08, .012, .05, DARK); g.box(-.06, 1.22, 4.3, .07, .055, .035, DARK); g.box(-.06, 1.24, 4.262, .05, .032, .004, [.05, .3, .8], K.reader)
  g.rod([.14, LOW, 3.62], [.14, 1.28, 3.62], .016, ORANGE); g.rod([1.1, .75, 3.68], [1.1, 1.95, 3.68], .016, ORANGE); g.rod([1.1, .75, 4.77], [1.1, 1.95, 4.77], .016, ORANGE)
  // wheel boxes
  for (const s of [1, -1]) { g.box(s * .99, .7, 3.05, .18, .35, .63, GREY); g.box(s * .99, 1.055, 3.05, .185, .012, .635, STEEL, K.metal); g.box(s * 1.02, .93, -2.55, .15, .2, .62, GREY) }
  // ticket machine and reader at the middle door
  g.box(1.09, 1.3, .84, .07, .2, .065, [.75, .3, .03]); g.box(1.015, 1.33, .84, .006, .05, .035, DARK); g.box(1.06, 1.62, .84, .09, .06, .055, DARK); g.box(.965, 1.62, .84, .005, .036, .036, [.05, .3, .8], K.reader)
  // seats
  const B: C3 = [.035, .1, .36], shell: C3 = [.22, .23, .25]
  for (const s of SEATS) { const { x, y, z } = s, w = .205, last = z < -4; g.box(x, y + .37, z, w, .055, .215, B, K.cloth); g.box(x, y + .3, z - .01, w - .01, .02, .2, shell); g.box(x, y + .76, z - .215, w - .005, .32, .035, B, K.cloth); if (!last) g.box(x, y + .74, z - .262, w, .34, .012, shell); g.box(x, y + 1.03, z - .218, .13, .06, .038, [.8, .8, .78]); if (!last) { g.box(x, y + .14, z - .02, .03, .14, .16, shell); const e = x - s.side * (w - .02); g.rod([e, y + .95, z - .235], [e, y + 1.12, z - .235], .014, ORANGE); g.rod([e, y + 1.12, z - .235], [e - s.side * -.12, y + 1.12, z - .235], .014, ORANGE) } }
  g.box(0, HIGH + .15, -4.3, IW, .16, .02, GREY); g.box(0, 1.27, -4.88, IW, .06, .24, GREY)
  // poles, rails and straps
  const pole = (x: number, z: number) => { g.rod([x, floorAt(z), z], [x, 2.6, z], .017, ORANGE); button(g, x + (x > 0 ? -.012 : .012), 1.5, z, x > 0 ? -1 : 1, 0) }; for (const [x, z] of [[.62, 1.56], [-.62, 1.56], [-.62, .1], [.62, .86], [.62, -.66], [-.3, -1.32], [.3, -2.18], [-.3, -2.98], [.3, -3.78]]) pole(x, z)
  for (const s of [1, -1]) { g.rod([s * .46, 2.28, -4.0], [s * .46, 2.28, 3.2], .015, STEEL); for (const z of [-4, -2.6, -1.2, .2, 1.7, 3.2]) g.rod([s * .46, 2.28, z], [s * .46, 2.6, z], .012, STEEL); for (let z = -1; z < 3.1; z += .34) strap(g, s * .46, z, 2.27) ; for (const w of KUMA.win) { const z = w[0] - .05; if (!(s > 0 && z > -.7 && z < .9)) button(g, s * IW, 1.62, z, -s, 0) } }
  return g.build()
}
/** One leaf of a door, hinged at z = 0 and reaching to z = d; its panes are left open. */
function leaf(d: number): [THREE.BufferGeometry, THREE.BufferGeometry] { const g = new Kit(), p = new Kit(), s = Math.sign(d), L = Math.abs(d) - .012, z = (a: number) => s * a, bar = (y0: number, y1: number, a: number, b: number) => g.box(0, (y0 + y1) / 2, z((a + b) / 2), .017, (y1 - y0) / 2, (b - a) / 2, DARK); bar(.36, 2.58, .004, .06); bar(.36, 2.58, L - .05, L); bar(.36, .5, .06, L - .05); bar(1.28, 1.34, .06, L - .05); bar(2.48, 2.58, .06, L - .05); g.rod([-.05, .9, z(L - .09)], [-.05, 1.7, z(L - .09)], .012, ORANGE); for (const [a, b] of [[.5, 1.28], [1.34, 2.48]]) p.quad([.0, a, z(.06)], [0, a, z(L - .05)], [0, b, z(L - .05)], [0, b, z(.06)], [.05, .05, .055]); return [g.build(), p.build()] }

// ---- lettering, drawn here
const FONT = '"Yu Gothic","Hiragino Kaku Gothic ProN","Noto Sans JP","Meiryo",sans-serif'
const sheet = (w: number, h: number): [CanvasRenderingContext2D, THREE.CanvasTexture] => { const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d')!, t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; t.flipY = false; g.textBaseline = 'middle'; return [g, t] }
function text(g: CanvasRenderingContext2D, s: string, x: number, y: number, px: number, max: number, col: string, al: CanvasTextAlign = 'center', weight = 700) { g.font = `${weight} ${px}px ${FONT}`; g.textAlign = al; g.fillStyle = col; g.fillText(s, x, y, max) }
const PLATE: Record<string, Rect> = { button: [0, 0, 256, 128], silver: [256, 0, 256, 128], ticket: [512, 0, 128, 256], ic: [640, 0, 128, 128], kuma: [0, 128, 384, 96], kumaS: [0, 224, 256, 64], emblem: [768, 0, 128, 128], out: [896, 0, 128, 64], in: [896, 64, 128, 64], plate: [384, 128, 128, 64], hold: [0, 288, 512, 128], safe: [512, 288, 512, 128], pass: [0, 416, 512, 96], ad1: [512, 416, 256, 96], ad2: [768, 416, 256, 96], warn: [640, 128, 256, 128] }
function plates(): THREE.CanvasTexture {
  const [g, t] = sheet(1024, 512), box = (k: string, bg: string, edge = '') => { const [x, y, w, h] = PLATE[k]; g.fillStyle = bg; g.fillRect(x, y, w, h); if (edge) { g.strokeStyle = edge; g.lineWidth = 5; g.strokeRect(x + 4, y + 4, w - 8, h - 8) } return [x + w / 2, y + h / 2, w, h] }
  { const [x, y] = box('button', '#fff'); text(g, 'お降りの方は', x, y - 30, 30, 236, '#222'); text(g, 'このボタンを押してください', x, y + 8, 22, 240, '#222'); text(g, 'STOP BUTTON', x, y + 40, 18, 220, '#a22') } { const [x, y] = box('silver', '#1c67a8'); text(g, '優先席', x, y - 18, 50, 230, '#fff'); text(g, 'Priority Seat', x, y + 32, 24, 230, '#fff') }
  { const [x, y] = box('ticket', '#f4a61c', '#333'); text(g, '整理券', x, y - 60, 36, 112, '#111'); text(g, 'お取り', x, y, 26, 112, '#111'); text(g, 'ください', x, y + 32, 26, 112, '#111'); text(g, '▼', x, y + 82, 34, 90, '#b00') } { const [x, y] = box('ic', '#0d4d9b'); text(g, 'IC', x, y - 18, 50, 110, '#fff'); text(g, 'タッチ', x, y + 32, 28, 110, '#fff') }
  { const [x, y] = box('kuma', '#c8141c'); text(g, 'KUMADEN', x, y, 62, 350, '#fff', 'center', 900) } { const [x, y] = box('kumaS', '#fbfbfa'); text(g, 'KUMADEN', x, y, 44, 236, '#141f4e', 'center', 900) } { const [x, y] = box('plate', '#1d6b3c'); text(g, 'E 2', x, y, 42, 110, '#fff') }
  { const [x, y] = box('emblem', '#fbfbfa'); g.fillStyle = '#c8141c'; g.beginPath(); g.arc(x, y, 56, 0, 6.3); g.fill(); g.strokeStyle = '#fff'; g.lineWidth = 9; g.beginPath(); g.arc(x, y, 38, 0, 6.3); g.stroke(); text(g, '電', x, y + 2, 44, 60, '#fff', 'center', 900) }
  { const [x, y] = box('out', '#c8141c'); text(g, '出口', x, y, 44, 110, '#fff') } { const [x, y] = box('in', '#16803c'); text(g, '入口', x, y, 44, 110, '#fff') } { const [x, y] = box('hold', '#fff', '#c8141c'); text(g, 'バスが止まるまで', x, y - 24, 40, 480, '#111'); text(g, '席をお立ちにならないでください', x, y + 24, 30, 480, '#c8141c') }
  { const [x, y] = box('safe', '#fdf3c8'); text(g, '車内事故防止にご協力ください', x, y - 20, 32, 480, '#123a78'); text(g, 'つり革・手すりをお持ちください', x, y + 26, 28, 480, '#333') } { const [x, y] = box('pass', '#e8f1fa', '#141f4e'); text(g, '中乗り・前降り　運賃は降りるときに', x, y, 28, 480, '#141f4e') }
  { const [x, y] = box('ad1', '#1e6a52'); text(g, '熊本の水、', x, y - 20, 30, 230, '#fff'); text(g, '地下から生まれる。', x, y + 20, 24, 230, '#fff') } { const [x, y] = box('ad2', '#7a2536'); text(g, 'お城まで、歩こう。', x, y - 10, 26, 230, '#fff'); text(g, 'KUMAMOTO', x, y + 26, 18, 200, '#f6d9a0') } { const [x, y] = box('warn', '#ffd21c'); text(g, 'ドア付近', x, y - 26, 38, 230, '#111'); text(g, '立入禁止', x, y + 24, 44, 230, '#c8141c') }
  t.needsUpdate = true; return t
}
function lettering(): THREE.BufferGeometry {
  const g = new SignGeo(1024, 512), W = KUMA.W / 2 + .006, r = (x: number, y: number, z: number, w: number, h: number, nx: number, nz: number, k: string, glow = 0) => g.rect(x, y, z, w, h, nx, nz, PLATE[k], glow)
  // outside
  for (const s of [1, -1]) r(s * (W - .02), 2.64, -3.3, 1.3, .3, s, 0, 'kuma', .15); r(W, 1.31, 4.86, .22, .055, 1, 0, 'kumaS'); r(0, 1.05, 5.36, .3, .3, 0, 1, 'emblem'); r(.76, 1.09, 5.33, .34, .06, 0, 1, 'kumaS'); r(0, .55, 5.375, .4, .18, 0, 1, 'plate'); r(-.05, .85, -5.275, .4, .18, 0, -1, 'plate'); r(W, 1.3, 3.63, .16, .09, 1, 0, 'out'); r(W, 1.3, .83, .15, .085, 1, 0, 'in')
  // inside: above the windows, on the wall behind the driver, beside the doors
  const slope = (s: number, z: number, w: number, k: string) => { const a = [s * 1.155, 2.436], b = [s * 1.012, 2.585], q = (z: number, p: number[]) => [p[0], p[1], z]; g.quad(q(z - s * w / 2, a), q(z + s * w / 2, a), q(z + s * w / 2, b), q(z - s * w / 2, b), PLATE[k], .1) }
  for (const s of [1, -1]) ['hold', 'ad1', 'safe', 'ad2', 'pass', 'ad1', 'hold'].forEach((k, i) => slope(s, 2.7 - i * 1.15 - (s > 0 ? 0 : .3), /ad/.test(k) ? .5 : .78, s > 0 || !/ad/.test(k) ? k : k === 'ad1' ? 'ad2' : 'ad1'))
  r(-.78, 1.36, 3.416, .5, .125, 0, -1, 'hold'); r(-.78, 1.16, 3.416, .36, .18, 0, -1, 'safe'); r(-IW + .005, 1.25, 1.2, .3, .15, 1, 0, 'silver'); r(-IW + .005, 1.25, 1.95, .3, .15, 1, 0, 'silver'); r(1.016, 1.2, .84, .1, .2, -1, 0, 'ticket'); r(1.0, 1.74, .84, .1, .1, -1, 0, 'ic', .3); r(-.1, .86, 4.045, .16, .16, 0, -1, 'ic', .3); r(IW - .004, 1.25, 3.62, .11, .055, -1, 0, 'out')
  for (const s of [1, -1]) for (const w of KUMA.win) { const z = w[0] - .05; if (!(s > 0 && z > -.7 && z < .9)) r(s * (IW - .004), 1.77, z, .085, .05, -s, 0, 'button') }
  return g.build()!
}
/** The three orange destination signs, one row for each direction. */
function destinations(): THREE.CanvasTexture {
  const [g, t] = sheet(1024, 256); g.fillStyle = '#060504'; g.fillRect(0, 0, 1024, 256); const A = '#ff9a1f'
  ;[['光の森駅', '市役所前・子飼・竜田口駅前'], ['桜町バスターミナル', '子飼・水道町・市役所前']].forEach(([to, via], i) => { const y = i * 128 + 64; text(g, 'E2-2', 62, y, 50, 104, A, 'center', 900); text(g, to, 330, y, 74, 390, A, 'center', 900); text(g, 'E2-2', 610, y, 40, 84, A, 'center', 900); text(g, to, 840, y - 26, 48, 350, A, 'center', 900); text(g, via, 840, y + 30, 30, 350, A) })
  g.fillStyle = 'rgba(0,0,0,.42)'; for (let x = 0; x < 1024; x += 4) g.fillRect(x, 0, 1, 256); for (let y = 0; y < 256; y += 4) g.fillRect(0, y, 1024, 1); t.needsUpdate = true; return t
}
function ledGeo(dir: number): THREE.BufferGeometry { const g = new SignGeo(1024, 256), y = dir * 128; g.rect(0, 2.78, 5.335, 1.72, .32, 0, 1, [4, y + 4, 540, 120], 1); g.rect(KUMA.W / 2 + .012, 1.98, 1.35, .98, .3, 1, 0, [560, y + 4, 460, 120], 1); g.rect(0, 2.66, -5.24, 1.4, .27, 0, -1, [4, y + 4, 540, 120], 1); return g.build()! }

/** What the display above the driver shows. */
export interface Board { now: [string, string] | null; next: [string, string][]; bell: boolean; halt: boolean; clock: string }
interface Parts { inner: THREE.BufferGeometry; solid: THREE.Material; glass: THREE.BufferGeometry; pane: THREE.Material; text: THREE.BufferGeometry; label: THREE.Material; led: THREE.BufferGeometry[]; ledMat: THREE.Material; leaves: [THREE.BufferGeometry, THREE.BufferGeometry][]; show: THREE.BufferGeometry; showMat: THREE.Material }
let kit: Parts | null = null, board: CanvasRenderingContext2D, boardT: THREE.CanvasTexture, shown = ''; const uBell = { value: 0 }
const led = (map: THREE.Texture, key: string, day: number) => stdMat({ map, roughness: .35 }, { key, wet: 0, snow: 0, lamp: 0, emissive: `totalEmissiveRadiance+=diffuseColor.rgb*mix(${day.toFixed(2)},1.15,uNight);` })
function parts(): Parts {
  if (kit) return kit; const solid = stdMat({ vertexColors: true, roughness: .6 }, { key: 'cabin', wet: 0, snow: 0, lamp: .3, uniforms: { uBell }, vPars: 'attribute float aK; attribute vec2 aQ; varying float vK; varying vec2 vQ;', vBegin: 'vK=aK; vQ=aQ;', fPars: 'varying float vK; varying vec2 vQ; uniform float uBell; float cR,cM; vec3 cE;', color: /* glsl */`cR=.55; cM=0.; cE=vec3(0.); { int k=int(vK+.5); float far=smoothstep(3.,9.,distance(vWP,cameraPosition));
 if(k==1){ cR=.95; vec2 q=vQ*vec2(17.,17.), f=fract(q); float t=step(f.y,1.-abs(f.x*2.-1.)), h=h21(floor(q)+floor(vK)); vec3 a=diffuseColor.rgb; diffuseColor.rgb=mix(mix(a*.42,mix(a*1.5,vec3(.12,.34,.62),step(.62,h)),t*(.35+.65*h)),a*.85,far)*(.86+.28*vn(vQ*90.)*(1.-far)); }
 if(k==2){ cR=.3; cM=.35; } if(k==3) cE=vec3(1.,.97,.9)*(.55+2.1*uNight); if(k==4){ cR=.5; diffuseColor.rgb*=.8+.34*step(.8,vn(vQ*70.))*(1.-far)+.12*vn(vQ*6.); }
 if(k==5) cE=vec3(1.,.1,.03)*uBell*2.2; if(k==6) cE=diffuseColor.rgb*(.7+.9*uNight); }`, rough: 'roughnessFactor=cR;', normal: 'metalnessFactor=cM;', emissive: 'totalEmissiveRadiance+=cE;' })
  const pane = stdMat({ color: 0x0a0d0e, roughness: .05, transparent: true, opacity: .2, side: THREE.DoubleSide, depthWrite: false, envMapIntensity: 1.3 }, { key: 'cabinglass', wet: 0, snow: 0 }), label = signMaterial(plates()), raw = kumaBody('glass'), glass = new THREE.BufferGeometry(); glass.setAttribute('position', new THREE.BufferAttribute(new Float32Array(raw.p), 3)); glass.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(raw.n), 3)); glass.setIndex(raw.i); glass.computeBoundingSphere()
  ;[board, boardT] = sheet(768, 192); const sg = new SignGeo(768, 192); sg.rect(.14, 2.33, 3.3, 1.2, .3, 0, -1, [0, 0, 768, 192], 1); const leaves = [.5, -.5, .65, -.65].map(d => leaf(d))
  return kit = { inner: interior(), solid, glass, pane, text: lettering(), label, led: [ledGeo(0), ledGeo(1)], ledMat: led(destinations(), 'busled', .8), leaves, show: sg.build()!, showMat: led(boardT, 'busled', .5) }
}
/** Redraws the display when something on it has changed. */
export function showBoard(b: Board) {
  uBell.value = b.bell ? 1 : 0; const k = JSON.stringify(b); if (k === shown || !kit) return; shown = k; const g = board; g.fillStyle = '#f4f7fa'; g.fillRect(0, 0, 768, 192); g.fillStyle = '#14265e'; g.fillRect(0, 0, 768, 40); text(g, b.halt ? 'ただいまの停留所　This stop' : 'つぎは　Next stop', 16, 21, 24, 480, '#fff', 'left'); text(g, b.clock, 752, 21, 26, 120, '#fff', 'right')
  if (b.now) { text(g, b.now[0], b.bell ? 288 : 384, 80, 56, b.bell ? 540 : 740, '#111', 'center', 900); text(g, b.now[1], b.bell ? 288 : 384, 124, 25, b.bell ? 540 : 740, '#33415c') } if (b.bell) { g.fillStyle = '#d01818'; g.fillRect(580, 50, 176, 86); text(g, 'とまります', 668, 82, 32, 160, '#fff', 'center', 900); text(g, 'STOPPING', 668, 116, 18, 150, '#fff') }
  g.fillStyle = '#dde5ef'; g.fillRect(0, 146, 768, 46); text(g, b.next.length ? b.next.map(n => n[0]).join('　▶　') : '終点　Last stop', 16, 170, 24, 736, '#14265e', 'left'); boardT.needsUpdate = true
}
const UP = new THREE.Vector3(0, 1, 0)
/** Everything of one bus that the fleet does not draw. */
export class Cabin {
  readonly group = new THREE.Group(); private led: THREE.Mesh; private hinge: { o: THREE.Group; turn: number; mid: boolean }[] = []; private show: THREE.Mesh
  constructor() {
    const k = parts(), add = (g: THREE.BufferGeometry, m: THREE.Material, cast = false, to: THREE.Object3D = this.group) => { const o = new THREE.Mesh(g, m); o.receiveShadow = true; o.castShadow = cast; to.add(o); return o }
    add(k.inner, k.solid, true); add(k.text, k.label); this.led = add(k.led[0], k.ledMat); this.show = add(k.show, k.showMat); add(k.glass, k.pane).renderOrder = 4
    k.leaves.forEach(([f, p], i) => { const mid = i > 1, [a, b] = KUMA.doors[mid ? 1 : 0], o = new THREE.Group(); o.position.set(KUMA.W / 2 - .035, 0, i % 2 ? b : a); add(f, k.solid, true, o); add(p, k.pane, false, o).renderOrder = 4; this.group.add(o); this.hinge.push({ o, turn: i % 2 ? 1 : -1, mid }) })
  }
  pose(pos: THREE.Vector3, quat: THREE.Quaternion, dir: number, open: number, near: boolean) { this.group.position.copy(pos); this.group.quaternion.copy(quat); const g = kit!.led[dir]; if (this.led.geometry !== g) this.led.geometry = g; for (const h of this.hinge) h.o.quaternion.setFromAxisAngle(UP, h.turn * open * 1.5); this.show.visible = near }
}
