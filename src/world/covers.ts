// Cast-iron manhole covers in the carriageway, with a camellia as on those of Kumamoto, and drain gratings along the kerbs.
import * as THREE from 'three'
import { Path, hash } from '../core/mathx'
import { ranged } from '../gfx/range'
import { stdMat } from '../gfx/shared'
import type { World } from './data'
const CH = 256
export function buildCovers(w: World): THREE.Group {
  const grp = new THREE.Group(); grp.name = 'covers'; const by = new Map<string, { p: number[]; u: number[]; i: number[] }>()
  /** cell 0..2: foul water, rain water, grating; half sizes along (tx, tz) and across */
  const put = (x: number, z: number, tx: number, tz: number, a: number, b: number, cell: number) => { const k = Math.floor(x / CH) + ',' + Math.floor(z / CH); let g = by.get(k); if (!g) by.set(k, g = { p: [], u: [], i: [] }); const o = g.p.length / 3; for (const [s, t] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { const X = x + tx * a * s - tz * b * t, Z = z + tz * a * s + tx * b * t; g.p.push(X, w.groundAt(X, Z) + .016, Z); g.u.push((cell + (s + 1) / 2) / 4, (t + 1) / 2) } g.i.push(o, o + 2, o + 1, o, o + 3, o + 2) }
  let k = 0; w.j.edges.forEach((e, i) => { if (e.cl + e.cr <= 4 || e.br || e.cv) return; const p = w.paths[i]; for (let d = 9 + hash(k, 1) * 20; d < p.length - 6; d += 26 + hash(k, 2) * 40) { k++; const o = p.at(d), s = (hash(k, 3) - .5) * (e.cl + e.cr) * .5 + (e.cl - e.cr) / 2, x = o[0] + o[3] * s, z = o[1] - o[2] * s; if (w.carriage(x, z) < .5 || !w.here(x, z, -20)) continue; const a = hash(k, 5) * 6.28; put(x, z, Math.cos(a), Math.sin(a), .36, .36, hash(k, 4) < .6 ? 0 : 1) } })
  for (const l of w.j.curbs) { const p = new Path(l); if (p.length < 14) continue; for (let d = 6 + hash(l[0], l[1]) * 10; d < p.length - 4; d += 21 + hash(d, l[0]) * 6) { const o = p.at(d); if (!w.here(o[0], o[1], -20)) continue; for (const s of [1, -1]) { const x = o[0] - o[3] * .31 * s, z = o[1] + o[2] * .31 * s, c = w.carriage(x, z); if (c < .12 || c > .55) continue; put(x, z, o[2], o[3], .3, .2, 2); break } } }
  const m = stdMat({ map: covers(), alphaTest: .5, roughness: .62, metalness: .25, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }, { key: 'cover', snow: .7, color: 'diffuseColor.rgb*=.75+.45*fbm2(vWP.xz*2.3);' })
  for (const g of by.values()) { const b = new THREE.BufferGeometry(), n = new Int8Array(g.p.length); for (let i = 1; i < n.length; i += 3) n[i] = 127; b.setAttribute('position', new THREE.BufferAttribute(new Float32Array(g.p), 3)); b.setAttribute('normal', new THREE.BufferAttribute(n, 3, true)); b.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(g.u), 2)); b.setIndex(g.i); b.computeBoundingSphere(); const o = new THREE.Mesh(b, m); o.receiveShadow = true; o.renderOrder = 2; o.matrixAutoUpdate = false; grp.add(ranged(o, 70)) }
  return grp
}
function covers(): THREE.Texture {
  const S = 256, c = document.createElement('canvas'); c.width = S * 4; c.height = S; const g = c.getContext('2d')!, arc = (r: number, f?: string, s?: string, lw = 4) => { g.beginPath(); g.arc(0, 0, r, 0, 6.3); if (f) { g.fillStyle = f; g.fill() } if (s) { g.strokeStyle = s; g.lineWidth = lw; g.stroke() } }
  g.fillStyle = '#3d3a36'; g.fillRect(0, 0, S * 4, S)
  for (let k = 0; k < 2; k++) {
    g.save(); g.translate(S * (k + .5), S / 2); g.globalCompositeOperation = 'copy'; g.globalCompositeOperation = 'source-over'; arc(125, '#6d6a65'); arc(111, '#24221f'); arc(107, '#4b4742'); const hi = '#77726a', lo = '#2c2926'
    for (let i = 0; i < 44; i++) { const a = i / 44 * 6.283; g.fillStyle = i & 1 ? hi : lo; g.beginPath(); g.arc(Math.cos(a) * 99, Math.sin(a) * 99, 4.6, 0, 6.3); g.fill() } arc(89, lo); arc(86, '#4b4742')
    if (!k) for (let q = 0; q < 6; q++) { g.save(); g.rotate(q * 1.0472); g.fillStyle = lo; g.beginPath(); g.moveTo(0, 0); g.bezierCurveTo(-46, -34, -38, -84, 0, -78); g.bezierCurveTo(38, -84, 46, -34, 0, 0); g.fill(); g.fillStyle = hi; g.beginPath(); g.moveTo(0, -6); g.bezierCurveTo(-38, -34, -32, -76, 0, -71); g.bezierCurveTo(32, -76, 38, -34, 0, -6); g.fill(); g.strokeStyle = lo; g.lineWidth = 3; for (const s of [-1, 0, 1]) { g.beginPath(); g.moveTo(0, -20); g.lineTo(s * 14, -58); g.stroke() } g.restore() }
    else for (let q = -5; q <= 5; q++) for (let r = -5; r <= 5; r++) { const x = q * 16 + (r & 1) * 8, y = r * 15; if (Math.hypot(x, y) > 78) continue; g.fillStyle = lo; g.fillRect(x - 6, y - 5, 13, 12); g.fillStyle = hi; g.fillRect(x - 6, y - 6, 11, 10) }
    arc(20, lo); arc(17, hi); g.fillStyle = lo; g.font = '900 17px "Noto Sans JP","Yu Gothic",sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(k ? '雨' : '汚', 0, 1); g.restore()
  }
  g.save(); g.translate(S * 2, 0); g.fillStyle = '#5d5a55'; g.fillRect(0, 0, S, S); g.fillStyle = '#121110'; g.fillRect(16, 18, S - 32, S - 36); g.fillStyle = '#7b7872'; for (let i = 0; i < 15; i++) g.fillRect(16 + i * 15.6, 14, 6, S - 28); for (const y of [80, 124, 168]) g.fillRect(12, y, S - 24, 5); g.restore()
  const d = g.getImageData(0, 0, S * 4, S); for (let k = 0; k < 2; k++) for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) if (Math.hypot(x + .5 - S / 2, y + .5 - S / 2) > 125) d.data[(y * S * 4 + k * S + x) * 4 + 3] = 0
  const t = new THREE.DataTexture(new Uint8Array(d.data.buffer), S * 4, S); t.colorSpace = THREE.SRGBColorSpace; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.anisotropy = 8; t.needsUpdate = true; return t
}
