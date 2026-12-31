// Keyboard, mouse (pointer lock), gamepad and on-screen controls merged into one action state.
import { Leaps, border, type MouseMode } from './mouse'
import { touch } from './screen'
export type Act = 'jump' | 'hand' | 'enter' | 'punch' | 'kick' | 'use' | 'cam' | 'map' | 'pause' | 'radio' | 'job' | 'siren' | 'horn' | 'back' | 'walk' | 'sprint' | 'boost' | 'flip' | 'mini'
const KEYS: Record<string, Act[]> = { Space: ['jump', 'hand'], KeyF: ['enter'], Enter: ['enter'], KeyE: ['use'], KeyC: ['cam'], KeyM: ['map'], Escape: ['pause'], KeyP: ['pause'], KeyR: ['radio'], KeyT: ['job'], KeyG: ['siren'], KeyH: ['horn'], KeyJ: ['punch'], KeyK: ['kick'], KeyV: ['back'], AltLeft: ['walk'], ShiftLeft: ['sprint', 'boost'], ShiftRight: ['sprint', 'boost'], Backspace: ['flip'], KeyN: ['mini'] }
const PAD: Partial<Record<number, Act[]>> = { 0: ['sprint', 'hand'], 1: ['use'], 2: ['jump', 'punch'], 3: ['enter'], 4: ['boost'], 5: ['kick'], 8: ['map'], 9: ['pause'], 10: ['horn'], 12: ['radio'], 13: ['job'], 11: ['cam'] }
export class Input {
  mx = 0; my = 0; lx = 0; ly = 0; gas = 0; wheel = 0; locked = false; pad = false; enabled = true; private down = new Set<string>(); private hit = new Set<Act>(); private held = new Set<Act>(); private pb = new Set<number>(); private dx = 0; private dy = 0; private btn = new Set<number>(); /** filled in by the on-screen controls: right and forward are positive */ readonly touch = { x: 0, y: 0, gas: 0, held: new Set<Act>() }
  /** how the mouse turns the view */ mouse: MouseMode = 'auto'; /** told when the pointer turns out not to be held properly */ onFree = () => {}; private leaps = new Leaps(); private broken = false; private on = false; private last: [number, number] | null = null; private then = 0
  /** The pointer moves about freely instead of being held by the game. */
  get free() { return !touch.on && (this.mouse === 'free' || this.mouse === 'auto' && this.broken) }
  constructor(private el: HTMLElement) {
    addEventListener('keydown', e => { if (e.repeat || (e.target as HTMLElement)?.tagName === 'INPUT') return; this.pad = false; this.down.add(e.code); if (this.enabled || e.code === 'Escape' || e.code === 'KeyM' || e.code === 'KeyP') for (const a of KEYS[e.code] ?? []) this.hit.add(a); if (/Space|Arrow|Tab|Alt|Backspace/.test(e.code)) e.preventDefault() })
    addEventListener('keyup', e => { this.down.delete(e.code) }); addEventListener('blur', () => { this.down.clear(); this.btn.clear(); this.last = null })
    addEventListener('mousemove', e => {
      if (this.locked) { if (!this.leaps.test(e.movementX, e.movementY, innerWidth, innerHeight, performance.now())) { this.dx += clampD(e.movementX); this.dy += clampD(e.movementY) } else if (this.mouse === 'auto' && this.leaps.often) { this.broken = true; this.leaps.clear(); document.exitPointerLock(); this.onFree() } return }
      if (!this.free || !this.on) return; if (this.last) { this.dx += clampD(e.clientX - this.last[0]); this.dy += clampD(e.clientY - this.last[1]) } this.last = [e.clientX, e.clientY]
    }); document.documentElement.addEventListener('mouseleave', () => { this.last = null })
    el.addEventListener('mousedown', e => { if (!this.enabled || touch.on) return; if (!this.locked && !this.free) { this.lock(); return } this.btn.add(e.button); this.hit.add(e.button === 2 ? 'kick' : 'punch') }); addEventListener('mouseup', e => this.btn.delete(e.button)); el.addEventListener('contextmenu', e => e.preventDefault()); el.addEventListener('wheel', e => { this.wheel += Math.sign(e.deltaY) }, { passive: true })
    document.addEventListener('pointerlockchange', () => { this.locked = document.pointerLockElement === el })
  }
  /** A button on the screen was tapped. */
  press(a: Act) { if (this.enabled || a === 'pause' || a === 'map') this.hit.add(a) }
  /** The view was dragged, in mouse units. */
  turn(x: number, y: number) { this.dx += x; this.dy += y }
  lock() { this.on = true; this.last = null; if (touch.on || this.free) return; try { const p = this.el.requestPointerLock() as unknown as Promise<void> | undefined; p?.catch?.(() => {}) } catch { /* not allowed right now */ } }
  unlock() { this.on = false; this.last = null; if (document.pointerLockElement) document.exitPointerLock() }
  poll() {
    const now = performance.now(), dt = Math.min(.05, (now - this.then) / 1000); this.then = now; if (this.free && this.on && this.last) { this.dx += border(this.last[0], innerWidth) * 800 * dt; this.dy += border(this.last[1], innerHeight) * 350 * dt }
    this.held.clear(); for (const c of this.down) for (const a of KEYS[c] ?? []) this.held.add(a); const k = (...c: string[]) => c.some(x => this.down.has(x)) ? 1 : 0; this.mx = k('KeyA', 'ArrowLeft') - k('KeyD', 'ArrowRight'); this.my = k('KeyW', 'ArrowUp') - k('KeyS', 'ArrowDown'); this.gas = this.my; this.lx = this.dx; this.ly = this.dy; this.dx = this.dy = 0
    const T = this.touch; for (const a of T.held) this.held.add(a); if (T.x || T.y || T.gas) { this.pad = false; this.mx = -T.x; this.my = T.y; this.gas = T.gas }
    const g = navigator.getGamepads?.().find(q => q && q.mapping === 'standard'); if (g) { const z = (v: number) => Math.abs(v) < .16 ? 0 : (v - Math.sign(v) * .16) / .84, ax = z(g.axes[0]), ay = z(g.axes[1]), rx = z(g.axes[2]), ry = z(g.axes[3]), gas = g.buttons[7].value - g.buttons[6].value; if (ax || ay || rx || ry || Math.abs(gas) > .05 || g.buttons.some(b => b.pressed)) this.pad = true; if (this.pad) { if (ax || ay) { this.mx = -ax; this.my = -ay } if (Math.abs(gas) > .05) this.gas = gas; else if (ay) this.gas = 0; this.lx += rx * Math.abs(rx) * 17; this.ly += ry * Math.abs(ry) * 12; g.buttons.forEach((b, i) => { if (b.pressed) { if (!this.pb.has(i)) for (const a of PAD[i] ?? []) this.hit.add(a); this.pb.add(i); for (const a of PAD[i] ?? []) this.held.add(a) } else this.pb.delete(i) }) } }
  }
  is(a: Act) { return this.enabled && this.held.has(a) }
  pressed(a: Act) { return this.hit.has(a) }
  end() { this.hit.clear(); this.wheel = 0 }
}
const clampD = (v: number) => Math.max(-160, Math.min(160, v))
