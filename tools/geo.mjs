// Shared geo helpers. World space = web-mercator z17 pixels, re-centred and scaled to metres.
// +X east, +Z south, +Y up. One DEM pixel is S metres.
export const TX0 = 113121, TX1 = 113129, TY0 = 52876, TY1 = 52884
export const N = (TX1 - TX0) * 256
export const Z17 = 131072
export const LAT0 = 32.8043
export const S = (156543.03392804097 * Math.cos((LAT0 * Math.PI) / 180)) / Z17
export const HALF = (N * S) / 2
const mx = (lon) => ((lon + 180) / 360) * Z17 * 256
const my = (lat) => { const r = (lat * Math.PI) / 180; return ((1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2) * Z17 * 256 }
const CX = ((TX0 + TX1) / 2) * 256, CY = ((TY0 + TY1) / 2) * 256
export const toXZ = (lat, lon) => [(mx(lon) - CX) * S, (my(lat) - CY) * S]
