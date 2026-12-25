// PBR ground/material array + painted Japanese facade array. usage: node tools/3-textures.mjs <rawDir>
import fs from 'fs'; import sharp from 'sharp'
const R = process.argv[2], D = R + '/ph', OUT = 'public/tex'; fs.mkdirSync(D, { recursive: true }); fs.mkdirSync(OUT, { recursive: true })
// ------------------------------------------------ Poly Haven (CC0) → material array
const MATS = ['asphalt_04', 'pavement_03', 'granite_tile', 'leafy_grass', 'sandy_gravel', 'concrete_floor_worn_001', 'japanese_stone_wall', 'withered_grass', 'grey_roof_tiles', 'white_plaster_02', 'japanese_wooden_wall', 'concrete_wall_008']
const SZ = 1024
async function dl(id, map) {
  const f = `${D}/${id}_${map}.jpg`; if (fs.existsSync(f)) return f
  const j = await (await fetch('https://api.polyhaven.com/files/' + id)).json(); const key = { diff: ['Diffuse', 'diff', 'col'], nor: ['nor_gl'], arm: ['arm'], rough: ['Rough', 'rough'], ao: ['AO', 'ao'] }[map].find(k => j[k]); if (!key) return null
  const url = j[key]['1k'].jpg.url; fs.writeFileSync(f, Buffer.from(await (await fetch(url)).arrayBuffer())); return f
}
if (!process.argv.includes('--facades')) {
  const alb = [], nrm = []; const means = {}
  for (const [i, id] of MATS.entries()) {
    const d = await sharp(await dl(id, 'diff')).resize(SZ, SZ).removeAlpha().raw().toBuffer(), n = await sharp(await dl(id, 'nor')).resize(SZ, SZ).removeAlpha().raw().toBuffer()
    const af = await dl(id, 'arm'); let ao, ro; if (af) { const a = await sharp(af).resize(SZ, SZ).removeAlpha().raw().toBuffer(); ao = (k) => a[k * 3]; ro = (k) => a[k * 3 + 1] } else { const r = await sharp(await dl(id, 'rough')).resize(SZ, SZ).removeAlpha().raw().toBuffer(); ao = () => 255; ro = (k) => r[k * 3] }
    const A = Buffer.alloc(SZ * SZ * 3), M = Buffer.alloc(SZ * SZ * 3); const m = [0, 0, 0]
    for (let k = 0; k < SZ * SZ; k++) { const o = .55 + .45 * ao(k) / 255; for (let c = 0; c < 3; c++) { const v = d[k * 3 + c] * o; A[k * 3 + c] = v; m[c] += v } M[k * 3] = n[k * 3]; M[k * 3 + 1] = n[k * 3 + 1]; M[k * 3 + 2] = ro(k) }
    means[id] = m.map(v => +(v / SZ / SZ / 255).toFixed(4)); alb.push({ input: A, raw: { width: SZ, height: SZ, channels: 3 }, left: 0, top: i * SZ }); nrm.push({ input: M, raw: { width: SZ, height: SZ, channels: 3 }, left: 0, top: i * SZ })
  }
  const cv = { create: { width: SZ, height: SZ * MATS.length, channels: 3, background: '#000' } }
  await sharp(cv).composite(alb).webp({ quality: 78 }).toFile(OUT + '/mat_a.webp'); await sharp(cv).composite(nrm).webp({ quality: 82 }).toFile(OUT + '/mat_n.webp')
  fs.writeFileSync('src/data/matMeans.json', JSON.stringify({ order: MATS, means })); console.log(means)
}

