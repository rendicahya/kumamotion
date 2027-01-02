// Hair: the cards of the Rocketbox figures have a front and a back of their own, and 8-avatars merged the two, so that their normals cancelled out and left patches of black and grey.
// It also painted their textures over black, so that what should be see-through between the strands was black as well.
// Keeps one of the two sides, gives it smooth normals that follow the head, makes lighter copies for the distance, and gives the textures their alpha back without packing the colours again.
// Changes public/data/avatars.bin, public/tex/avatars.webp and public/lite/avatars.webp in place. Run after 24-hands and 9-lite. Usage: node tools/25-hair.mjs <dir with <avatar>.tga, the *_opacity_color.tga of each>
import fs from 'fs'; import { gunzipSync, gzipSync } from 'zlib'; import sharp from 'sharp'; import { MeshoptSimplifier as MS } from 'meshoptimizer'
await MS.ready; const F = 'public/data/avatars.bin', HAIR = 2, HEAD = 5, raw = gunzipSync(fs.readFileSync(F)), hl = raw.readUInt32LE(0), H = JSON.parse(raw.subarray(4, 4 + hl).toString()), ab = raw.buffer.slice(raw.byteOffset + 4 + hl, raw.byteOffset + raw.length)
if (H.hair) throw new Error('has its hair done already'); H.hair = 1
const T = { q: Int16Array, r: Float32Array, rest: Float32Array, p: Int16Array, n: Int8Array, u: Uint16Array, l: Uint8Array, bi: Uint8Array, bw: Uint8Array, i: Uint16Array, hj: Int16Array, hv: Uint16Array, hb: Uint8Array, hw: Uint8Array }, open = (k, r) => new T[k](ab, r[0], r[1]).slice()
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], unit = a => { const l = Math.hypot(...a) || 1; return a.map(v => v / l) }
for (const c of H.clips) for (const k of ['q', 'r']) c[k] = open(k, c[k])
for (const A of H.avatars) {
  for (const k in T) if (k === 'i') A.i = A.i.map(r => open('i', r)); else if (A[k]) A[k] = open(k, A[k])
  const P = v => [A.p[v * 3] / 1e4, A.p[v * 3 + 1] / 1e4, A.p[v * 3 + 2] / 1e4], at = v => A.p.subarray(v * 3, v * 3 + 3).join(), isHair = v => A.l[v * 4 + 1] === HAIR, tris = (I, hair) => { const o = []; for (let i = 0; i < I.length; i += 3) if (isHair(I[i]) === hair) o.push([I[i], I[i + 1], I[i + 2]]); return o }
  const cards = tris(A.i[0], true); if (!cards.length) { console.log(A.name.padEnd(19), 'no hair of its own'); continue }
  // the middle of the head, and below it the line of the neck: hair faces away from there
  const mid = [0, 0, 0]; { let n = 0; for (let v = 0; v < A.nv; v++) if (A.bi[v * 4] === HEAD && A.bw[v * 4] > 200 && !isHair(v)) { P(v).forEach((x, j) => { mid[j] += x }); n++ } for (let j = 0; j < 3; j++) mid[j] /= n } const away = p => unit([p[0] - mid[0], Math.max(0, p[1] - mid[1]), p[2] - mid[2]])
  // one of each pair back to back is kept, and every triangle has its say in the normals with the side that faces away from the head
  const pair = new Map(); for (const t of cards) { const k = t.map(at).sort().join('|'); if (!pair.has(k)) pair.set(k, t) } const out = [...pair.values()], sum = new Map()
  for (const t of out) { const q = cross(sub(P(t[1]), P(t[0])), sub(P(t[2]), P(t[0]))), c = [0, 1, 2].map(j => (P(t[0])[j] + P(t[1])[j] + P(t[2])[j]) / 3), k = dot(q, away(c)) < 0 ? -1 : 1; for (const v of t) { const s = sum.get(at(v)) ?? [0, 0, 0]; q.forEach((x, j) => { s[j] += x * k }); sum.set(at(v), s) } }
  for (const v of new Set(out.flat())) { const a = away(P(v)), c = unit(sum.get(at(v))), k = unit([0, 1, 2].map(j => c[j] * .45 + a[j] * .55)); k.forEach((x, j) => { A.n[v * 4 + j] = Math.round(x * 127) }) }
  // lighter copies: the hair by itself, so that none of it is left as loose shards
  const I = new Uint32Array(out.flat()), pos = Float32Array.from(A.p, v => v / 1e4), uv = Float32Array.from(A.u, v => v / 65535), thin = (k, er) => [...MS.simplifyWithAttributes(I, pos, 3, uv, 2, [.3, .3], null, Math.ceil(I.length / 3 * k) * 3, er, [])[0]], was = A.i.map(x => tris(x, true).length)
  A.i = A.i.map((x, l) => Uint16Array.from([...tris(x, false).flat(), ...l === 0 ? I : thin([0, .4, .2][l], [0, .08, .3][l])])); console.log(A.name.padEnd(19), 'triangles', was.join('/'), '->', A.i.map(x => tris(x, true).length).join('/'))
}
// ---------- alpha: the colours stay as they are, multiplied with it
const D = process.argv[2], GRID = 5120, CELL = 512, mask = Buffer.alloc(GRID * GRID, 255), alphaOf = async f => { // of a TGA, as CELL x CELL
  const b = fs.readFileSync(f), w = b.readUInt16LE(12), h = b.readUInt16LE(14), top = b[17] & 32, o = Buffer.alloc(w * h); if (b[2] !== 2 || b[16] !== 32) throw new Error(f + ': not a plain 32-bit TGA'); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) o[(top ? y : h - 1 - y) * w + x] = b[18 + b[0] + (y * w + x) * 4 + 3]
  return sharp(o, { raw: { width: w, height: h, channels: 1 } }).resize(CELL, CELL).toColourspace('b-w').raw().toBuffer() }
