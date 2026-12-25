// Packs normalised vehicles into one gz binary + one texture strip. usage: node tools/6-vehpack.mjs <origGlbDir> <vehDir>
import { NodeIO } from '@gltf-transform/core'; import { ALL_EXTENSIONS } from '@gltf-transform/extensions'; import { MeshoptSimplifier as MS } from 'meshoptimizer'
import fs from 'fs'; import zlib from 'zlib'; import sharp from 'sharp'
const [, , ORIG, VEH] = process.argv, L = 512
const SRC = { keitruck: '0203f5e1', hatch: '055ff8a2', suv: '2866efdf', truck: '3be03b6a', sedan86: '5c17c582', keivan: '5c0007c0', keicar: '6689ab2b', sedan10: '7fd6e157', mzsedan: '87208c27', mark2: '38348342', ae86: '59a0eaaa', crown: '3630b9ef', moto: 'f1213016', bicycle: '4cc719f3' }
const ROLE = { tex: 0, vcol: 0, paint: 1, paint2: 2, glass: 3, light: 4, ltex: 4, chrome: 5, ptex: 1 }
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS); await MS.ready; MS.useExperimentalFeatures = true
const meta = JSON.parse(fs.readFileSync(VEH + '/meta.json')), layers = [], bufs = [], head = { layer: L, models: {} }; let off = 0
layers.push(await sharp({ create: { width: L, height: L, channels: 3, background: '#fff' } }).raw().toBuffer())
const put = (ta) => { const b = Buffer.from(ta.buffer, ta.byteOffset, ta.byteLength), pad = (4 - (b.length % 4)) % 4; const o = off; bufs.push(b, Buffer.alloc(pad)); off += b.length + pad; return [o, ta.length] }
const glbImages = (b) => { const n = b.readUInt32LE(12), j = JSON.parse(b.subarray(20, 20 + n)), bin = 28 + n; return (j.images ?? []).map(i => { const v = j.bufferViews[i.bufferView]; return b.subarray(bin + (v.byteOffset ?? 0), bin + (v.byteOffset ?? 0) + v.byteLength) }) }
const lin2s = (v) => Math.round(255 * (v <= .0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - .055))
for (const [k, id] of Object.entries(SRC)) {
  const imgs = glbImages(fs.readFileSync(`${ORIG}/${id}.glb`)), d = await io.read(`${VEH}/${k}.glb`), lay = {}
  const layerOf = async (n) => { if (lay[n] !== undefined) return lay[n]; let im = sharp(imgs[n]).removeAlpha().toColourspace('srgb').resize(L, L, { fit: 'fill' }); if (k === 'keitruck') { const patch = (w, h, c) => sharp({ create: { width: w, height: h, channels: 3, background: c } }).png().toBuffer(); im = sharp(await im.png().toBuffer()).composite([{ input: await patch(18, 14, '#1d1d1d'), left: 119, top: 90 }, { input: await patch(36, 16, '#e8e8e8'), left: 57, top: 268 }, { input: await patch(140, 11, '#c4c4c4'), left: 4, top: 296 }]) } if (k === 'moto' && !Object.keys(lay).length) { const patch = (w, h, c) => sharp({ create: { width: w, height: h, channels: 3, background: c } }).png().toBuffer(); im = sharp(await im.png().toBuffer()).composite([{ input: await patch(174, 126, '#20242a'), left: 0, top: 0 }, { input: await patch(120, 48, '#8d8a84'), left: 274, top: 158 }]) } layers.push(await im.removeAlpha().raw().toBuffer()); return lay[n] = layers.length - 1 }
  const M = head.models[k] = { ...meta[k], parts: {} }
  for (const node of d.getRoot().listNodes().filter(n => n.getMesh())) {
    const P = [], N = [], U = [], C = [], R = [], I = []
    for (const pr of node.getMesh().listPrimitives()) {
      const mn = pr.getMaterial().getName(), [ro] = mn.split('_'), im = mn.match(/Image_(\d+)/), ly = im ? await layerOf(+im[1]) : 0, base = P.length / 3
      const p = pr.getAttribute('POSITION'), n = pr.getAttribute('NORMAL'), u = pr.getAttribute('TEXCOORD_0'), c = pr.getAttribute('COLOR_0'), t = []
      for (let i = 0; i < p.getCount(); i++) { p.getElement(i, t); P.push(...t.slice(0, 3)); n.getElement(i, t); N.push(...t.slice(0, 3)); if (u && im) { u.getElement(i, t); U.push(t[0], t[1]) } else U.push(.5, .5); if (c && !im) { c.getElement(i, t); C.push(lin2s(t[0]), lin2s(t[1]), lin2s(t[2])) } else C.push(255, 255, 255); R.push(ROLE[ro], ly) }
      const ix = pr.getIndices(); for (let i = 0; i < ix.getCount(); i++) I.push(base + ix.getScalar(i))
    }
    if (node.getName() === 'body') { // maker badges and lettering go; the crown's windows and lamps were swapped in the source
      const n0 = P.length / 3, V = (i) => [P[i * 3], P[i * 3 + 1], P[i * 3 + 2]]; let zf = -9, zr = 9; for (let i = 0; i < n0; i++) { zf = Math.max(zf, P[i * 3 + 2]); zr = Math.min(zr, P[i * 3 + 2]) }
      if (k === 'crown') for (let i = 0; i < n0; i++) { const [x, y, z] = V(i), ro = R[i * 2]; if (ro === 4) R[i * 2] = 3; else if (ro === 3 && z > 1.95 && y < .9) R[i * 2] = 4; else if (ro === 0 && z < -2 && y > .66 && y < .96 && Math.abs(x) > .2) R[i * 2] = 4 }
      const id = new Map(), w = new Uint32Array(n0), par = []; for (let i = 0; i < n0; i++) { const q = V(i).map(v => Math.round(v * 2000)).join(); if (!id.has(q)) { id.set(q, par.length); par.push(par.length) } w[i] = id.get(q) }
      const f = (a) => { while (par[a] !== a) a = par[a] = par[par[a]]; return a }; for (let i = 0; i < I.length; i += 3) { const a = f(w[I[i]]); par[f(w[I[i + 1]])] = a; par[f(w[I[i + 2]])] = f(a) }
      const bb = new Map(); for (let i = 0; i < n0; i++) { const r = f(w[i]), b = bb.get(r) ?? [9, 9, 9, -9, -9, -9]; V(i).forEach((v, j) => { b[j] = Math.min(b[j], v); b[j + 3] = Math.max(b[j + 3], v) }); bb.set(r, b) }
      const bad = new Set(), gone = []; for (const [r, b] of bb) { const sx = b[3] - b[0], sy = b[4] - b[1], sz = b[5] - b[2], cx = (b[0] + b[3]) / 2, cy = (b[1] + b[4]) / 2, end = Math.min(zf - b[5], b[2] - zr); const badge = k !== 'moto' && k !== 'bicycle' && Math.abs(cx) < .05 && sx < .2 && sy < .16 && sz < .12 && end < .5 && cy > .55 && cy < 1.15, letter = k === 'keivan' && sy < .14 && sx < .16 && sz < .08 && zf - b[5] < .25 && Math.abs(cx) < .42 && cy > .62 && cy < 1.0; if (badge || letter) { bad.add(r); gone.push([cx, cy, b[5], sx, sy].map(v => +v.toFixed(2)).join('/')) } }
      const J = []; for (let i = 0; i < I.length; i += 3) if (!bad.has(f(w[I[i]]))) J.push(I[i], I[i + 1], I[i + 2]); I.length = 0; for (const q of J) I.push(q); console.log('  removed', k, gone.length, gone.slice(0, 12).join(' '))
    }
    // keep uv in range per triangle island: shift whole mesh uv near 0 (texture array wraps)
    const nv = P.length / 3, pos = new Float32Array(P), idx = new Uint32Array(I), attr = new Float32Array(nv * 5); for (let i = 0; i < nv; i++) { attr[i * 5] = N[i * 3]; attr[i * 5 + 1] = N[i * 3 + 1]; attr[i * 5 + 2] = N[i * 3 + 2]; attr[i * 5 + 3] = R[i * 2] * 2; attr[i * 5 + 4] = R[i * 2 + 1] * 2 }
    const lods = [idx]; for (const [tg, er] of node.getName() === 'body' ? [[2400, .02], [650, .06]] : [[260, .05], [90, .2]]) { let [r] = MS.simplifyWithAttributes(idx, pos, 3, attr, 5, [.25, .25, .25, .5, .5], null, Math.min(idx.length, tg * 3), er, []); if (r.length > tg * 3 * 1.6) { const [q] = MS.simplifySloppy(idx, pos, 3, null, tg * 3, er * 1.6); if (q.length > 60) r = q } lods.push(r) }
    M.parts[node.getName()] = { nv, p: put(Int16Array.from(P, v => Math.round(v * 1e4))), n: put(Int8Array.from(N, v => Math.round(v * 127))), u: put(Int16Array.from(U, v => Math.max(-32767, Math.min(32767, Math.round(v * 4096))))), c: put(Uint8Array.from(C)), r: put(Uint8Array.from(R)), i: lods.map(l => put(Uint16Array.from(l))) }
    if (nv > 65535) throw k
    console.log(k, node.getName(), 'v', nv, 'lods', lods.map(l => l.length / 3).join('/'), 'layers', Object.keys(lay).length)
  }
}
const js = Buffer.from(JSON.stringify(head)), h = Buffer.alloc(4); const jp = Buffer.concat([js, Buffer.alloc((4 - (js.length % 4)) % 4, 32)]); h.writeUInt32LE(jp.length)
fs.writeFileSync('public/data/vehicles.bin', zlib.gzipSync(Buffer.concat([h, jp, ...bufs]), { level: 9 }))
const cols = 8, rows = Math.ceil(layers.length / cols)
await sharp({ create: { width: L * cols, height: L * rows, channels: 3, background: '#fff' } }).composite(layers.map((b, i) => ({ input: b, raw: { width: L, height: L, channels: 3 }, left: (i % cols) * L, top: (i / cols | 0) * L }))).webp({ quality: 82 }).toFile('public/tex/veh.webp')
console.log('layers', layers.length, 'bin', fs.statSync('public/data/vehicles.bin').size >> 10, 'KB tex', fs.statSync('public/tex/veh.webp').size >> 10, 'KB'); fs.writeFileSync('src/data/veh.json', JSON.stringify({ layers: layers.length, size: L, cols }))
