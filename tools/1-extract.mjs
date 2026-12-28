// Raw geodata → intermediate files in world metres. usage: node tools/1-extract.mjs <rawDir>
import fs from 'fs'; import zlib from 'zlib'
import { VectorTile } from '@mapbox/vector-tile'; import { PbfReader } from 'pbf'
import draco3d from 'draco3dgltf'; import sharp from 'sharp'
import { toXZ, NX, NZ, S, TX0, TX1, TY0, TY1, X0, X1, Z0, Z1 } from './geo.mjs'; import { loadDem } from './heights.mjs'
const R = process.argv[2], OUT = R + '/work'; fs.mkdirSync(OUT, { recursive: true })
const dem = await loadDem(R + '/tiles')
const demAt = (x, z) => { const i = Math.round((x - X0) / S), j = Math.round((z - Z0) / S); return i < 0 || j < 0 || i >= NX || j >= NZ ? NaN : dem[j * NX + i] }

// ---- PLATEAU road polygons (z16 tiles)
const U = 'https://assets.cms.plateau.reearth.io/assets/d7/01aedf-163f-4b8a-a82a-e9304a705054/43100_kumamoto-shi_city_2022_citygml_4_op_tran_mvt_lod1/16/'
const roads = []
for (let tx = Math.floor(TX0 / 2); tx < TX1 / 2; tx++) for (let ty = Math.floor(TY0 / 2); ty < TY1 / 2; ty++) {
  const f = `${R}/tiles/tran_${tx}_${ty}.mvt`
  if (!fs.existsSync(f)) { const r = await fetch(`${U}${tx}/${ty}.mvt`); if (!r.ok) { console.log('no tran', tx, ty); continue } fs.writeFileSync(f, Buffer.from(await r.arrayBuffer())) }
  const l = new VectorTile(new PbfReader(fs.readFileSync(f))).layers.Road; if (!l) continue
  const k = (512 * S) / l.extent, ox = (tx * 2 - TX0) * 256 * S + X0, oz = (ty * 2 - TY0) * 256 * S + Z0
  for (let i = 0; i < l.length; i++) roads.push(l.feature(i).loadGeometry().map(ring => ring.map(p => [ox + p.x * k, oz + p.y * k])))
}
fs.writeFileSync(OUT + '/roadpolys.json', JSON.stringify(roads)); console.log('road polys', roads.length)

