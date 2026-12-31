// The screen: size in landscape, full screen, orientation. On a phone held upright the whole page is laid on its side, so the game always opens in landscape.
const dom = typeof document !== 'undefined' // the unit tests run without a page
/** True while the game is played with fingers. */
export const touch = { on: dom && (/Android|iP(hone|ad|od)/.test(navigator.userAgent) || navigator.maxTouchPoints > 0 && matchMedia('(pointer: coarse)').matches || location.hash.includes('touch')) }
/** Size of the picture in CSS pixels as the player sees it; turned: the page is rotated because the device is upright. */
export const view = { w: dom ? innerWidth : 1, h: dom ? innerHeight : 1, turned: false }
/** Page position of a pointer → position in the picture. */
export const toView = (e: { clientX: number; clientY: number }): [number, number] => view.turned ? [e.clientY, view.h - e.clientX] : [e.clientX, e.clientY]
const app = dom ? document.getElementById('app')! : null!, root = dom ? document.documentElement : null!, list: (() => void)[] = []
export const onView = (f: () => void) => { list.push(f) }
let set = false
function measure() {
  const W = innerWidth, H = innerHeight, t = touch.on && H > W, w = t ? H : W, h = t ? W : H; if (view.w === w && view.h === h && view.turned === t && set) return; set = true
  view.w = w; view.h = h; view.turned = t; app.style.width = w + 'px'; app.style.height = h + 'px'; app.style.transform = t ? `translateX(${W}px) rotate(90deg)` : ''; root.classList.toggle('turned', t); root.classList.toggle('touch', touch.on)
  root.style.setProperty('--vw', w / 100 + 'px'); root.style.setProperty('--vh', h / 100 + 'px'); root.style.setProperty('--u', Math.max(.8, Math.min(1.45, h / 390, w / 760)) + 'px'); for (const f of list) f()
}
if (dom) { measure(); addEventListener('resize', measure); addEventListener('orientationchange', () => { measure(); for (const t of [120, 350, 800]) setTimeout(measure, t) /* some phones report the new size only a moment later */ }) }
type FsElement = HTMLElement & { webkitRequestFullscreen?: () => Promise<void> | void }
type FsDocument = Document & { webkitFullscreenElement?: Element | null }
export const standalone = () => matchMedia('(display-mode: fullscreen),(display-mode: standalone)').matches || !!(navigator as { standalone?: boolean }).standalone
export const isFull = () => !!(document.fullscreenElement ?? (document as FsDocument).webkitFullscreenElement)
/** iPhones only allow videos to fill the screen; there the game has to be opened from the home screen instead. */
export const canFull = () => { const e = root as FsElement; return !!(e.requestFullscreen ?? e.webkitRequestFullscreen) }
type Offer = Event & { prompt(): Promise<{ outcome: string }> }
const win = (dom ? window : {}) as { installOffer?: Offer | null; earlyTap?: () => void }
if (win.earlyTap) document.removeEventListener('touchend', win.earlyTap) // from here on goFull does it
/** The browser offers to install the game. Opened from its own icon it has a window of its own; on a phone it fills the screen in landscape at once, without a tap. */
export const canInstall = () => !!win.installOffer && !standalone()
export async function install() { const o = win.installOffer; if (!o) return; win.installOffer = null; try { await o.prompt() } catch { /* the offer has expired */ } }
export const onInstallable = (f: () => void) => { for (const n of ['installoffer', 'appinstalled']) addEventListener(n, () => { if (n === 'appinstalled') win.installOffer = null; f() }) }
export const needsHomeScreen = () => touch.on && !canFull() && !standalone()
let busy = false
/** Fills the screen and holds it in landscape. Browsers only allow this in answer to a tap. */
export async function goFull() {
  if (!touch.on || busy || isFull() || standalone() || !canFull()) return; busy = true
  try { const e = root as FsElement; await (e.requestFullscreen ? e.requestFullscreen({ navigationUI: 'hide' }) : e.webkitRequestFullscreen!()); await (screen.orientation as ScreenOrientation & { lock?: (o: string) => Promise<void> }).lock?.('landscape') } catch { /* refused, or this device cannot be held in landscape: the page turns itself instead */ } finally { busy = false }
}
export const onFull = (f: (full: boolean) => void) => { for (const n of ['fullscreenchange', 'webkitfullscreenchange']) document.addEventListener(n, () => f(isFull())) }
let lock: { release(): Promise<void> } | null = null
/** Keeps the display from switching itself off, for walks that go by themselves. */
export async function stayAwake(on: boolean) {
  if (!touch.on) return; const w = (navigator as { wakeLock?: { request(t: 'screen'): Promise<{ release(): Promise<void> }> } }).wakeLock
  try { const old = lock; lock = null; await old?.release(); if (on && w) lock = await w.request('screen') } catch { /* not allowed, e.g. on a low battery */ }
}
if (touch.on) {
  for (const n of ['gesturestart', 'dblclick', 'contextmenu']) document.addEventListener(n, e => e.preventDefault()) // no page zoom, no long-press menu
  // iOS ignores touch-action in places: a page that must not scroll would still bounce
  document.addEventListener('touchmove', e => { if (!(e.target as HTMLElement).closest?.('.scroll,input,select')) e.preventDefault() }, { passive: false })
}
