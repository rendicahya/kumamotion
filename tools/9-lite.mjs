// Half-size copies of the largest images for the light graphics settings and phones: a smaller download, and far less memory while unpacking.
// usage: node tools/9-lite.mjs   (reads public/data and public/tex, writes public/lite)
import sharp from 'sharp'; import { mkdirSync } from 'fs'
const P = 'public/', OUT = P + 'lite/'; mkdirSync(OUT, { recursive: true }); const open = f => sharp(P + f, { limitInputPixels: false })
{ // distance fields must stay exact, so four texels are averaged and stored without loss
  const { data: a, info: { width: w, height: h, channels: c } } = await open('data/splatA.webp').raw().toBuffer({ resolveWithObject: true }), W = w / 2, H = h / 2, o = Buffer.alloc(W * H * 3)
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) for (let k = 0; k < 3; k++) { const i = (y * 2 * w + x * 2) * c + k; o[(y * W + x) * 3 + k] = (a[i] + a[i + c] + a[i + w * c] + a[i + w * c + c] + 2) >> 2 }
  await sharp(o, { raw: { width: W, height: H, channels: 3 } }).webp({ lossless: true, effort: 5 }).toFile(OUT + 'splatA.webp')
}
const half = async (f, q, W) => { const m = await open(f).metadata(); await open(f).resize(W ?? m.width / 2).webp({ quality: q, effort: 5 }).toFile(OUT + f.split('/').pop()) }
await half('data/ortho.webp', 68, 3072)
for (const f of ['mat_a', 'shop_a', 'avatars', 'signs', 'veh']) await half(`tex/${f}.webp`, f === 'signs' ? 86 : 80)
