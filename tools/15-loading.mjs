// Pictures for the loading screen, taken in the game itself. usage: node tools/15-loading.mjs <folder with castle.jpg, tori.jpg, …>
// Writes public/load/*.webp (…-s for phones) and prints tiny previews that go into index.html.
import { mkdirSync, statSync } from 'fs'; import sharp from 'sharp'
const [, , dir] = process.argv, out = 'public/load'; mkdirSync(out, { recursive: true })
for (const n of ['castle', 'tori', 'sakura', 'kokai', 'mizu', 'goko', 'bridge', 'snow']) {
  const s = () => sharp(`${dir}/${n}.jpg`); await s().resize(1600, 900, { fit: 'cover' }).webp({ quality: 74, effort: 6 }).toFile(`${out}/${n}.webp`); await s().resize(960, 540, { fit: 'cover' }).webp({ quality: 68, effort: 6 }).toFile(`${out}/${n}-s.webp`)
  console.log(n, statSync(`${out}/${n}.webp`).size >> 10, statSync(`${out}/${n}-s.webp`).size >> 10, 'KB', (await s().resize(24, 14, { fit: 'fill' }).webp({ quality: 40, effort: 6 }).toBuffer()).toString('base64')) }