// ---- PLATEAU LOD2 buildings
const dec = await draco3d.createDecoderModule()
const A = 6378137, E2 = 0.00669437999014
function ecef(x, y, z) { const p = Math.hypot(x, y), lon = Math.atan2(y, x); let lat = Math.atan2(z, p * (1 - E2)), h = 0; for (let i = 0; i < 6; i++) { const s = Math.sin(lat), n = A / Math.sqrt(1 - E2 * s * s); h = p / Math.cos(lat) - n; lat = Math.atan2(z, p * (1 - (E2 * n) / (n + h))) } return [lat * 180 / Math.PI, lon * 180 / Math.PI, h] }
const blds = new Map(), NORTH = [90, 91, 95, 96, 131, 132, 136, 137, 92, 93, 97, 98, 101, 103, 105, 106, 133, 134, 138, 139, 141, 142, 143, 144, 146, 147, 148, 151].map(n => 'kita' + n).concat([0, 1, 2, 3, 5, 9, 10, 14, 16].map(n => 'nishi' + n)), EAST = [82, 83, 84, 85, 92, 93, 94, 95, 98, 99, 100, 102, 103, 104, 105, 107, 108].map(n => 'higashi' + n).concat([100, 102].map(n => 'kita' + n))
for (const tile of [18, 19, 20, 21, 23, 24, 26, 27, 28, 29, 31, 32, 33, 34, 53, 54, 58, 59, 'nishi11', 'nishi12', 'nishi19', 'nishi20', 3, 5, 13, 15, 2, 4, 12, ...NORTH, ...EAST]) {
  const b = fs.readFileSync(`${R}/b${tile}.b3dm`); const fj = b.readUInt32LE(12), fb = b.readUInt32LE(16), bj = b.readUInt32LE(20), bb = b.readUInt32LE(24)
  const bt = JSON.parse(b.subarray(28 + fj + fb, 28 + fj + fb + bj)); const g = b.subarray(28 + fj + fb + bj + bb)
  const jl = g.readUInt32LE(12), j = JSON.parse(g.subarray(20, 20 + jl)), bin = g.subarray(20 + jl + 8), c = j.extensions.CESIUM_RTC.center
  for (const pr of j.meshes[0].primitives) {
    const ex = pr.extensions.KHR_draco_mesh_compression, bv = j.bufferViews[ex.bufferView]
    const d = new dec.Decoder(), buf = new dec.DecoderBuffer(); const arr = bin.subarray(bv.byteOffset || 0, (bv.byteOffset || 0) + bv.byteLength)
    buf.Init(new Int8Array(arr), arr.length); const m = new dec.Mesh(); d.DecodeBufferToMesh(buf, m)
    const np = m.num_points(), nf = m.num_faces()
    const get = (id) => { const a = d.GetAttributeByUniqueId(m, id), v = new dec.DracoFloat32Array(); d.GetAttributeFloatForAllPoints(m, a, v); const o = new Float32Array(v.size()); for (let i = 0; i < o.length; i++) o[i] = v.GetValue(i); return o }
    const P = get(ex.attributes.POSITION), B = get(ex.attributes._BATCHID); const w = new Float64Array(np * 3)
    for (let i = 0; i < np; i++) { const [la, lo, h] = ecef(c[0] + P[i * 3], c[1] - P[i * 3 + 2], c[2] + P[i * 3 + 1]); const [x, z] = toXZ(la, lo); w[i * 3] = x; w[i * 3 + 1] = h; w[i * 3 + 2] = z }
    const ia = new dec.DracoInt32Array()
    for (let f = 0; f < nf; f++) {
      d.GetFaceFromMesh(m, f, ia); const t = [ia.GetValue(0), ia.GetValue(1), ia.GetValue(2)], id = B[t[0]], key = bt.gml_id[id]
      let q = blds.get(key)
      if (!q) { const at = bt.attributes[id]; blds.set(key, q = { id: key, tile, cls: bt['bldg:class']?.[id], usage: bt['bldg:usage']?.[id], h: at['bldg:measuredHeight'], fl: bt['bldg:storeysAboveGround']?.[id], st: bt['uro:BuildingDetailAttribute_uro:buildingStructureType']?.[id], yr: at['bldg:yearOfConstruction'], name: bt['gml:name']?.[id], tri: [] }) }
      if (q.tile !== tile) continue
      for (const k of t) q.tri.push(w[k * 3], w[k * 3 + 1], w[k * 3 + 2])
    }
  }
}
let list = [...blds.values()], diffs = []
for (const q of list) { let zm = 1e9, cx = 0, cz = 0; const n = q.tri.length / 3; for (let i = 0; i < n; i++) { cx += q.tri[i * 3]; cz += q.tri[i * 3 + 2]; zm = Math.min(zm, q.tri[i * 3 + 1]) } q.cx = cx / n; q.cz = cz / n; q.y0 = zm; const g = demAt(q.cx, q.cz); if (!isNaN(g) && !NORTH.includes(q.tile) && !EAST.includes(q.tile) && q.cz > 6 * -256 * S) diffs.push(zm - g) } // measured on the first part of the map, so that it never shifts
diffs.sort((a, b) => a - b); const geoid = diffs[diffs.length >> 1]; console.log('buildings', list.length, 'geoid', geoid, diffs[diffs.length * .1 | 0], diffs[diffs.length * .9 | 0])
list = list.filter(q => q.cx > X0 - 420 && q.cx < X1 + 420 && q.cz > Z0 - 420 && q.cz < Z1 + 420)
for (const q of list) { q.y0 -= geoid; for (let i = 1; i < q.tri.length; i += 3) q.tri[i] -= geoid; q.tri = q.tri.map(v => Math.round(v * 100) / 100) }
const use = {}; for (const q of list) { const k = q.usage + '|' + q.st; use[k] = (use[k] || 0) + 1 } console.log(list.length, Object.entries(use).sort((a, b) => b[1] - a[1]).slice(0, 30), 'tris', list.reduce((a, q) => a + q.tri.length / 9, 0))
fs.writeFileSync(OUT + '/buildings.json', JSON.stringify(list))

// ---- ortho mosaic, half a metre per pixel
const comp = []; for (let x = TX0 * 2; x < TX1 * 2; x++) for (let y = TY0 * 2; y < TY1 * 2; y++) comp.push({ input: `${R}/tiles/o18_${x}_${y}.jpg`, left: (x - TX0 * 2) * 256, top: (y - TY0 * 2) * 256 })
await sharp({ create: { width: NX * 2, height: NZ * 2, channels: 3, background: '#000' } }).composite(comp).png().toFile(OUT + '/ortho.png')

// ---- debug overlay
const el = JSON.parse(fs.readFileSync(R + '/osm_all.json')).filter(e => e.type === 'way' && e.tags?.highway)
const nodes = new Map(); for (const e of JSON.parse(fs.readFileSync(R + '/osm_all.json'))) if (e.type === 'node') nodes.set(e.id, toXZ(e.lat, e.lon))
const px = ([x, z]) => `${((x - X0) / S).toFixed(1)},${((z - Z0) / S).toFixed(1)}`
let svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${NX}" height="${NZ}">`
for (const r of roads) svg += `<path d="${r.map(g => 'M' + g.map(px).join('L') + 'Z').join('')}" fill="#f0f" fill-opacity=".35" fill-rule="evenodd"/>`
for (const q of list) { let d = ''; for (let i = 0; i < q.tri.length; i += 9) d += 'M' + [0, 3, 6].map(k => px([q.tri[i + k], q.tri[i + k + 2]])).join('L') + 'Z'; svg += `<path d="${d}" fill="#0ff" fill-opacity=".45"/>` }
for (const w of el) svg += `<path d="M${w.nodes.filter(n => nodes.has(n)).map(n => px(nodes.get(n))).join('L')}" fill="none" stroke="#ff0" stroke-width="1"/>`
await sharp(OUT + '/ortho.png').resize(NX).composite([{ input: Buffer.from(svg + '</svg>'), limitInputPixels: false }]).toFile(R + '/../ref/overlay.png')
await sharp(R + '/../ref/overlay.png').extract({ left: 600, top: 880, width: 640, height: 500 }).resize(1600).toFile(R + '/../ref/overlay2.png')
