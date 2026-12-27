// The city map as one picture for phones, which hold only a part of the city: node tools/play.mjs . tools/10-map.mjs (after every change to the map data)
import sharp from 'sharp'
export default async ({ p }) => {
  const b = await p.evaluate(() => new Promise(ok => K.mapImg.toBlob(async b => { const r = new FileReader(); r.onload = () => ok(r.result.split(',')[1]); r.readAsDataURL(b) }, 'image/png'))), i = sharp(Buffer.from(b, 'base64'), { limitInputPixels: false }), { width } = await i.metadata()
  const w = Math.round(width / 1.2 / 2); await i.resize(w).webp({ quality: 82, effort: 6 }).toFile('public/lite/map.webp'); console.log('lite/map.webp', w)
}
