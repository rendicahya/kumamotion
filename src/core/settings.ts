import type { Lang } from './i18n'
import type { Season } from './season'
export type Quality = 'low' | 'medium' | 'high'
export interface Settings { quality: Quality; lang: Lang; volume: number; music: number; sens: number; invertY: boolean; traffic: number; peds: number; season: Season }
const KEY = 'kumamotion.settings'
const def: Settings = { quality: 'high', lang: 'id', volume: .8, music: .5, sens: 1, invertY: false, traffic: 1, peds: 1, season: 'autumn' }
export function loadSettings(): Settings { try { return { ...def, ...JSON.parse(localStorage.getItem(KEY) ?? '{}') } } catch { return { ...def } } }
export function saveSettings(s: Settings) { try { localStorage.setItem(KEY, JSON.stringify(s)) } catch { /* private mode */ } }
export interface QualityProfile { matScale: number; shadow: number; cascades: number; shadowFar: number; pixelRatio: number; ao: boolean; bloom: boolean; far: number; cars: number; peds: number; treeNear: number; lodK: number }
export const PROFILES: Record<Quality, QualityProfile> = {
  low: { matScale: .5, shadow: 1024, cascades: 2, shadowFar: 90, pixelRatio: .8, ao: false, bloom: true, far: 2600, cars: 30, peds: 80, treeNear: 26, lodK: .6 },
  medium: { matScale: .5, shadow: 2048, cascades: 2, shadowFar: 150, pixelRatio: 1, ao: true, bloom: true, far: 5000, cars: 52, peds: 170, treeNear: 40, lodK: .85 },
  high: { matScale: 1, shadow: 2048, cascades: 3, shadowFar: 260, pixelRatio: 1.25, ao: true, bloom: true, far: 9000, cars: 84, peds: 290, treeNear: 58, lodK: 1.15 },
}
