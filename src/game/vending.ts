// Vending machines: the can drops into the tray, is taken out, opened and drunk, through one's own eyes as well as seen from behind.
import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { t } from '../core/i18n'
import { clamp, dampAngle } from '../core/mathx'
import { season } from '../core/season'
import { SIP, sipAt, type Crowd } from '../gfx/crowd'
import { stdMat } from '../gfx/shared'
import type { World } from '../world/data'
import type { Player } from './player'
export interface Drink { ja: string; name: [string, string]; /** can and band */ c: [string, string]; ink: string; hot?: boolean }
export const DRINKS: Drink[] = [
  { ja: '緑茶', name: ['Teh hijau dingin', 'Cold green tea'], c: ['#2f7d43', '#dfe8c4'], ink: '#1d4a28' }, { ja: '麦茶', name: ['Teh barli dingin', 'Cold barley tea'], c: ['#b8792d', '#f3e3bd'], ink: '#5a3410' },
  { ja: 'みかん', name: ['Jus jeruk mikan', 'Mikan orange juice'], c: ['#ee8a1d', '#fff3d6'], ink: '#c4520c' }, { ja: 'サイダー', name: ['Soda manis', 'Fizzy cider'], c: ['#2f86cf', '#f4f8fb'], ink: '#1c5596' },
  { ja: 'メロン', name: ['Soda melon', 'Melon soda'], c: ['#4fb95a', '#f5fbe9'], ink: '#23803a' }, { ja: '珈琲', name: ['Kopi susu dingin', 'Iced milk coffee'], c: ['#5b3a24', '#e6cfa6'], ink: '#43260f' },
  { ja: '珈琲', name: ['Kopi hangat', 'Hot coffee'], c: ['#231a17', '#c79a4b'], ink: '#231a17', hot: true }, { ja: 'コーン', name: ['Sup jagung hangat', 'Hot corn soup'], c: ['#f0c02e', '#fff8dc'], ink: '#b5540f', hot: true },
]
/** What the machines sell now: warm cans only in the cold half of the year. */
export const onSale = (cold: boolean) => DRINKS.filter(d => !d.hot || cold)
/** The machine right in front of x, z, or null: those behind it or beside it cannot reach its buttons. */
export function machineAt(l: readonly number[][], x: number, z: number): number[] | null { let b: number[] | null = null, bd = 1.7; for (const q of l) { const dx = x - q[0], dz = z - q[1]; if (Math.abs(dx) > 1.7 || Math.abs(dz) > 1.7 || dx * Math.sin(q[2]) + dz * Math.cos(q[2]) < .3) continue; const d = Math.hypot(dx, dz); if (d < bd) { b = q; bd = d } } return b }
/** Seconds from the button to the can in the tray, and to the hand that takes it out. */
export const DROP = .75, TAKE = 1.3
const R = .033, H = .115
export class Vending {
  readonly group = new THREE.Group(); private hand: THREE.Mesh; private t = -1; private at: number[] = []; private drink = DRINKS[0]; private cv = document.createElement('canvas'); private tex: THREE.CanvasTexture; private last = -1; private y = 0
  constructor(private w: World, private p: Player, private crowd: Crowd, private sfx: (n: string, x: number, y: number, z: number, v: number) => void, private said: (d: Drink) => void) {
    this.cv.width = 256; this.cv.height = 128; this.tex = new THREE.CanvasTexture(this.cv); this.tex.colorSpace = THREE.SRGBColorSpace; this.tex.anisotropy = 4; this.label()
    const tint = (g: THREE.BufferGeometry, r: number, gr: number, b: number) => { const n = g.getAttribute('position').count, c = new Float32Array(n * 3); for (let i = 0; i < n; i++) c.set([r, gr, b], i * 3); g.setAttribute('color', new THREE.BufferAttribute(c, 3)); return g }, V = (x: number, y: number) => new THREE.Vector2(x, y), h = H / 2
    const body = new THREE.Mesh(new THREE.CylinderGeometry(R, R, H - .018, 24, 1, true), stdMat({ map: this.tex, roughness: .34, metalness: .25 }, { key: 'can', wet: 0, snow: 0 })), plain = stdMat({ vertexColors: true, roughness: .55, metalness: 0, side: THREE.DoubleSide }, { key: 'canhand', wet: 0, snow: 0 })
    const ends = tint(new THREE.LatheGeometry([V(.0001, -h + .006), V(.022, -h + .006), V(.025, -h), V(.028, -h), V(R, -h + .009)], 24), .62, .63, .65), top = tint(new THREE.LatheGeometry([V(R, h - .009), V(.0285, h), V(.027, h + .001), V(.0262, h - .003), V(.0001, h - .003)], 24), .66, .67, .69), hole = tint(new THREE.CylinderGeometry(.0085, .0085, .001, 12).translate(0, h - .0022, .013), .02, .02, .02), tab = tint(new THREE.BoxGeometry(.011, .001, .018).translate(0, h - .001, -.006), .72, .73, .75)
    const metal = new THREE.Mesh(mergeGeometries([ends, top, hole, tab].map(g => g.toNonIndexed()))!, plain)
    // a right hand round it: palm on the right, fingers on the far side, thumb on the near one
    const skin: [number, number, number] = [.17, .085, .052], parts: THREE.BufferGeometry[] = [], arc = (y: number, r: number, from: number, to: number, slant = 0) => { const N = 14, c = new THREE.CatmullRomCurve3(Array.from({ length: N + 1 }, (_, i) => { const a = from + (to - from) * i / N, e = R + r * .85; return new THREE.Vector3(Math.cos(a) * e, y + slant * i / N, Math.sin(a) * e) })); parts.push(tint(new THREE.TubeGeometry(c, 18, r, 8), ...skin)); for (const v of [c.points[0], c.points[N]]) parts.push(tint(new THREE.SphereGeometry(r, 8, 6).translate(v.x, v.y, v.z), ...skin)) }
    for (let i = 0; i < 4; i++) arc(.024 - i * .0178, [.0082, .0086, .0083, .0072][i], -.1, -[2.75, 2.95, 2.85, 2.55][i], -.002); arc(.004, .0096, .25, 1.75, .024)
    parts.push(tint(new THREE.SphereGeometry(1, 16, 12).scale(.017, .041, .03).translate(R + .013, -.006, .004), ...skin))
    const limb = (a: [number, number, number], b: [number, number, number], ra: number, rb: number, c: [number, number, number]) => { const A = new THREE.Vector3(...a), d = new THREE.Vector3(...b).sub(A), L = d.length(), g = new THREE.CylinderGeometry(rb, ra, L, 14); g.translate(0, L / 2, 0).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize())).translate(...a); parts.push(tint(g, ...c)) }
    limb([R + .012, -.012, .008], [R + .05, -.075, .05], .023, .025, skin); limb([R + .043, -.062, .042], [R + .2, -.33, .22], .034, .05, [.075, .1, .135])
    this.hand = new THREE.Mesh(mergeGeometries(parts.map(g => g.toNonIndexed()))!, plain); this.group.name = 'can'; this.group.add(body, metal, this.hand); for (const o of this.group.children) o.frustumCulled = false; this.group.visible = false
  }
  /** Buttons pressed and the can not yet emptied. */
  get busy() { return this.t >= 0 }
  /** The machine to buy from here, unless the last can is still in the hand. */
  near(): number[] | null { const p = this.p, q = this.busy ? null : machineAt(this.w.j.props.vend, p.x, p.z); return q && Math.abs(this.w.groundAt(q[0], q[1], p.y + 1) - p.y) < 1 ? q : null }
  buy(q: number[]) {
    const l = onSale(season.now === 'winter' || season.now === 'autumn'); let i = Math.floor(Math.random() * l.length); if (l[i] === DRINKS[this.last]) i = (i + 1) % l.length; this.drink = l[i]; this.last = DRINKS.indexOf(l[i])
    this.at = q; this.y = this.w.groundAt(q[0], q[1], this.p.y + 1); this.t = 0; this.label(); this.sfx('vend', q[0], this.y + .6, q[1], 1)
  }
  private label() {
    const g = this.cv.getContext('2d')!, d = this.drink, W = 256; g.fillStyle = d.c[0]; g.fillRect(0, 0, W, 128); g.fillStyle = d.c[1]; for (const x of [0, 128]) { g.beginPath(); g.ellipse(x + 64, 62, 46, 50, 0, 0, 7); g.fill() } g.fillRect(0, 118, W, 4); g.fillRect(0, 4, W, 3)
    g.fillStyle = d.ink; g.textAlign = 'center'; g.textBaseline = 'middle'; const n = [...d.ja], s = n.length > 2 ? 25 : 38; g.font = `700 ${s}px "Yu Gothic","Hiragino Kaku Gothic ProN","Noto Sans CJK JP","Noto Sans JP",sans-serif`; for (const x of [64, 192]) n.forEach((c, i) => c === 'ー' ? g.fillRect(x - 1.5, 62 + (i - (n.length - 1) / 2) * s - s * .36, 3, s * .72) /* written downwards the long vowel stands up */ : g.fillText(c, x, 62 + (i - (n.length - 1) / 2) * s)); this.tex.needsUpdate = true
  }
  private stop() { this.t = -1; this.p.sip = -1; this.group.visible = false }
  update(dt: number) {
    if (!this.busy) return; const p = this.p, o = this.t, n = this.t += dt, s = n - TAKE, on = (at: number) => o < at && n >= at; if (p.mode !== 'foot' || p.swim || Math.hypot(p.x - this.at[0], p.z - this.at[1]) > (s < 0 ? 3 : 60)) { this.stop(); return }
    if (s < 0 && !p.seat && Math.hypot(p.vx, p.vz) < .4) p.yaw = dampAngle(p.yaw, Math.atan2(this.at[0] - p.x, this.at[1] - p.z), 9, dt)
    if (on(DROP)) this.said(this.drink); if (on(TAKE + .42)) this.sfx('cantab', p.x, p.y + 1.3, p.z, .8); for (const a of [1.35, 2.95, 3.4]) if (on(TAKE + a)) this.sfx('gulp', p.x, p.y + 1.5, p.z, .8)
    p.sip = s >= 0 ? s : -1; if (s > SIP) this.stop()
  }
  /** Puts the can where it is now; to be called once the camera has moved. */
  draw(cam: THREE.PerspectiveCamera, eyes: boolean) {
    const G = this.group, s = this.t - TAKE; G.visible = this.t >= DROP - .1; if (!G.visible) return; const p = this.p; this.hand.visible = eyes && s >= 0; G.scale.setScalar(1)
    if (s < 0) { const r = this.at[2], u = -.09, f = .392, k = clamp((this.t - DROP + .1) / .1), v = .4 - .155 * k * k; G.position.set(this.at[0] + Math.cos(r) * u + Math.sin(r) * f, this.y + v, this.at[1] - Math.sin(r) * u + Math.cos(r) * f); G.quaternion.setFromEuler(E.set(0, r, Math.PI / 2)) }
    else if (eyes) { const a = sipAt(s), up = ease(s / .35) * (1 - ease((s - SIP + .4) / .4)), z = Math.tan(cam.fov * Math.PI / 360) / Math.tan(Math.PI / 5); V3.set((.15 - .125 * a) * z, (-.42 + .27 * up + .045 * a) * z, -.4 + .15 * a); G.position.copy(V3).applyMatrix4(cam.matrixWorld); G.quaternion.copy(cam.quaternion).multiply(Q.setFromEuler(E.set(.12 + a * 1.05, -.15, .1 * (1 - a)))); G.scale.setScalar(z) }
    else { const a = p.anim.clip.name === 'drink' ? sipAt(s) : 0; this.crowd.palm(p.av, p.anim, V3); Q.setFromAxisAngle(E3, p.yaw); G.position.copy(V3).multiplyScalar(.97).applyQuaternion(Q); G.position.x += p.x; G.position.y += p.y; G.position.z += p.z; G.quaternion.copy(Q).multiply(Q2.setFromEuler(E.set(-a * 1.05, 0, 0))) }
    G.updateMatrixWorld(true)
  }
}
const ease = (k: number) => { const c = clamp(k); return c * c * (3 - 2 * c) }, V3 = new THREE.Vector3(), Q = new THREE.Quaternion(), Q2 = new THREE.Quaternion(), E = new THREE.Euler(), E3 = new THREE.Vector3(0, 1, 0)
export const drinkName = (d: Drink) => `<b>${d.ja}</b> ${t(...d.name)}`
