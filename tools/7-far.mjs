// Surrounding relief: z14 (≈14 km) and z11 (≈115 km) rings → small height grids + aerial textures. usage: node tools/7-far.mjs <rawDir>
import fs from 'fs'; import zlib from 'zlib'; import sharp from 'sharp'; import { TX0, TX1, TY0, TY1, S } from './geo.mjs'
const R = process.argv[2] + '/tiles', OUT = 'public/data'
const files = fs.readdirSync(R); const CX = (TX0 + TX1) / 2, CY = (TY0 + TY1) / 2
async function ring(name, hp, op, z, G, tex) {
  const k = 2 ** (17 - z), tx = files.filter(f => f.startsWith(hp)).map(f => f.replace(/\.\w+$/, '').split('_').slice(1).map(Number)); console.log(name, tx.length, files.find(f => f.startsWith(hp)), files.find(f => f.startsWith(op)))
  const xs = tx.map(t => t[t.length - 2]), ys = tx.map(t => t[t.length - 1]), x0 = Math.min(...xs), y0 = Math.min(...ys), n = Math.max(...xs) - x0 + 1
  const W = n * 256, H = new Float32Array(W * W), comp = []; const ext = (p, x, y) => files.find(f => f.startsWith(p) && f.replace(/\.\w+$/, '').endsWith(`${x}_${y}`))
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const f = ext(hp, x0 + i, y0 + j), o = ext(op, x0 + i, y0 + j); if (f && fs.statSync(R + '/' + f).size > 100) try { const b = await sharp(R + '/' + f).removeAlpha().raw().toBuffer(); for (let y = 0; y < 256; y++) for (let x = 0; x < 256; x++) { const q = (y * 256 + x) * 3, v = b[q] * 65536 + b[q + 1] * 256 + b[q + 2]; H[(j * 256 + y) * W + i * 256 + x] = v === 8388608 ? 0 : (v < 8388608 ? v : v - 16777216) * .01 } } catch { /* sea tile */ } if (o && fs.statSync(R + '/' + o).size > 100) comp.push({ input: R + '/' + o, left: i * 256, top: j * 256 }) }
  await sharp({ create: { width: W, height: W, channels: 3, background: '#28465a' } }).composite(comp).png().toFile(R + '/../work/' + name + '.png'); await sharp(R + '/../work/' + name + '.png').resize(tex).webp({ quality: 74 }).toFile(`${OUT}/${name}.webp`)
  const o = new Int16Array(G * G), st = W / G; for (let j = 0; j < G; j++) { let pv = 0; for (let i = 0; i < G; i++) { let s = 0, c = 0; for (let y = Math.floor(j * st); y < (j + 1) * st; y++) for (let x = Math.floor(i * st); x < (i + 1) * st; x++) { s += H[y * W + x]; c++ } const v = Math.round(s / c * 10); o[j * G + i] = v - pv; pv = v } }
  fs.writeFileSync(`${OUT}/${name}.bin`, zlib.gzipSync(Buffer.from(o.buffer), { level: 9 })); const u = k * 256 * S // metres per tile
  return { g: G, x: (x0 - CX / k) * u, z: (y0 - CY / k) * u, size: n * u }
}
const j = { mid: await ring('mid', 'md_', 'mo_', 14, 224, 1536), far: await ring('far', 'fd_', 'fo_', 11, 224, 1024) }; fs.writeFileSync('src/data/far.json', JSON.stringify(j)); console.log(j)