// ------------------------------------------------ facades: 2 bays × 2 floors per tile
const Q = 1024, F = 512 // painted at 2x
let sd = 1; const rnd = () => { sd = (sd * 48271) % 2147483647; return sd / 2147483647 }
const vn = (() => { const g = new Float32Array(65536).map(() => Math.random()); let s = 9; for (let i = 0; i < 65536; i++) { s = (s * 16807) % 2147483647; g[i] = s / 2147483647 } return (x, y, p) => { const xi = Math.floor(x), yi = Math.floor(y), u = x - xi, v = y - yi, a = u * u * (3 - 2 * u), b = v * v * (3 - 2 * v), h = (i, j) => g[((((i % p) + p) % p) * 157 + (((j % p) + p) % p) * 4001) & 65535]; return (h(xi, yi) * (1 - a) + h(xi + 1, yi) * a) * (1 - b) + (h(xi, yi + 1) * (1 - a) + h(xi + 1, yi + 1) * a) * b } })()
const fbm = (x, y, p) => vn(x * p, y * p, p) * .5 + vn(x * p * 2, y * p * 2, p * 2) * .3 + vn(x * p * 4, y * p * 4, p * 4) * .2
class Paint {
  constructor() { this.c = new Float32Array(Q * Q * 3).fill(.7); this.h = new Float32Array(Q * Q); this.r = new Float32Array(Q * Q).fill(.85); this.m = new Float32Array(Q * Q) }
  // x,y,w,h in 0..1 tile units (y up from tile bottom). o: {c,h,r,m}
  rect(x, y, w, h, o) { const x0 = Math.round(x * Q), x1 = Math.round((x + w) * Q), y0 = Math.round((1 - y - h) * Q), y1 = Math.round((1 - y) * Q); for (let j = y0; j < y1; j++) for (let i = x0; i < x1; i++) { const k = (((j % Q) + Q) % Q) * Q + (((i % Q) + Q) % Q); if (o.c) for (let c = 0; c < 3; c++) this.c[k * 3 + c] = o.c[c] * (o.n ? 1 + (fbm(i / Q, j / Q, 16) - .5) * o.n : 1); if (o.h !== undefined) this.h[k] = o.h; if (o.dh) this.h[k] += o.dh; if (o.r !== undefined) this.r[k] = o.r; if (o.m !== undefined) this.m[k] = o.m } }
  each(f) { for (let j = 0; j < Q; j++) for (let i = 0; i < Q; i++) f(j * Q + i, i / Q, 1 - (j + .5) / Q) }
  tiles(tw, th, { g = .0022, d = .5, v = .08, brick = false, dark = .72 } = {}) { this.each((k, x, y) => { if (this.m[k] > 0) return; const row = Math.floor(y / th), ox = brick && row & 1 ? tw / 2 : 0, u = ((x + ox) % tw), w = y % th, gr = u < g || w < g; const id = Math.floor((x + ox) / tw) * 73 + row * 151; const n = ((Math.sin(id * 12.9898) * 43758.5) % 1 + 1) % 1; const s = gr ? dark : 1 + (n - .5) * v; for (let c = 0; c < 3; c++) this.c[k * 3 + c] *= s; if (gr) { this.h[k] -= d } }) }
  window(x, y, w, h, { frame = [.75, .76, .77], fw = .007, split = 2, rail = 0, sill = true, depth = 9, grille = false } = {}) {
    if (sill) this.rect(x - .008, y - .012, w + .016, .012, { c: frame.map(v => v * .95), h: 3, r: .5, m: .5 })
    this.rect(x, y, w, h, { c: frame, h: -depth + 2.5, r: .4, m: .5 }); const pw = (w - fw * (split + 1)) / split
    for (let i = 0; i < split; i++) { const px = x + fw + i * (pw + fw), bump = split === 2 && i ? .8 : 0; if (rail) { const lh = h * rail; this.rect(px, y + fw, pw, lh - fw, { c: [.06, .07, .08], h: -depth + bump, r: .06, m: 1 }); this.rect(px, y + lh + fw, pw, h - lh - fw * 2, { c: [.06, .07, .08], h: -depth + bump, r: .06, m: 1 }) } else this.rect(px, y + fw, pw, h - fw * 2, { c: [.06, .07, .08], h: -depth + bump, r: .06, m: 1 }) }
    if (grille) for (let i = 1; i < 12; i++) this.rect(x + (w * i) / 12, y, .003, h, { c: [.6, .6, .6], h: 1, r: .4, m: .5 })
  }
  weather(a = 1) { // rain streaks below horizontal ledges + grime
    const st = new Float32Array(Q); for (let i = 0; i < Q; i++) { let v = 0; for (let j = 0; j < Q * 2; j++) { const k = (j % Q) * Q + i, u = ((j % Q) - 1 + Q) % Q * Q + i; if (this.h[u] - this.h[k] > 1.5 && this.m[k] < .4) v = Math.max(v, .5 + fbm(i / Q, .3, 64) * .8); v *= .9965; if (j >= Q && this.m[k] < .4) { const s = 1 - a * .16 * v * fbm(i / Q, j / Q, 48); for (let c = 0; c < 3; c++) this.c[k * 3 + c] *= s } } }
    this.each((k, x, y) => { if (this.m[k] > .8) return; const s = 1 - a * .2 * Math.max(0, fbm(x, y, 5) - .42) + (fbm(x, y, 64) - .5) * .05; for (let c = 0; c < 3; c++) this.c[k * 3 + c] *= s; this.r[k] = Math.min(1, this.r[k] + (fbm(x, y, 32) - .5) * .12) })
  }
  out(str = 1) {
    // AO from blurred height
    const bl = (s, r) => { const t = new Float32Array(Q * Q), o = new Float32Array(Q * Q), n = 2 * r + 1; for (let y = 0; y < Q; y++) { let a = 0; for (let x = -r; x <= r; x++) a += s[y * Q + ((x + Q) % Q)]; for (let x = 0; x < Q; x++) { t[y * Q + x] = a / n; a += s[y * Q + ((x + r + 1) % Q)] - s[y * Q + ((x - r + Q) % Q)] } } for (let x = 0; x < Q; x++) { let a = 0; for (let y = -r; y <= r; y++) a += t[((y + Q) % Q) * Q + x]; for (let y = 0; y < Q; y++) { o[y * Q + x] = a / n; a += t[((y + r + 1) % Q) * Q + x] - t[((y - r + Q) % Q) * Q + x] } } return o }
    const b = bl(bl(this.h, 10), 10), A = Buffer.alloc(F * F * 4), M = Buffer.alloc(F * F * 4), q = (v) => Math.max(0, Math.min(255, Math.round(v)))
    for (let j = 0; j < F; j++) for (let i = 0; i < F; i++) { let c = [0, 0, 0], nx = 0, ny = 0, r = 0, m = 0, ao = 0; for (let a = 0; a < 2; a++) for (let e = 0; e < 2; e++) { const y = j * 2 + a, x = i * 2 + e, k = y * Q + x, dx = this.h[y * Q + ((x + 1) % Q)] - this.h[y * Q + ((x - 1 + Q) % Q)], dy = this.h[((y + 1) % Q) * Q + x] - this.h[((y - 1 + Q) % Q) * Q + x], o = Math.max(.35, Math.min(1, 1 - Math.max(0, b[k] - this.h[k]) * .055)); for (let z = 0; z < 3; z++) c[z] += this.c[k * 3 + z] * (this.m[k] > .9 ? 1 : o) / 4; const L = Math.hypot(dx * .18 * str, dy * .18 * str, 1); nx += -dx * .18 * str / L / 4; ny += dy * .18 * str / L / 4; r += this.r[k] / 4; m += this.m[k] / 4; ao += o / 4 }
      const k = (j * F + i) * 4; for (let z = 0; z < 3; z++) A[k + z] = q(Math.pow(Math.max(0, c[z]), 1 / 2.2) * 255); A[k + 3] = q(m * 255); M[k] = q(127.5 + nx * 127.5); M[k + 1] = q(127.5 + ny * 127.5); M[k + 2] = q(r * 255); M[k + 3] = q(ao * 255) }
    return [A, M]
  }
}
const layers = []; const add = (name, f, w = 1, str = 1) => { sd = layers.length * 977 + 13; const p = new Paint(); f(p); p.weather(w); layers.push([name, p.out(str)]) }
const W4 = (p, f) => { for (let b = 0; b < 2; b++) for (let l = 0; l < 2; l++) f(b * .5, l * .5, b + l * 2) } // bay origin
const wall = (p, c = [.78, .77, .75], n = .1) => p.rect(0, 0, 1, 1, { c, h: 0, r: .88, m: 0, n })
add('mansion', p => { wall(p); p.tiles(.0156, .0078, { v: .1, d: .4 }); W4(p, (x, y) => { p.window(x + .05, y + .03, .4, .3, { split: 2, frame: [.72, .73, .74] }); p.rect(x + .46, y + .1, .025, .05, { c: [.8, .8, .8], h: 3, r: .5, m: .5 }) }) })
add('ribbon', p => { wall(p, [.8, .8, .79]); for (const y of [0, .5]) { p.rect(0, y + .14, 1, .235, { c: [.35, .36, .38], h: -7, r: .4, m: .5 }); for (let i = 0; i < 6; i++) p.rect(i / 6 + .005, y + .15, 1 / 6 - .01, .215, { c: [.06, .07, .08], h: -9, r: .05, m: 1 }); p.rect(0, y + .122, 1, .018, { c: [.7, .7, .69], h: 4, r: .6, m: 0 }); for (let i = 0; i < 4; i++) p.rect(i / 4, y - .125, .0025, .247, { dh: -2, c: [.45, .45, .45] }) } })
add('punched', p => { wall(p, [.8, .78, .74]); p.tiles(.03125, .0156, { v: .07 }); W4(p, (x, y) => { p.window(x + .07, y + .13, .165, .22, { split: 1, frame: [.3, .3, .31] }); p.window(x + .265, y + .13, .165, .22, { split: 1, frame: [.3, .3, .31] }) }) })
add('darkglass', p => { p.rect(0, 0, 1, 1, { c: [.05, .07, .09], h: 0, r: .04, m: 1 }); for (let i = 0; i < 4; i++) p.rect(i / 4 - .005, 0, .01, 1, { c: [.16, .17, .18], h: 4, r: .3, m: .5 }); for (const y of [0, .5]) { p.rect(0, y, 1, .1, { c: [.1, .12, .14], h: 1, r: .12, m: .5 }); p.rect(0, y + .1, 1, .006, { c: [.2, .2, .21], h: 3, r: .3, m: .5 }); p.rect(0, y - .003, 1, .006, { c: [.2, .2, .21], h: 3, r: .3, m: .5 }) } }, .3)
add('cityhall', p => { wall(p, [.4, .32, .27], .15); p.tiles(.02, .01, { v: .18, brick: true }); for (const y of [0, .5]) { p.rect(0, y + .13, 1, .25, { c: [.2, .18, .17], h: -14, r: .5, m: .5 }); for (let i = 0; i < 4; i++) p.rect(i / 4 + .012, y + .14, .226, .23, { c: [.06, .07, .08], h: -16, r: .06, m: 1 }); p.rect(0, y + .09, 1, .035, { c: [.82, .8, .76], h: 6, r: .8, m: .5 }) } })
add('metalpanel', p => { wall(p, [.8, .81, .82], .03); p.each(k => { p.r[k] = .42 }); for (let i = 0; i < 4; i++) p.rect(i / 4, 0, .004, 1, { dh: -4, c: [.4, .4, .42] }); for (let i = 0; i < 4; i++) p.rect(0, i / 4, 1, .004, { dh: -4, c: [.4, .4, .42] }) }, .8)
add('department', p => { wall(p, [.86, .85, .82], .05); for (let i = 0; i < 4; i++) { p.rect(i / 4, 0, .004, 1, { dh: -2, c: [.55, .54, .52] }); for (const y of [0, .5]) { p.rect(i / 4 + .045, y + .1, .16, .29, { c: [.62, .61, .59], h: -10, r: .7, m: .5 }); p.rect(i / 4 + .06, y + .11, .13, .27, { c: [.05, .06, .07], h: -14, r: .06, m: 1 }) } } for (const y of [0, .5]) p.rect(0, y, 1, .004, { dh: -2, c: [.55, .54, .52] }) })
add('oldconcrete', p => { wall(p, [.68, .67, .63], .22); W4(p, (x, y, i) => { p.window(x + .08, y + .15, .2, .19, { split: 2, frame: [.55, .56, .57] }); if (i % 3 === 0) { p.window(x + .34, y + .2, .09, .13, { split: 1, frame: [.55, .56, .57], grille: true }) } p.rect(x + .455, y, .012, .5, { c: [.6, .59, .55], h: 5, r: .6, m: 0 }) }) }, 2.2)
add('siding', p => { wall(p, [.8, .77, .7], .06); for (let i = 0; i < 24; i++) p.rect(0, i / 24, 1, .004, { dh: -2.5, c: [.52, .5, .45] }); W4(p, (x, y, i) => { if (i % 2 === 0) p.window(x + .12, y + .12, .26, .24, { split: 2, frame: [.82, .82, .82] }); else p.window(x + .2, y + .18, .11, .16, { split: 1, frame: [.82, .82, .82], grille: i === 3 }) }) }, .9)
add('machiya', p => { wall(p, [.75, .72, .64], .1); for (const y of [0, .5]) { p.rect(0, y, 1, .1, { c: [.24, .16, .11], h: 1, r: .8, m: .5, n: .4 }); for (const x of [0, .5]) p.rect(x - .012, y, .024, .5, { c: [.22, .15, .1], h: 4, r: .8, m: .5, n: .4 }); p.rect(0, y + .47, 1, .03, { c: [.22, .15, .1], h: 4, r: .8, m: .5, n: .4 }) } W4(p, (x, y) => { p.window(x + .09, y + .13, .32, .26, { split: 2, frame: [.2, .14, .1] }); for (let i = 0; i < 14; i++) p.rect(x + .1 + i * .0222, y + .135, .006, .25, { c: [.26, .17, .11], h: 2, r: .8, m: .5 }) }) }, 1)
add('curtainblue', p => { p.rect(0, 0, 1, 1, { c: [.05, .09, .12], h: 0, r: .03, m: 1 }); for (let i = 0; i < 8; i++) p.rect(i / 8 - .003, 0, .006, 1, { c: [.72, .74, .76], h: 5, r: .3, m: .5 }); for (const y of [0, .5]) { p.rect(0, y + .0, 1, .075, { c: [.4, .52, .56], h: 1, r: .1, m: .5 }); p.rect(0, y + .075, 1, .005, { c: [.7, .72, .74], h: 4, r: .3, m: .5 }) } }, .2)
add('alcblank', p => { wall(p, [.78, .77, .74], .08); for (let i = 0; i < 4; i++) p.rect(i / 4, 0, .003, 1, { dh: -3, c: [.5, .5, .48] }); for (const y of [0, .5]) p.rect(0, y, 1, .003, { dh: -3, c: [.5, .5, .48] }) }, 2)
add('sideWin', p => { wall(p, [.77, .76, .73], .1); for (let i = 0; i < 4; i++) p.rect(i / 4, 0, .003, 1, { dh: -2, c: [.5, .5, .48] }); W4(p, (x, y, i) => { if (i % 2 === 0) p.window(x + .17, y + .16, .13, .17, { split: 1, frame: [.62, .63, .64] }); else { p.rect(x + .2, y + .32, .035, .035, { c: [.7, .7, .7], h: 5, r: .4, m: .5 }) } }) }, 1.8)
add('hotel', p => { wall(p, [.82, .78, .71], .06); p.tiles(.04, .02, { v: .05, d: .3 }); W4(p, (x, y) => { p.window(x + .13, y + .12, .24, .25, { split: 1, frame: [.42, .4, .38] }); p.rect(x, y + .44, .5, .02, { c: [.62, .58, .52], h: 4, r: .8, m: 0 }) }) }, .8)
add('bricktile', p => { wall(p, [.62, .42, .33], .14); p.tiles(.0208, .0104, { v: .22, brick: true }); W4(p, (x, y) => { p.window(x + .06, y + .04, .38, .3, { split: 2, frame: [.68, .69, .7] }) }) }, .9)
add('fins', p => { p.rect(0, 0, 1, 1, { c: [.05, .06, .07], h: -12, r: .05, m: 1 }); for (const y of [0, .5]) p.rect(0, y, 1, .12, { c: [.3, .31, .32], h: -4, r: .5, m: .5 }); for (let i = 0; i < 12; i++) p.rect(i / 12, 0, .022, 1, { c: [.72, .71, .69], h: 6, r: .5, m: 0 }) }, .6)
const n = layers.length, px = F * F * n
// alpha is stored as a separate RGB image: browsers premultiply on decode and would destroy colour under alpha 0
const ab = Buffer.concat(layers.map(l => l[1][0])), nb = Buffer.concat(layers.map(l => l[1][1])), a3 = Buffer.alloc(px * 3), n3 = Buffer.alloc(px * 3), m3 = Buffer.alloc(px * 3)
for (let k = 0; k < px; k++) { for (let c = 0; c < 3; c++) { a3[k * 3 + c] = ab[k * 4 + c]; n3[k * 3 + c] = nb[k * 4 + c] } m3[k * 3] = m3[k * 3 + 2] = ab[k * 4 + 3]; m3[k * 3 + 1] = nb[k * 4 + 3] }
const put = (b, f, q) => sharp(b, { raw: { width: F, height: F * n, channels: 3 } }).webp({ quality: q }).toFile(OUT + '/' + f)
await put(a3, 'fac_a.webp', 84); await put(n3, 'fac_n.webp', 86); await put(m3, 'fac_m.webp', 86)
fs.writeFileSync('src/data/facades.json', JSON.stringify(layers.map(l => l[0])))
const cells = await Promise.all(layers.map(async (l, i) => ({ input: await sharp(a3.subarray(i * F * F * 3, (i + 1) * F * F * 3), { raw: { width: F, height: F, channels: 3 } }).resize(300).png().toBuffer(), left: (i % 6) * 310, top: Math.floor(i / 6) * 310 })))
await sharp({ create: { width: 1860, height: 930, channels: 3, background: '#f0f' } }).composite(cells).jpeg().toFile(R + '/../ref/fac.jpg')
for (const f of fs.readdirSync(OUT)) console.log(f, (fs.statSync(OUT + '/' + f).size / 1024 | 0) + 'KB')