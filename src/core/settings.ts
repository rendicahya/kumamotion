import type { Lang } from './i18n'
import type { MouseMode } from './mouse'
import { touch } from './screen'
import type { Season } from './season'
export type Quality = 'lite' | 'low' | 'medium' | 'high'
export interface Settings { quality: Quality; lang: Lang; volume: number; music: number; sens: number; invertY: boolean; mouse: MouseMode; traffic: number; peds: number; season: Season; /** share of the preset's rendering resolution */ res: number; shadows: boolean; /** frames per second, 0 = no limit */ cap: number; fps: boolean; /** size of the on-screen buttons */ pads: number; /** first opened on a touch screen */ touch?: boolean }
const KEY = 'kumamotion.settings'
const def: Settings = { quality: 'high', lang: 'id', volume: .8, music: .5, sens: 1, invertY: false, mouse: 'auto', traffic: 1, peds: 1, season: 'autumn', res: 1, shadows: true, cap: 0, fps: false, pads: 1 }
/** Name of the graphics processor, as far as the browser tells. */
export function gpuName(): string { try { const g = document.createElement('canvas').getContext('webgl2', { powerPreference: 'high-performance' }); if (!g) return ''; const x = g.getExtension('WEBGL_debug_renderer_info'), n = String(g.getParameter(x ? x.UNMASKED_RENDERER_WEBGL : g.RENDERER)); g.getExtension('WEBGL_lose_context')?.loseContext(); return n } catch { return '' } }
/** A sensible first choice for a graphics processor, so that a modest PC does not start on the heaviest setting. */
export function suggest(gpu: string, mem = 8): Quality {
  if (mem <= 2 || /swiftshader|llvmpipe|softpipe|software|basic render/i.test(gpu)) return 'lite'
  if (/geforce (gts?\b|[2-7]\d\dm?\b|8\d\dm\b|9[1-4]0m)|radeon(\(tm\))? (hd|r[2-5])\b|mali|adreno|powervr/i.test(gpu)) return 'lite'
  if (/intel/i.test(gpu) && !/arc|iris|\bxe\b/i.test(gpu)) return 'lite'
  if (/intel.*(iris|\bxe\b)|intel.*arc.*graphics|geforce mx|geforce gtx [4-7]\d\d|radeon(\(tm\))? (graphics|vega|r7|r9 m)|vega \d+/i.test(gpu) || mem <= 4) return 'low'
  return 'high'
}
export function loadSettings(): Settings {
  let o: Partial<Settings> | null = null; try { o = JSON.parse(localStorage.getItem(KEY) ?? 'null') } catch { /* unreadable or private mode */ }
  const s = { ...def, ...o }; if (!(s.quality in PROFILES)) s.quality = def.quality; // phones share little memory between everything and get warm: they start on the lightest setting, whatever their chip is called
  if (touch.on && !o?.touch) { s.quality = 'lite'; s.touch = true; saveSettings(s) } else if (!o) { s.quality = suggest(gpuName(), (navigator as { deviceMemory?: number }).deviceMemory); saveSettings(s) } return s
}
export function saveSettings(s: Settings) { try { localStorage.setItem(KEY, JSON.stringify(s)) } catch { /* private mode */ } }
/** rich: light shafts, shadows that soften with distance and mirrored water; lite: simpler shaders and post-processing; half: ground maps at half size; floor: how far the automatic resolution may drop. */
export interface QualityProfile { matScale: number; shadow: number; cascades: number; shadowFar: number; pixelRatio: number; floor: number; ao: boolean; bloom: boolean; rich: boolean; lite: boolean; half: boolean; far: number; cars: number; peds: number; treeNear: number; treeFar: number; lodK: number; /** samples per pixel: keeps rails, wires and railings from breaking up into dashes */ msaa: number }
export const PROFILES: Record<Quality, QualityProfile> = {
  lite: { matScale: .5, shadow: 1024, cascades: 1, shadowFar: 48, pixelRatio: .62, floor: .4, ao: false, bloom: false, rich: false, lite: true, half: true, far: 2600, cars: 18, peds: 45, treeNear: 11, treeFar: 520, lodK: .4, msaa: 0 },
  low: { matScale: .5, shadow: 1024, cascades: 2, shadowFar: 90, pixelRatio: .8, floor: .6, ao: false, bloom: true, rich: false, lite: false, half: true, far: 2600, cars: 30, peds: 80, treeNear: 26, treeFar: 1e9, lodK: .6, msaa: 0 },
  medium: { matScale: .5, shadow: 2048, cascades: 2, shadowFar: 150, pixelRatio: 1, floor: .6, ao: true, bloom: true, rich: true, lite: false, half: false, far: 5000, cars: 52, peds: 170, treeNear: 40, treeFar: 1e9, lodK: .85, msaa: 0 },
  high: { matScale: 1, shadow: 2048, cascades: 3, shadowFar: 260, pixelRatio: 1.25, floor: .6, ao: true, bloom: true, rich: true, lite: false, half: false, far: 9000, cars: 84, peds: 290, treeNear: 58, treeFar: 1e9, lodK: 1.15, msaa: 4 },
}
