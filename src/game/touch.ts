// On-screen controls for phones and tablets: a floating stick under the left thumb, looking around with the right one, and buttons that change with what you are doing.
import type { Act, Input } from '../core/input'
import { t } from '../core/i18n'
import { clamp } from '../core/mathx'
import { toView, view } from '../core/screen'
import type { Settings } from '../core/settings'
import type { Hud } from './hud'
import { icon, type Icon } from './icons'
export interface Doing { mode: 'foot' | 'car' | 'bike' | 'tram' | 'other'; story: boolean; sit: boolean; tour: boolean; /** a vehicle within reach */ near: 'car' | 'bike' | 'moto' | null; taxi: boolean; cop: boolean; radio: boolean; /** in a bus, where one rings the bell to get off */ bus: boolean }
type When = (d: Doing) => boolean
interface Key { id: string; pic: Icon; act?: Act; /** stays pressed while the finger rests on it */ hold?: boolean; name: [string, string]; when: When; el?: HTMLButtonElement }
const foot: When = d => d.mode === 'foot' && !d.sit && !d.tour, fight: When = d => foot(d) && d.story, wheel: When = d => d.mode === 'car', ride: When = d => d.mode === 'car' || d.mode === 'bike', any: When = () => true
const KEYS: Key[] = [
  { id: 'pause', pic: 'pause', act: 'pause', name: ['Menu', 'Menu'], when: any }, { id: 'map', pic: 'map', act: 'map', name: ['Peta kota', 'City map'], when: any }, { id: 'cam', pic: 'cam', act: 'cam', name: ['Sudut pandang', 'View'], when: any },
  { id: 'mini', pic: 'mini', act: 'mini', name: ['Peta kecil', 'Small map'], when: d => !d.story },
  { id: 'jump', pic: 'jump', act: 'jump', name: ['Lompat', 'Jump'], when: foot }, { id: 'punch', pic: 'punch', act: 'punch', name: ['Pukul', 'Punch'], when: fight }, { id: 'kick', pic: 'kick', act: 'kick', name: ['Tendang', 'Kick'], when: fight },
  { id: 'enter', pic: 'enter', act: 'enter', name: ['Naik', 'Get in'], when: d => foot(d) && d.near === 'car' }, { id: 'mount', pic: 'ride', act: 'enter', name: ['Naik sepeda', 'Get on the bicycle'], when: d => foot(d) && d.near === 'bike' }, { id: 'start', pic: 'moto', act: 'enter', name: ['Naik motor', 'Get on the motorcycle'], when: d => foot(d) && d.near === 'moto' }, { id: 'exit', pic: 'exit', act: 'enter', name: ['Turun', 'Get out'], when: ride }, { id: 'bell', pic: 'bell', act: 'enter', name: ['Bel dan turun', 'Bell and getting off'], when: d => d.bus },
  { id: 'gas', pic: 'gas', hold: true, name: ['Gas', 'Accelerate'], when: wheel }, { id: 'boost', pic: 'boost', act: 'boost', hold: true, name: ['Ngebut', 'Go fast'], when: wheel }, { id: 'brake', pic: 'brake', hold: true, name: ['Rem, mundur', 'Brake, reverse'], when: wheel }, { id: 'hand', pic: 'hand', act: 'hand', hold: true, name: ['Rem tangan', 'Handbrake'], when: wheel },
  { id: 'horn', pic: 'horn', act: 'horn', hold: true, name: ['Klakson', 'Horn'], when: wheel }, { id: 'ring', pic: 'ring', act: 'horn', hold: true, name: ['Bel sepeda', 'Bicycle bell'], when: d => d.mode === 'bike' }, { id: 'radio', pic: 'radio', act: 'radio', name: ['Ganti radio', 'Change station'], when: d => wheel(d) && d.radio }, { id: 'job', pic: 'job', act: 'job', name: ['Kerja taksi', 'Taxi work'], when: d => wheel(d) && d.taxi && d.story }, { id: 'siren', pic: 'siren', act: 'siren', name: ['Sirene', 'Siren'], when: d => wheel(d) && d.cop },
  { id: 'auto', pic: 'auto', name: ['Jalan terus', 'Keep walking'], when: d => foot(d) || d.mode === 'bike' },
]
export class Touch {
  readonly el = document.createElement('div'); private base = document.createElement('div'); private knob = document.createElement('i'); private down = new Set<string>(); private stick: { id: number; x: number; y: number; dx: number; dy: number } | null = null; private look = new Map<number, { x: number; y: number }>(); private span = 0; private auto = false; private was = ''; private shown = false
  constructor(private ui: HTMLElement, private inp: Input, private s: Settings, hud: Hud) {
    this.el.className = 'pads'; this.base.className = 'stick'; this.base.append(this.knob); this.el.append(this.base); ui.append(this.el)
    this.el.addEventListener('pointerdown', e => this.start(e)); this.el.addEventListener('pointermove', e => this.move(e)); for (const n of ['pointerup', 'pointercancel'] as const) this.el.addEventListener(n, e => this.end(e))
    for (const k of KEYS) {
      const b = k.el = document.createElement('button'); b.className = 'pad b-' + k.id; b.innerHTML = icon(k.pic); b.tabIndex = -1; this.el.append(b)
      const off = () => { b.classList.remove('in'); this.down.delete(k.id); if (k.hold && k.act) inp.touch.held.delete(k.act) }
      b.addEventListener('pointerdown', e => { e.stopPropagation(); e.preventDefault(); b.classList.add('in'); this.down.add(k.id); if (k.id === 'auto') { this.auto = !this.auto; return } if (k.act) { inp.press(k.act); if (k.hold) inp.touch.held.add(k.act) } })
      b.addEventListener('pointerup', e => { e.stopPropagation(); off() }); b.addEventListener('pointercancel', off)
      if (k.id === 'gas' || k.id === 'boost') { // the thumb slides from one to the other without letting go
        const pick = (id: string) => { for (const q of KEYS) if (q.id === 'gas' || q.id === 'boost') { const on = q.id === id; q.el!.classList.toggle('in', on); if (on) this.down.add(q.id); else this.down.delete(q.id) } }
        b.addEventListener('pointermove', e => { e.stopPropagation(); if (!this.down.has('gas') && !this.down.has('boost')) return; const o = (document.elementFromPoint(e.clientX, e.clientY) as HTMLElement | null)?.closest?.('.b-gas,.b-boost'); if (o) pick(o.classList.contains('b-gas') ? 'gas' : 'boost') }); for (const n of ['pointerup', 'pointercancel'] as const) b.addEventListener(n, () => pick(''))
      }
    }
    // the line that says what can be done here is a button itself
    this.el.append(hud.prm); hud.prm.addEventListener('pointerdown', e => { e.stopPropagation(); const a = hud.prm.querySelector<HTMLElement>('[data-a]')?.dataset.a; if (a) inp.press(a as Act) })
  }
  private get r() { return 54 * this.unit } private get unit() { return Math.max(.8, Math.min(1.45, view.h / 390, view.w / 760)) * this.s.pads }
  private start(e: PointerEvent) {
    e.preventDefault(); const [x, y] = toView(e); if (x < view.w * .42 && !this.stick) { this.auto = false; const m = this.r * 1.15; this.stick = { id: e.pointerId, x: clamp(x, m, view.w), y: clamp(y, m, view.h - m), dx: 0, dy: 0 }; this.move(e) } else { this.look.set(e.pointerId, { x, y }); this.span = 0 }
    try { this.el.setPointerCapture(e.pointerId) } catch { /* the finger is already gone */ }
  }
  private move(e: PointerEvent) {
    const [x, y] = toView(e), S = this.stick; if (S?.id === e.pointerId) { S.dx = x - S.x; S.dy = y - S.y; const d = Math.hypot(S.dx, S.dy), far = this.r * 1.9; if (d > far) { S.x += S.dx * (1 - far / d); S.y += S.dy * (1 - far / d); S.dx *= far / d; S.dy *= far / d } return }
    const p = this.look.get(e.pointerId); if (!p) return; const dx = x - p.x, dy = y - p.y; p.x = x; p.y = y
    if (this.look.size > 1) { const [a, b] = [...this.look.values()], d = Math.hypot(a.x - b.x, a.y - b.y); if (this.span) this.inp.wheel -= (d - this.span) / 34; this.span = d; return }
    const k = 3.1 / Math.max(.8, Math.min(1.4, view.h / 390)); this.inp.turn(dx * k, dy * k)
  }
  private end(e: PointerEvent) { if (this.stick?.id === e.pointerId) this.stick = null; this.look.delete(e.pointerId); this.span = 0 }
  private clear() { this.stick = null; this.look.clear(); this.auto = false; this.down.clear(); this.inp.touch.held.clear(); Object.assign(this.inp.touch, { x: 0, y: 0, gas: 0 }); for (const k of KEYS) k.el!.classList.remove('in') }
  frame(on: boolean, d: Doing) {
    if (on !== this.shown) { this.shown = on; this.el.classList.toggle('on', on); if (!on) this.clear() } if (!on) return
    const key = Object.values(d).join(); if (key !== this.was) { if (!key.startsWith(this.was.split(',')[0])) this.auto = false; this.was = key; for (const k of KEYS) { const v = k.when(d); k.el!.hidden = !v; k.el!.ariaLabel = t(...k.name); if (!v && this.down.has(k.id)) { this.down.delete(k.id); k.el!.classList.remove('in'); if (k.act) this.inp.touch.held.delete(k.act) } } if (d.tour || d.sit) this.auto = false; this.ui.style.setProperty('--b', String(this.s.pads)) }
    const T = this.inp.touch, S = this.stick, R = this.r; let x = 0, y = 0, run = false; if (S) { const l = Math.hypot(S.dx, S.dy) / R, k = l < .14 ? 0 : Math.min(1, (l - .14) / .8) / l; x = S.dx / R * k; y = -S.dy / R * k; run = l > 1.4 && y > .5 }
    this.base.classList.toggle('in', !!S); this.base.classList.toggle('run', run); if (S) { const m = Math.min(1, R * 1.05 / (Math.hypot(S.dx, S.dy) || 1)); this.base.style.left = S.x + 'px'; this.base.style.top = S.y + 'px'; this.knob.style.transform = `translate(${S.dx * m}px,${S.dy * m}px)` } else if (this.base.style.left) { this.base.style.left = this.base.style.top = this.knob.style.transform = '' }
    if (this.auto) y = 1; KEYS.find(k => k.id === 'auto')!.el!.classList.toggle('lit', this.auto)
    T.y = d.mode === 'car' ? 0 : y; T.x = d.mode === 'foot' || d.bus ? x : Math.sign(x) * Math.abs(x) ** 1.35; T.gas = d.mode === 'car' ? (this.down.has('gas') || this.down.has('boost') ? 1 : 0) - (this.down.has('brake') ? 1 : 0) : y; if (run) T.held.add('sprint'); else T.held.delete('sprint'); if (run || this.down.has('boost')) T.held.add('boost'); else T.held.delete('boost')
  }
}
