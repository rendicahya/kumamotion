// Phones: which part of the city is held in memory, moving to the next part, and a guard against loading and dying over and over.
import { again } from './release'
export const HOP = 'kumamotion.hop'
/** Side of the part a phone holds, in metres, by how often the page has died before finishing. */
const SIZES = [1536, 1152, 960], GUARD = 'kumamotion.guard'
/** What to go on with after the page has been loaded again somewhere else. */
export interface Hop {
  mode: 'stroll' | 'story'; x: number; z: number; /** look for a free spot near x, z first */ land?: boolean; place?: string; tour?: string; /** the walk under way and its next stop */ leg?: number; hold?: number
  yaw?: number; pitch?: number; auto?: boolean; sky?: string; car?: { model: string; yaw: number; v: number; taxi: boolean; cop: boolean; a: number[]; b: number[]; hp: number }; /** the tram or train one sits in */ ride?: { i: number; d: number; state: Record<string, unknown> }
}
export function takeHop(): Hop | null { try { const s = sessionStorage.getItem(HOP); sessionStorage.removeItem(HOP); return s ? JSON.parse(s) as Hop : null } catch { return null } }
export function hopTo(h: Hop): boolean { try { sessionStorage.setItem(HOP, JSON.stringify(h)) } catch { return false } again(); return true }
/** Centre of the part to load. All of the story takes place downtown, so there it is always the same one. */
export const centre = (x: number, z: number, story: boolean): [number, number] => story && x > -700 && x < 580 && z > -340 && z < 940 ? [-60, 300] : [x, z]
// A phone that runs out of memory kills the page without a word and opens it again. The note left here tells the next start how far the last one got.
let fails = 0, stage = '', armed = false
const write = (v: object | null) => { try { if (v) localStorage.setItem(GUARD, JSON.stringify(v)); else localStorage.removeItem(GUARD) } catch { /* private mode: no guard */ } }
/** Reads the note of the last start. Gives the number of deaths in a row and where the last one happened. */
export function openGuard(): { fails: number; stage: string } {
  let o: { n?: number; stage?: string } | null = null; try { o = JSON.parse(localStorage.getItem(GUARD) ?? 'null') } catch { /* unreadable */ }
  fails = o ? (o.n ?? 0) + 1 : 0; return { fails, stage: o?.stage ?? '' }
}
export function arm() {
  armed = true; write({ n: fails, stage })
  // leaving the page or putting it aside is no crash
  addEventListener('pagehide', () => write(null)); document.addEventListener('visibilitychange', () => { if (armed) write(document.hidden ? null : { n: fails, stage }) })
}
export const at = (s: string) => { stage = s; if (armed && !document.hidden) write({ n: fails, stage }) }
/** It has run well for a while: earlier deaths no longer count. */
export const calm = () => { fails = 0; at(stage) }
/** After a give-up: the next start is the smallest one again. */
export const retry = () => { write({ n: SIZES.length - 2, stage: '' }); location.reload() }
export const sizeFor = (n: number) => SIZES[Math.min(n, SIZES.length - 1)], GIVE_UP = SIZES.length
