// The last step of every map build: stores the city tightly for the download. Everything before it works on the open form, in which 2-world writes the files.
// usage: node tools/23-pack.mjs [dir]          packs public/data (or dir/data and dir/lite) in place; refuses to do so twice
//        node tools/23-pack.mjs --open <dir>   writes world.bin and height.bin of the game in their open form, for the other tools to work on
// Pictures lose a little each time: change them from the ones in git from before they were packed (commit 7d80ad1), not from the packed ones.
import fs from 'fs'; import zlib from 'zlib'; import sharp from 'sharp'; import { isDeepStrictEqual } from 'util'
import { packWorld, readGround, unpackWorld, writeGround } from '../src/core/pack.ts'
const own = b => { const u = new Uint8Array(b); return u.buffer }, open = f => own(zlib.gunzipSync(fs.readFileSync(f))), gz = (b, strategy) => zlib.gzipSync(b, { level: 9, strategy }), KB = n => `${n >> 10} KB`, pic = f => sharp(fs.readFileSync(f), { limitInputPixels: false })
/** Row by row, each height as a step from the one before. */
const steps = (h, n) => { const s = new Int16Array(h.length); for (let i = 0; i < h.length; i++) s[i] = i % n ? h[i] - h[i - 1] : h[i]; return Buffer.from(s.buffer) }
if (process.argv[2] === '--open') {
  const D = process.argv[3]; fs.mkdirSync(D, { recursive: true }); const J = unpackWorld(open('public/data/world.bin')), h = new Int16Array(J.nx * J.nz); readGround(open('public/data/height.bin'), (y, r) => h.set(r, y * J.nx))
  fs.writeFileSync(D + '/world.bin', gz(Buffer.from(JSON.stringify(J)))); fs.writeFileSync(D + '/height.bin', gz(steps(h, J.nx))); process.exit()
}
const P = process.argv[2] ?? 'public', raw = open(P + '/data/world.bin'); if (new Uint8Array(raw)[0] !== 0x7b) throw new Error('packed already')
const J = JSON.parse(new TextDecoder().decode(raw)), N = J.nx, M = J.nz, said = [], put = (f, b) => { said.push(`${f} ${KB(fs.existsSync(P + '/' + f) ? fs.statSync(P + '/' + f).size : 0)} → ${KB(b.length)}`); fs.writeFileSync(P + '/' + f, b) }
const world = packWorld(J); if (!isDeepStrictEqual(unpackWorld(own(world)), J)) throw new Error('world.bin does not come back the same')
// The ground: exact on and beside the roads, where wheels would feel it, within a centimetre elsewhere. 100 m outside the built-up area one height in every 4 m is enough, but for water and roads.
const layer = f => { const s = new Int16Array(open(`${P}/data/${f}`)), o = new Int16Array(N * M); for (let i = 0, v = 0; i < o.length; i++) o[i] = v = i % N ? ((v + s[i]) << 16) >> 16 : s[i]; return o }, h = layer('height.bin'), wy = layer('water.bin'), { data: A } = await pic(P + '/lite/splatA.webp').raw().toBuffer({ resolveWithObject: true })
const bn = Math.ceil(N / 16), fine = new Uint8Array(bn * Math.ceil(M / 16)), slack = new Uint8Array(N * M)
for (let k = 0; k < fine.length; k++) { const x = J.x0 + (k % bn + .5) * 16 * J.s, z = J.z0 + (Math.floor(k / bn) + .5) * 16 * J.s; if (J.live.some(([a, b, c, d]) => Math.hypot(Math.max(a - x, x - c, 0), Math.max(b - z, z - d, 0)) <= 100)) fine[k] = 1 }
for (let i = 0; i < h.length; i++) { if (wy[i] || A[i * 3] > 127) fine[(Math.floor(i / N) >> 4) * bn + (i % N >> 4)] = 1; slack[i] = A[i * 3 + 1] > 127 - 1.5 * 21 ? 0 : 1 }
const ground = writeGround(h, N, M, fine, slack); { let off = 0, out = 0; readGround(own(ground), (y, r) => { for (let x = 0; x < N; x++) { const i = y * N + x, e = Math.abs(r[x] - h[i]); if (!fine[(y >> 4) * bn + (x >> 4)]) out = Math.max(out, e); else if (e > slack[i]) off++ } }); if (off) throw new Error(`${off} heights do not come back`); said.push(`ground: at most ${out} cm off far outside`) }
const near = (f, q) => pic(f).webp({ lossless: true, nearLossless: true, quality: q, effort: 5 }).toBuffer(), lB = pic(P + '/data/splatB.webp'), oW = Math.round((await pic(P + '/data/ortho.webp').metadata()).width * .7 / 256) * 256
const [a, b, c, d] = await Promise.all([near(P + '/data/splatA.webp', 80), near(P + '/lite/splatA.webp', 80), lB.resize(N / 2).webp({ quality: 82, effort: 5 }).toBuffer(), pic(P + '/data/ortho.webp').resize(oW).webp({ quality: 72, effort: 5 }).toBuffer()])
put('data/world.bin', gz(world)); put('data/height.bin', gz(ground, zlib.constants.Z_HUFFMAN_ONLY)); put('data/splatA.webp', a); put('lite/splatA.webp', b); put('lite/splatB.webp', c); put('data/ortho.webp', d); console.log(said.join('\n'))
