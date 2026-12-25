// The four seasons of Kumamoto: height of the sun, colour of grass and leaves, what drifts down from the trees and what sings in them.
export type Season = 'spring' | 'summer' | 'autumn' | 'winter'
export type RGB3 = [number, number, number]
export interface SeasonDef { name: [string, string]; decl: number; /** grass tint and extra dryness */ grass: [number, number, number, number]; /** leaf colours for camphor, ginkgo, zelkova, cherry, two pines, wisteria; null = bare twigs */ pal: (RGB3[] | null)[]; /** what each kind of tree sheds, and how much of it lies on the ground (0..1) */ shed: ([RGB3, number] | null)[]; fall: number }
const CAMPHOR: RGB3[] = [[50, 72, 30], [72, 98, 40], [98, 122, 52], [128, 144, 68]]
const PINE: RGB3[] = [[34, 56, 32], [48, 74, 40], [64, 92, 48], [86, 112, 58]], PINE_W = PINE.map(c => [c[0] * 1.06, c[1] * .94, c[2] * .9]) as RGB3[]
export const SEASONS: Record<Season, SeasonDef> = {
  spring: { name: ['Musim semi (sakura)', 'Spring (cherry blossom)'], decl: 4.5, grass: [.84, 1.05, .74, -.16], pal: [[[74, 92, 34], [104, 128, 46], [134, 150, 62], [158, 132, 70]], [[104, 136, 52], [126, 158, 62], [150, 176, 80], [116, 146, 58]], [[92, 122, 46], [118, 148, 60], [142, 166, 76], [104, 134, 54]], [[250, 224, 231], [247, 209, 220], [255, 240, 244], [238, 188, 203]], PINE, PINE, [[228, 214, 240], [196, 172, 226], [164, 134, 208], [138, 104, 190]]], shed: [[[.32, .13, .05], .22], null, null, [[.86, .62, .68], 1], null, null, [[.66, .55, .8], .5]], fall: 320 },
  summer: { name: ['Musim panas', 'Summer'], decl: 18, grass: [.7, .98, .55, -.32], pal: [[[52, 80, 32], [72, 104, 42], [98, 130, 54], [126, 152, 68]], [[78, 112, 44], [98, 136, 54], [122, 156, 66], [92, 126, 48]], [[62, 96, 38], [82, 120, 46], [106, 142, 58], [72, 106, 42]], [[58, 90, 38], [76, 112, 46], [98, 134, 56], [68, 100, 42]], PINE, PINE, [[70, 108, 44], [92, 132, 54], [116, 152, 66], [80, 118, 48]]], shed: [null, null, null, null, null, null, null], fall: 0 },
  autumn: { name: ['Musim gugur', 'Autumn'], decl: -9, grass: [1, 1, 1, 0], pal: [CAMPHOR, [[170, 136, 22], [206, 168, 36], [226, 192, 62], [150, 142, 44]], [[92, 104, 44], [134, 122, 50], [158, 118, 52], [122, 88, 42]], [[112, 80, 42], [148, 88, 46], [164, 104, 54], [100, 98, 46]], PINE_W, PINE_W, [[150, 146, 56], [176, 160, 62], [118, 130, 54], [190, 164, 72]]], shed: [null, [[.62, .4, .03], 1], [[.3, .16, .05], .7], [[.36, .13, .04], .7], null, null, [[.5, .42, .12], .6]], fall: 90 },
  winter: { name: ['Musim dingin', 'Winter'], decl: -22, grass: [1.02, .98, .92, .4], pal: [CAMPHOR.map(c => [c[0] * .92, c[1] * .9, c[2] * .95]) as RGB3[], null, null, null, PINE_W, PINE_W, null], shed: [null, [[.3, .2, .06], .25], [[.22, .13, .06], .3], null, null, null, null], fall: 0 },
}
export const season = { now: 'autumn' as Season }
export const def = () => SEASONS[season.now]
/** Sunrise and sunset in clock hours. */
export function daylight(): [number, number] { const H = Math.acos(-Math.tan(32.8 * Math.PI / 180) * Math.tan(def().decl * Math.PI / 180)) * 12 / Math.PI; return [12.35 - H, 12.35 + H] }