for (const A of H.avatars) { const v = Array.from({ length: A.nv }, (_, i) => i).find(i => A.l[i * 4 + 1] === HAIR); if (v === undefined) continue; const l = A.l[v * 4], x0 = l % H.cols * 1024 + (A.u[v * 2] > 32767 ? CELL : 0), y0 = Math.floor(l / H.cols) * 1024 + (A.u[v * 2 + 1] > 32767 ? CELL : 0), a = await alphaOf(`${D}/${A.name}.tga`); for (let y = 0; y < CELL; y++) a.copy(mask, (y0 + y) * GRID + x0, y * CELL, (y + 1) * CELL) }
const part = (b, id) => { for (let p = 12; p < b.length;) { const n = b.readUInt32LE(p + 4); if (b.toString('latin1', p, p + 4) === id) return b.subarray(p, p + 8 + n + (n & 1)); p += 8 + n + (n & 1) } throw new Error('no ' + id) }
for (const [f, W] of [['public/tex/avatars.webp', GRID], ['public/lite/avatars.webp', GRID / 2]]) {
  const big = sharp(mask, { raw: { width: GRID, height: GRID, channels: 1 }, limitInputPixels: false }), a = await big.resize(W, W).toColourspace('b-w').raw().toBuffer(), px = Buffer.alloc(W * W * 4); for (let i = 0; i < W * W; i++) px[i * 4 + 3] = a[i]
  const was = fs.readFileSync(f), m = await sharp(px, { raw: { width: W, height: W, channels: 4 }, limitInputPixels: false }).webp({ quality: 1, alphaQuality: 5, effort: 4 }).toBuffer(), x = Buffer.alloc(18); x.write('VP8X'); x.writeUInt32LE(10, 4); x[8] = 16; x.writeUIntLE(W - 1, 12, 3); x.writeUIntLE(W - 1, 15, 3)
  const body = Buffer.concat([Buffer.from('WEBP'), x, part(m, 'ALPH'), part(was, 'VP8 ')]), top = Buffer.from('RIFF    '); top.writeUInt32LE(body.length, 4); fs.writeFileSync(f, Buffer.concat([top, body])); console.log(f, was.length >> 10, 'KB ->', fs.statSync(f).size >> 10, 'KB')
}
const chunks = []; let off = 0; const put = a => { const b = Buffer.from(a.buffer, a.byteOffset, a.byteLength), pad = (4 - b.length % 4) % 4, o = [off, a.length]; chunks.push(b, Buffer.alloc(pad)); off += b.length + pad; return o }
for (const c of H.clips) for (const k of ['q', 'r']) c[k] = put(c[k]); for (const A of H.avatars) for (const k in T) if (k === 'i') A.i = A.i.map(put); else if (A[k]) A[k] = put(A[k])
let js = Buffer.from(JSON.stringify(H)); js = Buffer.concat([js, Buffer.alloc((4 - js.length % 4) % 4, 32)]); const h4 = Buffer.alloc(4); h4.writeUInt32LE(js.length); const was = fs.statSync(F).size; fs.writeFileSync(F, gzipSync(Buffer.concat([h4, js, ...chunks]), { level: 9 })); console.log(was >> 10, 'KB ->', fs.statSync(F).size >> 10, 'KB')
