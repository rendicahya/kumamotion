import sharp from 'sharp'; import fs from 'fs'
import { TX0, TX1, TY0, TY1, NX, NZ } from './geo.mjs'
/** Decode GSI elevation PNG → Float32 (NaN = no data). */
export async function demTile(f) {
  if (!fs.existsSync(f)) return null
  const { data, info } = await sharp(f).removeAlpha().raw().toBuffer({ resolveWithObject: true })
  const out = new Float32Array(info.width * info.height)
  for (let i = 0; i < out.length; i++) {
    const v = data[i * 3] * 65536 + data[i * 3 + 1] * 256 + data[i * 3 + 2]
    out[i] = v === 8388608 ? NaN : (v < 8388608 ? v : v - 16777216) * 0.01
  }
  return out
}
export async function loadDem(dir) {
  const h = new Float32Array(NX * NZ).fill(NaN)
  for (let tx = TX0; tx < TX1; tx++) for (let ty = TY0; ty < TY1; ty++) {
    const t = await demTile(`${dir}/dem1_${tx}_${ty}.png`); if (!t) continue
    for (let y = 0; y < 256; y++) h.set(t.subarray(y * 256, y * 256 + 256), ((ty - TY0) * 256 + y) * NX + (tx - TX0) * 256)
  }
  return h
}
