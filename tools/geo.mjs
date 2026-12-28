// Shared geo helpers. World space = web-mercator z17 pixels, re-centred and scaled to metres.
// +X east, +Z south, +Y up. One DEM pixel is S metres. The origin is fixed, so the map can grow in any direction.
export const TX0 = 113121, TX1 = 113141, TY0 = 52867, TY1 = 52884
export const NX = (TX1 - TX0) * 256, NZ = (TY1 - TY0) * 256
export const Z17 = 131072
export const LAT0 = 32.8043
export const S = (156543.03392804097 * Math.cos((LAT0 * Math.PI) / 180)) / Z17
export const CTX = 113125, CTY = 52880 // tile corner that is the world origin
export const X0 = (TX0 - CTX) * 256 * S, Z0 = (TY0 - CTY) * 256 * S, X1 = (TX1 - CTX) * 256 * S, Z1 = (TY1 - CTY) * 256 * S
/** Built-up part of the rectangle: downtown; Kokai and Kurokami to the north-east, up to the foot of Mt Tatsuta; Tsuboi to the north, up to the Tsuboi River park; along the Hohi line to Tatsutaguchi station; south of Kokai the quarter of Oe with its shopping centre, university and theatre; and Shimizu, north of Kita-Kumamoto station. Outside it only simple blocks are shown. */
const ZN = 6 * -256 * S // the northern edge before Tsuboi was added
export const LIVE = [[X0, 4 * -256 * S, 4 * 256 * S, Z1], [900, ZN, 9 * 256 * S, 60], [900, ZN, 12 * 256 * S, -560], [270, -2500, 1560, -1000], [3000, -2090, 3960, -700], [1000, 20, 2170, 572], [1120, -3130, 1560, -2480]]
export const live = (x, z, m = 0) => LIVE.some(([a, b, c, d]) => x > a + m && z > b + m && x < c - m && z < d - m)
const mx = (lon) => ((lon + 180) / 360) * Z17 * 256
const my = (lat) => { const r = (lat * Math.PI) / 180; return ((1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2) * Z17 * 256 }
export const toXZ = (lat, lon) => [(mx(lon) - CTX * 256) * S, (my(lat) - CTY * 256) * S]
