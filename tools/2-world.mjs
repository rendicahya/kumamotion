// Intermediate files → compact runtime world data. usage: node tools/2-world.mjs <rawDir>
import fs from 'fs'; import zlib from 'zlib'; import sharp from 'sharp'
import { toXZ, live, LIVE, NX, NZ, S, X0, X1, Z0, Z1 } from './geo.mjs'; import { loadDem } from './heights.mjs'
const R = process.argv[2], W = R + '/work', OUT = 'public/data'; fs.mkdirSync(OUT, { recursive: true })
const osm = JSON.parse(fs.readFileSync(R + '/osm_all.json')), allB = JSON.parse(fs.readFileSync(W + '/buildings.json')), rp = JSON.parse(fs.readFileSync(W + '/roadpolys.json'))
const old = q => Math.abs(q.cx) < 1022.95 && Math.abs(q.cz) < 1022.95 // keeps building numbers stable when the map grows
const bl = allB.filter(q => live(q.cx, q.cz, 5)), blFar = allB.filter(q => !live(q.cx, q.cz, 5)); { const isIn = (q, [c, d, e, f]) => q.cx > c + 5 && q.cz > d + 5 && q.cx < e - 5 && q.cz < f - 5; const age = q => q.age = old(q) ? 0 : isIn(q, LIVE[1]) ? 1 : isIn(q, LIVE[2]) ? 2 : isIn(q, LIVE[3]) ? 3 : isIn(q, LIVE[4]) ? 4 : 5, a = [0, 1, 2, 3, 4, 5].map(k => bl.filter(q => age(q) === k)); bl.length = 0; for (const l of a) for (const q of l) bl.push(q) }
// the quarter of Tatsutaguchi station, the last to be added: whatever stands there is drawn last, so that the rest of the city keeps its looks
const before = (x, z) => LIVE.slice(0, 4).some(([a, b, c, d]) => x > a && z > b && x < c && z < d), XN = LIVE[2][2], OE = LIVE[5], isOe = (x, z) => x > OE[0] && z > OE[1] && x < OE[2] && z < OE[3], late = (x, z) => before(x, z) ? 0 : isOe(x, z) ? 2 : 1 // and Oe after that
let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647
const MX = NX * 2, MZ = NZ * 2, P = S / 2 // splat raster: P metres per pixel
const idx = (x, z) => { const i = Math.floor((x - X0) / P), j = Math.floor((z - Z0) / P); return i < 0 || j < 0 || i >= MX || j >= MZ ? -1 : j * MX + i }
const svgPath = (pts, k, close = true) => 'M' + pts.map(p => `${((p[0] - X0) * k).toFixed(2)},${((p[1] - Z0) * k).toFixed(2)}`).join('L') + (close ? 'Z' : '')
async function raster(body, crisp = false) {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${MX}" height="${MZ}" ${crisp ? 'shape-rendering="crispEdges"' : ''}><rect width="100%" height="100%" fill="#000"/>${body}</svg>`
  return sharp(Buffer.from(svg), { unlimited: true, limitInputPixels: false }).removeAlpha().raw().toBuffer()
}
const mono = (b) => { const o = new Uint8Array(b.length / 3); for (let i = 0; i < o.length; i++) o[i] = b[i * 3]; return o }
const kM = 1 / P
// ---- exact euclidean distance transform → signed distance in metres (positive inside)
function edt(mask, inside) {
  const INF = 1e12, f = new Float64Array(MX * MZ); for (let i = 0; i < f.length; i++) f[i] = (mask[i] >= 128) === inside ? INF : 0
  const Q = Math.max(MX, MZ), v = new Int32Array(Q), z = new Float64Array(Q + 1), d = new Float64Array(Q), g = new Float64Array(Q)
  const pass = (off, st, M) => { for (let q = 0; q < M; q++) g[q] = f[off + q * st]; let k = 0; v[0] = 0; z[0] = -INF; z[1] = INF; for (let q = 1; q < M; q++) { let s; do { const r = v[k]; s = (g[q] + q * q - g[r] - r * r) / (2 * q - 2 * r) } while (s <= z[k] && --k > -1); k++; v[k] = q; z[k] = s; z[k + 1] = INF } k = 0; for (let q = 0; q < M; q++) { while (z[k + 1] < q) k++; d[q] = (q - v[k]) ** 2 + g[v[k]] } for (let q = 0; q < M; q++) f[off + q * st] = d[q] }
  for (let x = 0; x < MX; x++) pass(x, MX, MZ); for (let y = 0; y < MZ; y++) pass(y * MX, 1, MX)
  return f
}
function sdf(mask) { const a = edt(mask, true), b = edt(mask, false), o = new Float32Array(MX * MZ); for (let i = 0; i < o.length; i++) { const e = (mask[i] - 127.5) / 255; o[i] = (Math.sqrt(a[i]) - Math.sqrt(b[i]) + (Math.abs(a[i] - b[i]) <= 1.01 ? e * .8 - Math.sign(e) * .5 : -Math.sign(e) * .5)) * P } return o }
const thr = (d, t) => { const m = new Uint8Array(d.length); for (let i = 0; i < m.length; i++) m[i] = d[i] > t ? 255 : 0; return m }
const close = (mask, r) => thr(sdf(thr(sdf(mask), -r)), r)

// =================================================== OSM
const nodes = new Map(), ntag = new Map(); for (const e of osm) if (e.type === 'node') { nodes.set(e.id, toXZ(e.lat, e.lon)); if (e.tags) ntag.set(e.id, e.tags) }
// signals on the Kurokami road that OSM lacks; the prefectural police list has them (龍神橋入口, 桜山神社入口, 黒髪６丁目, 上宇留毛バス停西方)
for (const id of [1516132310, 3787649155, 1516132361, 1516132396]) { const p = nodes.get(id); if (p && ![...ntag].some(([n, t]) => t.highway === 'traffic_signals' && Math.hypot(nodes.get(n)[0] - p[0], nodes.get(n)[1] - p[1]) < 30)) ntag.set(id, { ...ntag.get(id), highway: 'traffic_signals' }) }
// Lanes of Oe that OSM lacks, along the middle of the official road polygons. Ends and bends that lie on an existing street are tied into it
{ const L = [['unclassified', '', [1467.9, 442.2, 1517.6, 431.8, 1520.5, 431.2, 1557.9, 426.1, 1598.1, 418.9, 1664.3, 413.1, 1667.3, 412.6, 1727.5, 403.9, 1785, 395.3, 1841.1, 387.3, 1857.2, 382.9]], ['residential', '', [1891.4, 501.4, 1859.5, 497.9, 1820.9, 508.8, 1802.3, 513.8, 1750.5, 526.7, 1698.8, 535.3, 1644.1, 549.7, 1611.1, 559.8, 1570.8, 577.6]], ['residential', '', [1664.3, 413.1, 1674.3, 441.8, 1678.6, 466.3, 1691.6, 487.9, 1698.8, 535.3, 1709, 578.5]], ['residential', '', [1861.5, 397.3, 1853, 400, 1851.7, 421.8, 1855.5, 456.3, 1859.5, 497.9, 1863, 545, 1865, 578]], ['residential', '', [1520.5, 431.2, 1532, 482.1, 1544.9, 525.3, 1547, 541]], ['residential', '', [1557.9, 426.1, 1566.5, 464.9, 1572.8, 499.4]], ['residential', '', [1598.1, 418.9, 1601, 436, 1608.2, 457.7]], ['residential', '', [1674.3, 441.8, 1635.5, 450.5, 1634.1, 467.8]], ['residential', '', [1678.6, 466.3, 1637, 478.7]], ['residential', '', [1802.3, 513.8, 1816.6, 578.5]], ['residential', '', [1820.9, 508.8, 1838.2, 578.5]],
    ['residential', '', [1126.6, 447.5, 1153.1, 453.8, 1206.3, 400.6, 1226.6, 406.3]], ['residential', '', [1153.1, 453.8, 1120.3, 511]], ['residential', '', [1400, 468.8, 1468.1, 442.2]], ['residential', '', [1400, 468.8, 1437.5, 519.4, 1471.9, 578]], ['residential', '', [1437.5, 519.4, 1496.3, 480.3]], ['residential', '', [1076.6, 75.6, 1110.9, 117.8, 1126.6, 111.6]], ['service', '', [1591.3, 196.1, 1600, 232, 1611, 275, 1622, 305, 1634, 345, 1641, 372, 1664, 380, 1667.3, 412.6]]]
  const street = osm.filter(e => e.type === 'way' && /^(trunk|primary|secondary|tertiary|unclassified|residential|service)$/.test(e.tags?.highway ?? '')), made = []; let id = -1000
  const tie = (x, z, end) => { const m = made.find(i => { const p = nodes.get(i); return Math.hypot(p[0] - x, p[1] - z) < 1 }); if (m) return m; let b = null, bd = end ? 11 : 0; for (const w of street) for (let i = 0; i < w.nodes.length; i++) { const p = nodes.get(w.nodes[i]), q = nodes.get(w.nodes[i + 1]); if (!p) continue; const D = Math.hypot(p[0] - x, p[1] - z); if (D < (end ? 5 : 0) && D - 6 < bd) { bd = D - 6; b = w.nodes[i] } if (!q || !end) continue; const l2 = (q[0] - p[0]) ** 2 + (q[1] - p[1]) ** 2, t = ((x - p[0]) * (q[0] - p[0]) + (z - p[1]) * (q[1] - p[1])) / l2; if (t < 0 || t > 1) continue; const c = [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t], d = Math.hypot(c[0] - x, c[1] - z); if (d < bd) { bd = d; b = { w, i, c } } }
    if (typeof b === 'number') return b; const n = id--; nodes.set(n, b ? b.c : [x, z]); if (b) b.w.nodes.splice(b.i + 1, 0, n); else made.push(n); return n }
  for (const [highway, name, l] of L) { const N = []; for (let i = 0; i < l.length; i += 2) N.push(tie(l[i], l[i + 1], !i || i === l.length - 2)); osm.push({ type: 'way', id: id--, tags: { highway, ...(name ? { name } : {}) }, nodes: N }) } }
const inside = (p, m = 0) => p && live(p[0], p[1], m)
// The approach to Fujisaki shrine: [distance along, signed offset (+ = north)] from its centre line. Two lanes between pavements and pine strips fill a 25 m road polygon
const SL = [[739.7, -319.9], [800, -314.1], [867.7, -306.6], [936.5, -299.6], [1004.5, -292.3]], sando = (x, z) => { let bd = 1e9, r = null; for (let i = 0; i < 4; i++) { const [a, b] = SL[i], [c, d] = SL[i + 1], L = Math.hypot(c - a, d - b), tx = (c - a) / L, tz = (d - b) / L, s = (x - a) * tx + (z - b) * tz; if ((s < 0 && i) || (s > L && i < 3)) continue; const o = (x - a) * tz - (z - b) * tx; if (Math.abs(o) < bd) { bd = Math.abs(o); r = { o, tx, tz } } } return r }
{ const drv = new Set(), ft = new Set(); for (const e of osm) if (e.type === 'way' && e.tags?.highway) for (const n of e.nodes || []) (e.tags.highway === 'footway' ? ft : drv).add(n); for (const n of ft) { const p = nodes.get(n); if (!p || drv.has(n) || p[0] < 744 || p[0] > 1001) continue; const q = sando(p[0], p[1]); if (!q || Math.abs(q.o) < 6.2 || Math.abs(q.o) > 11) continue; const m = Math.sign(q.o) * 5.8 - q.o; nodes.set(n, [p[0] + q.tz * m, p[1] - q.tx * m]) } } // its footpaths are the pavements beside the kerb
const ways = osm.filter(e => e.type === 'way' && e.tags && e.nodes?.some(n => inside(nodes.get(n)))); { const o = w => w.nodes.some(n => { const p = nodes.get(n); return p && before(...p) }), n = w => !o(w) && w.nodes.some(n => { const p = nodes.get(n); return p && isOe(...p) }), l = [ways.filter(o), ways.filter(w => !o(w) && !n(w)), ways.filter(n)]; ways.length = 0; for (const g of l) for (const w of g) ways.push(w) }
const wayPts = (w) => w.nodes.map(n => nodes.get(n)).filter(Boolean)
const DRIVE = { trunk: 6, primary: 5, secondary: 4, tertiary: 3, residential: 1, unclassified: 2, trunk_link: 4, tertiary_link: 3, service: 0 }
const hw = ways.filter(w => w.tags.highway && !['steps', 'path', 'corridor', 'elevator', 'platform'].includes(w.tags.highway) && w.tags.tunnel !== 'yes' && !(w.tags.layer < 0))

// ---- road polygon mask
const roadMask = mono(await raster(rp.map(r => `<path d="${r.map(g => svgPath(g, kM)).join('')}" fill="#fff" stroke="#fff" stroke-width=".6" fill-rule="evenodd"/>`).join('')))
{ // east of Kokai some lanes lie outside the official road polygons: give those a 4.4 m strip along the OSM line
  const add = []; for (const w of ways) if (/^(residential|unclassified)$/.test(w.tags.highway ?? '')) { const p = wayPts(w); for (let i = 1; i < p.length; i++) { const [a, b] = [p[i - 1], p[i]], L = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(1, Math.round(L / 8)); for (let k = 0; k < n; k++) { const q = [0, 1].map(o => [a[0] + (b[0] - a[0]) * (k + o) / n, a[1] + (b[1] - a[1]) * (k + o) / n]), m = [(q[0][0] + q[1][0]) / 2, (q[0][1] + q[1][1]) / 2]; if (m[0] < 2320 || !inside(m, 3)) continue; let h = 0; for (const [dx, dz] of [[0, 0], [1.2, 0], [-1.2, 0], [0, 1.2], [0, -1.2]]) { const j = idx(m[0] + dx, m[1] + dz); if (j >= 0 && roadMask[j] > 127) h++ } if (h < 4) add.push(q) } } }
  const m = mono(await raster(`<path d="${add.map(q => svgPath(q, kM, false)).join('')}" fill="none" stroke="#fff" stroke-width="${4.4 * kM}" stroke-linecap="round"/>`)); for (let i = 0; i < m.length; i++) if (m[i] > 127) roadMask[i] = 255; console.log('lanes without polygon', add.length) }
const roadAt = (x, z) => { const i = idx(x, z); return i >= 0 && roadMask[i] > 127 }

// ---- split into graph edges
const use = new Map(); for (const w of hw) w.nodes.forEach((n, i) => use.set(n, (use.get(n) || 0) + (i === 0 || i === w.nodes.length - 1 ? 1.5 : 1)))
const gn = new Map(), gnodes = [], edges = []
const gid = (n) => { if (!gn.has(n)) { gn.set(n, gnodes.length); const p = nodes.get(n), t = ntag.get(n) || {}; gnodes.push({ p, sig: t.highway === 'traffic_signals' ? 1 : 0, id: n }) } return gn.get(n) }
for (const w of hw) {
  let cur = []
  const flush = () => { if (cur.length > 1) { const t = w.tags; edges.push({ a: gid(cur[0]), b: gid(cur.at(-1)), nid: cur, pts: cur.map(n => nodes.get(n)), hw: t.highway, one: t.oneway === 'yes' ? 1 : t.oneway === '-1' ? -1 : 0, name: t.name || '', en: t['name:en'] || '', bridge: t.bridge && t.bridge !== 'no' ? 1 : 0, cov: ['arcade', 'yes'].includes(t.covered) ? 1 : 0, lanes: +t.lanes || 0 }) } }
  for (const n of w.nodes) { const p = nodes.get(n); if (!inside(p, 3)) { flush(); cur = []; continue } cur.push(n); if (cur.length > 1 && use.get(n) > 1) { flush(); cur = [n] } }
  flush()
}
const len = (pts) => { let l = 0; for (let i = 1; i < pts.length; i++) l += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]); return l }
function resample(pts, st) { const L = len(pts), n = Math.max(1, Math.round(L / st)), o = []; let seg = 1, acc = 0, sl = Math.hypot(pts[1][0] - pts[0][0], pts[1][1] - pts[0][1]); for (let i = 0; i <= n; i++) { const d = Math.min(L, (i * L) / n); while (seg < pts.length - 1 && d > acc + sl) { acc += sl; seg++; sl = Math.hypot(pts[seg][0] - pts[seg - 1][0], pts[seg][1] - pts[seg - 1][1]) } const t = sl ? Math.min(1, (d - acc) / sl) : 0, a = pts[seg - 1], b = pts[seg]; o.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]) } return o }
const tang = (s, i) => { const a = s[Math.max(0, i - 1)], b = s[Math.min(s.length - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [(b[0] - a[0]) / l, (b[1] - a[1]) / l] }
const isDrive = (e) => e.hw in DRIVE, isPed = (e) => e.hw === 'pedestrian' || e.cov
const majorDual = (e) => e.one && (e.hw === 'trunk' || e.hw === 'primary' || (e.hw === 'tertiary' && /辛島町/.test(e.name)))
const med = (a) => { const b = [...a].sort((x, y) => x - y); return b[b.length >> 1] }
for (const e of edges) {
  if (e.one === -1) { e.pts.reverse(); e.nid.reverse();[e.a, e.b] = [e.b, e.a]; e.one = 1 }
  e.len = len(e.pts); e.s = resample(e.pts, 2)
  const march = (p, nx, nz, cap) => { let d = 0; if (!roadAt(p[0], p[1])) return 0; while (d < cap && roadAt(p[0] + nx * d, p[1] + nz * d)) d += .25; return d }
  const L = [], Rr = [] // left-hand side of travel is (tz,-tx) with +Z south
  e.s.forEach((p, i) => { const [tx, tz] = tang(e.s, i); L.push(march(p, tz, -tx, 24)); Rr.push(march(p, -tz, tx, 24)) })
  // interior statistics ignore the flare at junctions
  const cut = Math.min(4, Math.floor(e.s.length / 4)); e.mL = med(L.slice(cut, L.length - cut)); e.mR = med(Rr.slice(cut, Rr.length - cut))
  e.L = L.map(v => Math.min(v, e.mL + .8)); e.R = Rr.map(v => Math.min(v, e.mR + .8))
}
if (process.argv.includes('--diag')) for (const n of ['熊本高森線', '国道3号', '四方寄熊本線', '銀座通り', '熊本玉名線', '辛島町通り', '上乃裏通り', '駕町通り', '下通']) console.log(n, edges.filter(e => e.name === n && e.len > 25).slice(0, 12).map(e => `${e.one ? '→' : '↔'}${e.mL.toFixed(1)}/${e.mR.toFixed(1)}(${e.len | 0})`).join(' '))
// short links at junctions march across the whole crossing: borrow the width of the longest neighbour instead
{ const at = gnodes.map(() => []); edges.forEach((e) => { at[e.a].push(e); at[e.b].push(e) }); for (const e of edges) if (e.len < 30 && isDrive(e) && !e.cov) { const c = [...at[e.a], ...at[e.b]].filter(o => o !== e && o.len >= 30 && isDrive(o)).sort((a, b) => (b.name === e.name) - (a.name === e.name) || DRIVE[b.hw] - DRIVE[a.hw])[0]; const cl = c ? Math.min(c.mL, c.one ? 9 : (c.mL + c.mR) / 2 + .5) : 4, cr = c ? (c.one ? 9 : (c.mL + c.mR) / 2 + .5) : 4; e.mL = Math.min(e.mL, cl); e.mR = Math.min(e.mR, cr); e.L = e.L.map(v => Math.min(v, e.mL)); e.R = e.R.map(v => Math.min(v, e.mR)) } }
for (const e of edges) {
  const w = e.mL + e.mR
  if (isPed(e)) { e.sw = 0; e.cl = e.cr = 0; e.half = w / 2; continue }
  if (!isDrive(e)) { e.sw = 0; e.cl = e.cr = 0; continue }
  if (majorDual(e)) { const n = e.mL > 9.5 || e.lanes >= 3 ? 3 : 2; e.nl = n; e.sw = Math.min(6.5, Math.max(1.6, e.mL - n * 1.6 - .5)); e.cr = n * 1.6 + .3; e.cl = Math.max(2.8, e.mL - e.sw) }
  else { let sw = w < 7.5 ? 0 : w < 10 ? 1.5 : w < 14 ? 2.3 : w < 20 ? 3 : 4.2; if (e.hw === 'service') sw = 0; e.sw = sw; e.cl = Math.max(1.6, e.mL - sw); e.cr = Math.max(1.6, e.mR - sw); const c = e.cl + e.cr; e.nl = e.one ? Math.max(1, Math.min(3, Math.floor(c / 3.1))) : c > 12.5 ? 4 : 2; if (!w) { e.cl = e.cr = e.hw === 'service' ? 2.2 : 2.6 } }
}
for (const e of edges) { if (e.hw === 'tertiary' && e.s.every(p => p[0] > 728 && p[0] < 1006 && Math.abs(sando(p[0], p[1])?.o ?? 9) < 2.5)) { e.was = { cl: e.cl, cr: e.cr, sw: e.sw }; e.cl = e.cr = e.len < 15 ? 5.2 : 4.3; e.nl = 2; e.sw = 2.4 } if (e.hw === 'residential' && e.s.every(p => p[0] > 1003 && p[0] < 1006 && p[1] > -302 && p[1] < -282)) { e.cl = 3; e.cr = 2.6; e.sw = 0 } }
// Kokai, the first scramble crossing in Japan: widths, stripes and stop lines traced from the aerial photo, since the road polygon there takes in the forecourts
const SC = [1256, -755.32], atSC = p => Math.hypot(p[0] - SC[0], p[1] - SC[1]) < 1, scr = {}
for (const e of edges) { if (!isDrive(e)) continue; const A = atSC(e.pts[0]), B = atSC(e.pts.at(-1)); if (B && e.hw === 'tertiary') { scr.s = e; e.cl = 9.6; e.cr = 6.6; e.nl = 4 } else if (B && e.hw === 'secondary') { scr.e = e; e.cl = 5; e.cr = 6 } else if (A && e.hw === 'secondary') { scr.w = e; e.cl = 6.6; e.cr = 7.2; e.sw = 1.8 } }
if (scr.w) scr.ww = edges.find(e => e !== scr.w && isDrive(e) && e.hw === 'secondary' && e.a === scr.w.b)
if (!scr.s || !scr.e || !scr.ww) throw new Error('Kokai crossing not found')
// ---- carriageway mask
let body = ''
for (const e of edges) if (isDrive(e) && !e.cov) {
  const lft = [], rgt = []; e.s.forEach((p, i) => { const [tx, tz] = tang(e.s, i); const l = Math.max(1.4, Math.min(e.cl, (e.L[i] || e.cl) - (e.sw ? e.sw * .8 : 0) || e.cl)), r = majorDual(e) ? e.cr : Math.max(1.4, Math.min(e.cr, (e.R[i] || e.cr) - (e.sw ? e.sw * .8 : 0) || e.cr)); lft.push([p[0] + tz * l, p[1] - tx * l]); rgt.push([p[0] - tz * r, p[1] + tx * r]) })
  e.lft = lft; e.rgt = rgt
  body += `<path d="${svgPath([...lft, ...rgt.reverse()], kM)}" fill="#fff" stroke="#fff" stroke-width=".4"/>`
  for (const p of [e.s[0], e.s.at(-1)]) body += `<circle cx="${(p[0] - X0) * kM}" cy="${(p[1] - Z0) * kM}" r="${Math.min(e.cl, e.cr, 5) * kM}" fill="#fff"/>`
}
const trams = ways.filter(w => w.tags.railway === 'tram' && w.nodes.some(n => { const p = nodes.get(n); return inside(p) }))
let tb = ''; for (const w of trams) tb += `<path d="${svgPath(wayPts(w), kM, false)}" fill="none" stroke="#fff" stroke-width="${3.3 * kM}" stroke-linejoin="round"/>`
const tramMask = close(mono(await raster(tb)), 1.2)
// The Kumamoto Electric Railway: the Fujisaki and Kikuchi lines, which meet at Kita-Kumamoto, and the yard there
const RW = new Map(osm.filter(e => e.type === 'way' && e.tags?.railway === 'rail').map(w => [w.id, w])), chainOf = ids => ids.map(id => ({ p: wayPts(RW.get(id)), b: RW.get(id).tags.bridge === 'yes' })).reduce((o, { p, b }) => { const e = o.at(-1), D = q => Math.hypot(q[0] - e.x, q[1] - e.z); if (e && D(p[0]) > D(p.at(-1))) p = p.slice().reverse(); p.forEach((q, i) => { if (!(o.length && !i)) o.push({ x: q[0], z: q[1], b: b && i ? 1 : 0 }) }); return o }, [])
const dense = l => { const o = []; for (let i = 1; i < l.length; i++) { const a = l[i - 1], b = l[i], L = Math.hypot(b.x - a.x, b.z - a.z), n = Math.max(1, Math.round(L / 2)); for (let k = 0; k < n; k++) o.push({ x: a.x + (b.x - a.x) * k / n, z: a.z + (b.z - a.z) * k / n, b: b.b }) } o.push({ ...l.at(-1), b: 0 }); return o }
const RAIL = [[24928934, 24928933, 1422867340, 1422867339, 24928935, 1097592551, 1097592550, 24928938, 752148081, 24928936], [24927384, 24927365, 270851532, 270851533, 24927359, 24927391, 270852786, 270852785, 1097592546, 1097592545, 1097592544, 24927387, 421976506, 1097592547, 1097592548, 24927361]].map(l => dense(chainOf(l))), HOHI = [[413211014, 1351520733], [1056311940, 24461077, 1056311939]].map(m => dense(chainOf([24461068, 24461007, 24461087, 1054393361, 1054393360, ...m, 24461039]).filter(q => q.z < -400 && q.x < 4200)).filter(q => q.x < X1 - 8)), YARD = [752148080, 1467234267, 421427814, 421427802, 421427803, 421427810, 421427813, 421427815].map(id => dense(chainOf([id])))
RAIL.push(...HOHI) // the JR Hohi line: by the track beside the station house, and by the far one
const railMask = mono(await raster([...RAIL, ...YARD].map(l => `<path d="${svgPath(l.map(q => [q.x, q.z]), kM, false)}" fill="none" stroke="#fff" stroke-width="${3.7 * kM}" stroke-linejoin="round"/>`).join(''))), railS = sdf(railMask)
const svc = mono(await raster(edges.filter(e => e.hw === 'service' && e.lft).map(e => `<path d="${svgPath([...e.lft, ...e.rgt], kM)}" fill="#fff"/>`).join('')))
const raw0 = mono(await raster(body)); { const rs = sdf(roadMask); for (let i = 0; i < raw0.length; i++) if (!svc[i] && rs[i] < .15) raw0[i] = 0 }
let car = close(raw0, 2.6)
const rsd0 = sdf(roadMask); for (let i = 0; i < car.length; i++) if (rsd0[i] < -.3 && car[i]) { /* keep service lanes outside road polygons */ }
const drive = new Uint8Array(car.length); for (let i = 0; i < drive.length; i++) drive[i] = Math.max(car[i], tramMask[i])
// back streets east of Kokai have no paved footways: only the two prefectural roads keep them
const paved = Uint8Array.from(roadMask); { const main = mono(await raster(edges.filter(e => e.hw === 'secondary').map(e => `<path d="${svgPath(e.s, kM, false)}" fill="none" stroke="#fff" stroke-width="${26 * kM}"/>`).join(''))), xe = Math.round((2313 - X0) / P); for (let i = 0; i < paved.length; i++) if (i % MX > xe && main[i] < 128 && drive[i] < 128) paved[i] = 0 }
const carS = sdf(drive), roadS = sdf(paved); console.log('sdf done')

// =================================================== terrain & water
const dem = await loadDem(R + '/tiles'); const water = new Uint8Array(NX * NZ); for (let i = 0; i < dem.length; i++) if (isNaN(dem[i])) water[i] = 1
{ // the reed bed beside the Tsuboi river swallowed the survey's laser: overgrown ground, not a lake, going by the aerial photo
  const l = [[812, -1955], [848, -1982], [905, -2036], [978, -2094], [1078, -2232], [1122, -2352], [1204, -2352], [1204, -2130], [1060, -2040], [968, -1940], [968, -1880], [870, -1860]]; let n = 0
  for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++) { const x = (i + .5) * S + X0, z = (j + .5) * S + Z0; if (x < 810 || x > 1206 || z < -2354 || z > -1858 || !water[j * NX + i]) continue; let c = false; for (let a = 0, b = l.length - 1; a < l.length; b = a++) if ((l[a][1] > z) !== (l[b][1] > z) && x < (l[b][0] - l[a][0]) * (z - l[a][1]) / (l[b][1] - l[a][1]) + l[a][0]) c = !c; if (c) { water[j * NX + i] = 0; n++ } } console.log('reed bed, not water', n) }
const river = new Uint8Array(NX * NZ)
{ // speckle holes are not water
  const seen = new Uint8Array(NX * NZ); for (let i = 0; i < water.length; i++) if (water[i] && !seen[i]) { const st = [i], c = []; seen[i] = 1; while (st.length) { const q = st.pop(); c.push(q); for (const d of [1, -1, NX, -NX]) { const r = q + d; if (r >= 0 && r < NX * NZ && water[r] && !seen[r]) { seen[r] = 1; st.push(r) } } } const mx = c.reduce((a, q) => a + q % NX, 0) / c.length * S + X0, mz = c.reduce((a, q) => a + (q / NX | 0), 0) / c.length * S + Z0; if (c.length < 60 || [[2699, -1404], [2948, -1344]].some(([a, b]) => Math.hypot(a - mx, b - mz) < 12) /* a reed meadow and a car park, going by the aerial photo */) for (const q of c) water[q] = 0; else if (c.length > 2000) for (const q of c) river[q] = 1 }
}
function laplace(h, hole, it) { // multi-pass fill
  const q = []; for (let i = 0; i < h.length; i++) if (hole[i]) q.push(i); let front = q.filter(i => isNaN(h[i])); let g = 0
  while (front.length && g++ < 400) { const nx = [], set = []; for (const i of front) { let s = 0, c = 0; const x = i % NX; for (const d of [1, -1, NX, -NX]) { const r = i + d; if (r < 0 || r >= NX * NZ || (d === 1 && x === NX - 1) || (d === -1 && x === 0)) continue; if (!isNaN(h[r])) { s += h[r]; c++ } } if (c) set.push([i, s / c]); else nx.push(i) } for (const [i, v] of set) h[i] = v; front = nx }
  for (let k = 0; k < it; k++) for (const i of q) { const x = i % NX, y = (i / NX) | 0; const l = x ? h[i - 1] : h[i], r = x < NX - 1 ? h[i + 1] : h[i], u = y ? h[i - NX] : h[i], d = y < NZ - 1 ? h[i + NX] : h[i]; h[i] += ((l + r + u + d) / 4 - h[i]) * 1.6 }
}
const surf = Float32Array.from(dem); const nanMask = new Uint8Array(NX * NZ); for (let i = 0; i < dem.length; i++) nanMask[i] = isNaN(dem[i]) ? 1 : 0
laplace(surf, nanMask, 300)
const H = Float32Array.from(surf)
{ // the flat downtown has spoil heaps, planters and ramps in the survey that read as odd mounds: grey opening, only east of the Tsuboi river
  const poly = [[375, -1030], [395, -830], [360, -640], [300, -440], [275, -230], [310, -100], [70, 240], [-215, 350], [-520, 560], [-650, 730], [-665, 1030], [-60, 1030], [20, 900], [275, 790], [425, 655], [530, 520], [625, 405], [730, 290], [880, 60], [990, -110], [1060, -190], [1140, -400], [1205, -560], [1265, -655], [1340, -735], [1450, -765], [1550, -755], [1690, -690], [1800, -660], [1950, -665], [2070, -740], [2180, -850], [2290, -960], [2300, -1330], [1030, -1330]], east = [[1190, 60], [1275, -60], [1385, -270], [1455, -420], [1545, -515], [1650, -480], [1760, -390], [1900, -360], [2050, -390], [2150, -460], [2300, -570], [2300, 60]], far = [[2290, -960], [2420, -1035], [2560, -1045], [2720, -1015], [2850, -935], [2895, -860], [2915, -790], [3000, -795], [3090, -850], [3090, -1130], [2800, -1070], [2600, -1200], [2560, -1330], [2300, -1330]], south = [[2300, -570], [2300, -760], [2420, -800], [2600, -765], [2750, -735], [2840, -610], [3090, -590], [3090, -540], [2300, -540]], oe = [[1190, 60], [1120, 150], [1060, 260], [1020, 360], [1020, 600], [2200, 600], [2200, 60]], inP = (x, z) => [poly, east, far, south, oe].some(p => inR(x, z, p)), inR = (x, z, poly) => { let c = false; for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) { const [a, b] = poly[i], [d, e] = poly[j]; if ((b > z) !== (e > z) && x < ((d - a) * (z - b)) / (e - b) + a) c = !c } return c }
  const R0 = 15, pass = (src, f) => { const t = new Float32Array(NX * NZ), o = new Float32Array(NX * NZ); for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++) { let v = src[j * NX + i]; for (let k = -R0; k <= R0; k++) v = f(v, src[j * NX + Math.min(NX - 1, Math.max(0, i + k))]); t[j * NX + i] = v } for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++) { let v = t[j * NX + i]; for (let k = -R0; k <= R0; k++) v = f(v, t[Math.min(NZ - 1, Math.max(0, j + k)) * NX + i]); o[j * NX + i] = v } return o }
  const op = pass(pass(H, Math.min), Math.max); let n = 0; for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++) { const k = j * NX + i, d = H[k] - op[k]; if (d > .45 && !water[k] && inP((i + .5) * S + X0, (j + .5) * S + Z0)) { H[k] = op[k] + .45 * Math.exp(-(d - .45) * 1.2); n++ } } console.log('flattened mounds', n)
  // ...and excavations (building sites, car-park ramps) that streets would otherwise drop into: grey closing, away from the rivers
  const cl = pass(pass(H, Math.max), Math.min), wet = pass(Float32Array.from(water), Math.max); let p = 0; for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++) { const k = j * NX + i, d = cl[k] - H[k]; if (d > .45 && !wet[k] && inP((i + .5) * S + X0, (j + .5) * S + Z0)) { H[k] = cl[k] - .45 * Math.exp(-(d - .45) * 1.2); surf[k] = H[k]; p++ } } console.log('filled pits', p)
}// smooth road surfaces inside the road mask only
{
  const m = new Float32Array(NX * NZ); for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++) { const k = (j * 2) * MX + i * 2; m[j * NX + i] = Math.max(roadMask[k], car[k]) > 127 && !water[j * NX + i] ? 1 : 0 }
  const blur = (src, r) => { const t = new Float32Array(NX * NZ), o = new Float32Array(NX * NZ), g = []; let s = 0; for (let k = -r; k <= r; k++) { const v = Math.exp(-(k * k) / (r * r / 3)); g.push(v); s += v } for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++) { let a = 0; for (let k = -r; k <= r; k++) a += src[j * NX + Math.min(NX - 1, Math.max(0, i + k))] * g[k + r]; t[j * NX + i] = a / s } for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++) { let a = 0; for (let k = -r; k <= r; k++) a += t[Math.min(NZ - 1, Math.max(0, j + k)) * NX + i] * g[k + r]; o[j * NX + i] = a / s } return o }
  const hm = new Float32Array(NX * NZ); for (let i = 0; i < hm.length; i++) hm[i] = H[i] * m[i]; const a = blur(hm, 5), b = blur(m, 5)
  for (let i = 0; i < H.length; i++) if (m[i]) { const v = a[i] / b[i]; if (Math.abs(v - H[i]) < 1.2) H[i] = v }
}
// The survey of the new levee east of Kokai is full of works heaps: even the banks out
const bank = new Uint8Array(NX * NZ); { let fr = []; for (let i = 0; i < river.length; i++) if (river[i] && i % NX > (2290 - X0) / S) fr.push(i); const seen = Uint8Array.from(river); for (let d = 1; d < 34; d++) { const n = []; for (const i of fr) for (const o of [1, -1, NX, -NX]) { const r = i + o; if (r < 0 || r >= NX * NZ || seen[r] || r % NX < (2290 - X0) / S) continue; seen[r] = 1; if ((r / NX | 0) * S + Z0 < -540) bank[r] = d; n.push(r) } fr = n } 
  const q = []; for (let i = NX; i < NX * (NZ - 1); i++) { const k = ((i / NX | 0) * 2) * MX + (i % NX) * 2; if (bank[i] > 1 && i % NX < NX - 1 && Math.max(roadMask[k], car[k]) < 128) q.push(i) }
  for (let k = 0; k < 44; k++) { const v = q.map(i => (H[i] * 2 + H[i - 1] + H[i + 1] + H[i - NX] + H[i + NX]) / 6); q.forEach((i, m) => { H[i] = v[m] }) } for (const i of q) surf[i] = H[i] }
const waterY = Float32Array.from(surf); for (let i = 0; i < waterY.length; i++) waterY[i] = NaN
{ // water sits a little below the lowest adjacent bank; bed carved below
  const dist = new Float32Array(NX * NZ); let fr = []; for (let i = 0; i < water.length; i++) if (water[i]) { const e = [1, -1, NX, -NX].some(d => !water[i + d]); if (e) { dist[i] = 1; fr.push(i) } } while (fr.length) { const n = []; for (const i of fr) for (const d of [1, -1, NX, -NX]) { const r = i + d; if (r >= 0 && r < NX * NZ && water[r] && !dist[r]) { dist[r] = dist[i] + 1; n.push(r) } } fr = n }
  for (let i = 0; i < water.length; i++) if (water[i]) { waterY[i] = surf[i] + .05; H[i] = surf[i] - Math.min(2, .5 + dist[i] * .3) }
}
const hAt = (x, z, A = H) => { const fx = Math.min(NX - 1.001, Math.max(0, (x - X0) / S - .5)), fz = Math.min(NZ - 1.001, Math.max(0, (z - Z0) / S - .5)), i = fx | 0, j = fz | 0, u = fx - i, v = fz - j, k = j * NX + i; return (A[k] * (1 - u) + A[k + 1] * u) * (1 - v) + (A[k + NX] * (1 - u) + A[k + NX + 1] * u) * v }

// ---- street grades: no step or cross-fall a car could not take. Height limits spread along the street graph, so junctions stay level
{
  const G = .16, P = [], nodeS = new Map(), link = [], add = (a, b, d) => { link[a].push([b, d]); link[b].push([a, d]) }
  for (const e of edges) { if (!isDrive(e) || e.bridge || e.cov) continue; const L = len(e.s), n = Math.max(1, Math.round(L)); let seg = 0, acc = 0, pv = -1
    for (let k = 0; k <= n; k++) { const s = L * k / n; let D = Math.hypot(e.s[seg + 1][0] - e.s[seg][0], e.s[seg + 1][1] - e.s[seg][1]); while (acc + D < s - 1e-6 && seg < e.s.length - 2) { acc += D; seg++; D = Math.hypot(e.s[seg + 1][0] - e.s[seg][0], e.s[seg + 1][1] - e.s[seg][1]) } const q = D ? Math.min(1, (s - acc) / D) : 0, x = e.s[seg][0] + (e.s[seg + 1][0] - e.s[seg][0]) * q, z = e.s[seg][1] + (e.s[seg + 1][1] - e.s[seg][1]) * q
      const node = k === 0 ? e.a : k === n ? e.b : -1; let id = node >= 0 ? nodeS.get(node) : undefined; if (id === undefined) { id = P.push({ x, z, h: hAt(x, z), w: 0 }) - 1; link.push([]); if (node >= 0) nodeS.set(node, id) } P[id].big ||= /^(trunk|primary|secondary|tertiary)/.test(e.hw); P[id].w = Math.max(P[id].w, Math.min(9, Math.max(e.cl || 2, e.cr || 2) + .6)); if (pv >= 0 && pv !== id) add(pv, id, L / n); pv = id } }
  const env = (sg, g = G, v = P.map(p => p.h * sg), use = () => true) => { const hp = [], up = (i) => { while (i) { const q = (i - 1) >> 1; if (hp[q][0] <= hp[i][0]) break; [hp[q], hp[i]] = [hp[i], hp[q]]; i = q } }, pop = () => { const r = hp[0], l = hp.pop(); if (hp.length) { hp[0] = l; let i = 0; for (;;) { let c = 2 * i + 1; if (c >= hp.length) break; if (c + 1 < hp.length && hp[c + 1][0] < hp[c][0]) c++; if (hp[c][0] >= hp[i][0]) break; [hp[c], hp[i]] = [hp[i], hp[c]]; i = c } } return r }; v.forEach((q, i) => { if (q > 1e8) return; hp.push([q, i]); up(hp.length - 1) }); while (hp.length) { const [d, i] = pop(); if (d > v[i]) continue; for (const [j, l] of link[i]) if (use(j) && d + l * g < v[j]) { v[j] = d + l * g; hp.push([v[j], j]); up(hp.length - 1) } } return v.map(q => q * sg) }
  const hi = env(1), lo = env(-1), num = new Float32Array(NX * NZ), den = new Float32Array(NX * NZ), top = new Float32Array(NX * NZ); let n = 0
  P.forEach((p, i) => { p.y = (hi[i] + lo[i]) / 2 })
  { // under Mt Tatsuta steep lanes climb straight off the main road: that one keeps its own level, and the lane starts from it
    const big = P.map(p => p.big && p.x > XN), only = i => big[i], a = env(1, .1, P.map((p, i) => big[i] ? p.h : 1e9), only), b = env(-1, .1, P.map((p, i) => big[i] ? -p.h : 1e9), only); P.forEach((p, i) => { if (big[i]) p.y = (a[i] + b[i]) / 2 }); const up = env(1, .3, P.map((p, i) => big[i] ? p.y : 1e9)), dn = env(-1, .3, P.map((p, i) => big[i] ? -p.y : 1e9)); P.forEach((p, i) => { if (p.x > XN && !big[i] && up[i] < 1e8) p.y = Math.max(dn[i], Math.min(up[i], p.y)) }) }
  P.forEach((p, i) => { const r = p.w + 2, ci = (p.x - X0) / S, cj = (p.z - Z0) / S; for (let j = Math.max(0, Math.floor(cj - r)); j <= Math.min(NZ - 1, cj + r); j++) for (let q = Math.max(0, Math.floor(ci - r)); q <= Math.min(NX - 1, ci + r); q++) { const d = Math.hypot((q + .5) - ci, (j + .5) - cj) * S; if (d > r) continue; const k = j * NX + q, w = Math.exp(-d * d / 6) + 1e-6, f = d < p.w ? 1 : (r - d) / 2; num[k] += p.y * w; den[k] += w; top[k] = Math.max(top[k], f) } })
  for (let k = 0; k < H.length; k++) { if (!den[k] || water[k]) continue; const y = num[k] / den[k], d = y - H[k], a = Math.min(1, Math.max(0, (Math.abs(d) - .1) / .15)) * top[k]; if (a > 0) { H[k] += d * a; surf[k] = H[k]; n++ } } console.log('regraded street cells', n, 'samples', P.length)
}
// ---- railway: an even line of rails, level with the streets it crosses
for (const l of [...RAIL, ...YARD]) {
  const h = l.map(q => hAt(q.x, q.z)), on = l.map(q => { const i = idx(q.x, q.z); return i >= 0 && carS[i] > .2 }), N = l.length; for (let i = 0; i < N; i++) if (l[i].b) { let a = i, b = i; while (a > 0 && l[a].b) a--; while (b < N - 1 && l[b].b) b++; if (a > 1) a--; if (b < N - 2) b++; h[i] = h[a] + (h[b] - h[a]) * (i - a) / (b - a || 1) }
  const g = (i, r) => { let s = 0, w = 0; for (let k = -r * 2; k <= r * 2; k++) { const j = Math.min(N - 1, Math.max(0, i + k)), e = Math.exp(-k * k / (r * r)); s += h[j] * e; w += e } return s / w }; const y = h.map((_, i) => g(i, 7)), pin = on.flatMap((v, i) => v ? [i] : []); l.forEach((q, i) => { let n = 0, d = 0; for (const p of pin) { const D = Math.abs(p - i) * 2; if (D > 40) continue; const w = 1 / (1 + D * D); n += (h[p] - y[p]) * w; d += w; } let m = 1e9; for (const p of pin) m = Math.min(m, Math.abs(p - i) * 2); q.y = y[i] + (d ? n / d * Math.max(0, 1 - m / 40) : 0) })
}
{ const num = new Float32Array(NX * NZ), den = new Float32Array(NX * NZ), top = new Float32Array(NX * NZ); for (const l of [...RAIL, ...YARD]) l.forEach((q, i) => { if (q.b || l[i + 1]?.b) return; const ci = (q.x - X0) / S, cj = (q.z - Z0) / S, r = 4; for (let j = Math.max(0, Math.floor(cj - r)); j <= Math.min(NZ - 1, cj + r); j++) for (let c = Math.max(0, Math.floor(ci - r)); c <= Math.min(NX - 1, ci + r); c++) { const d = Math.hypot(c + .5 - ci, j + .5 - cj) * S; if (d > r) continue; const k = j * NX + c, w = Math.exp(-d * d / 2) + 1e-6; num[k] += q.y * w; den[k] += w; top[k] = Math.max(top[k], d < 2.3 ? 1 : (r - d) / (r - 2.3)) } })
  let n = 0; for (let k = 0; k < H.length; k++) { if (!den[k] || water[k] || carS[(k / NX | 0) * 2 * MX + (k % NX) * 2] > -.6) continue; H[k] += (num[k] / den[k] - H[k]) * top[k]; surf[k] = H[k]; n++ } console.log('railway cells', n) }
// ---- bridges: deck strips
// pedestrian overpasses across a street have no usable deck height here: leave them out instead of walling off the road
{ const over = (e) => e.s.filter(p => waterNear(p, 3)).length / e.s.length, cross = (e) => e.s.some(p => { const i = idx(p[0], p[1]); return i >= 0 && carS[i] > .5 }); for (let i = edges.length - 1; i >= 0; i--) { const e = edges[i]; if (e.bridge && !isDrive(e) && over(e) < .25 && cross(e)) { console.log('overpass dropped', len(e.s) | 0, e.s[0].map(Math.round)); edges.splice(i, 1) } } }
const bridges = []
for (const e of edges) if (e.bridge && (isDrive(e) || e.hw === 'pedestrian' || e.hw === 'footway' || e.hw === 'cycleway')) {
  const s = e.s; let l = Math.max(1.5, e.mL || 1.5), r = Math.max(1.5, e.mR || 1.5); if (majorDual(e)) { l = e.mL; r = Math.min(e.mR, 5.4) } if (!isDrive(e)) { l = Math.min(l, 2.2); r = Math.min(r, 2.2) }
  const ext = (p, q, d) => { const k = Math.hypot(p[0] - q[0], p[1] - q[1]) || 1; return [p[0] + ((p[0] - q[0]) / k) * d, p[1] + ((p[1] - q[1]) / k) * d] }
  let a = s[0], b = s.at(-1); for (let i = 0; i < 12 && waterNear(a, 5); i++) a = ext(a, s[1], 1.5); for (let i = 0; i < 12 && waterNear(b, 5); i++) b = ext(b, s.at(-2), 1.5)
  const pts = [a, ...s.slice(1, -1), b], T = len(pts); let ya = surfMax(a), yb = surfMax(b), d = 0; if (isDrive(e) && Math.abs(ya - yb) > 3) ya = yb = Math.max(ya, yb)
  bridges.push({ pts: pts.map((p, i) => { if (i) d += Math.hypot(p[0] - pts[i - 1][0], p[1] - pts[i - 1][1]); const t = d / T; return [p[0], p[1], ya + (yb - ya) * t + .02 + Math.sin(Math.PI * t) * Math.min(.5, T * .006)] }), l, r, sw: e.sw || 0, foot: isDrive(e) ? 0 : 1, major: majorDual(e) ? 1 : 0, name: e.name })
}
function waterNear(p, r) { for (let a = 0; a < 8; a++) { const x = p[0] + Math.cos(a * .785) * r, z = p[1] + Math.sin(a * .785) * r, i = ((x - X0) / S) | 0, j = ((z - Z0) / S) | 0; if (water[j * NX + i]) return true } return false }
function surfMax(p) { let m = -1e9; for (let a = 0; a < 8; a++) m = Math.max(m, hAt(p[0] + Math.cos(a * .785) * 1.5, p[1] + Math.sin(a * .785) * 1.5, surf)); return m }
console.log('bridges', bridges.length, bridges.map(b => b.name + ':' + (len(b.pts) | 0) + 'm w' + (b.l + b.r).toFixed(0)).join(' '))

// =================================================== buildings → prisms
const cross = (t) => { const a = [t[3] - t[0], t[4] - t[1], t[5] - t[2]], b = [t[6] - t[0], t[7] - t[1], t[8] - t[2]]; const n = [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], l = Math.hypot(...n) || 1; return n.map(v => v / l) }
function parts(q) {
  const ups = []; for (let i = 0; i < q.tri.length; i += 9) { const t = q.tri.slice(i, i + 9); if (cross(t)[1] > .3) ups.push(t) }
  const key = (x, z) => Math.round(x * 20) + ',' + Math.round(z * 20); const em = new Map(), par = ups.map((_, i) => i), f = (i) => par[i] === i ? i : (par[i] = f(par[i])); const top = ups.map(t => Math.max(t[1], t[4], t[7]))
  ups.forEach((t, i) => { for (let k = 0; k < 3; k++) { const a = key(t[k * 3], t[k * 3 + 2]), b = key(t[((k + 1) % 3) * 3], t[((k + 1) % 3) * 3 + 2]), e = a < b ? a + '|' + b : b + '|' + a; for (const j of em.get(e) || []) if (Math.abs(top[i] - top[j]) < 1.2) par[f(i)] = f(j); em.set(e, [...(em.get(e) || []), i]) } })
  const g = new Map(); ups.forEach((t, i) => { const r = f(i); g.set(r, [...(g.get(r) || []), t]) })
  const out = []
  for (const ts of g.values()) {
    const cnt = new Map(), pos = new Map(); for (const t of ts) for (let k = 0; k < 3; k++) { const m = (k + 1) % 3, a = key(t[k * 3], t[k * 3 + 2]), b = key(t[m * 3], t[m * 3 + 2]); if (a === b) continue; pos.set(a, [t[k * 3], t[k * 3 + 2]]); pos.set(b, [t[m * 3], t[m * 3 + 2]]); if (cnt.has(b + '|' + a)) cnt.delete(b + '|' + a); else cnt.set(a + '|' + b, 1) }
    const nxt = new Map(); for (const k of cnt.keys()) { const [a, b] = k.split('|'); nxt.set(a, [...(nxt.get(a) || []), b]) }
    const loops = []; while (nxt.size) { const st = nxt.keys().next().value; let c = st; const l = []; let g = 0; while (nxt.has(c) && g++ < 2000) { const o = nxt.get(c), n = o.pop(); if (!o.length) nxt.delete(c); l.push(pos.get(c)); c = n; if (c === st) break } if (l.length > 2) loops.push(l) }
    let area = 0, hs = 0; for (const t of ts) { const a = Math.abs((t[3] - t[0]) * (t[8] - t[2]) - (t[6] - t[0]) * (t[5] - t[2])) / 2; area += a; hs += a * (t[1] + t[4] + t[7]) / 3 }
    if (area < 3) continue
    const pa = (l) => { let s = 0; for (let i = 0; i < l.length; i++) { const p = l[i], n = l[(i + 1) % l.length]; s += p[0] * n[1] - n[0] * p[1] } return s / 2 }
    loops.sort((a, b) => Math.abs(pa(b)) - Math.abs(pa(a)))
    const simp = (l) => { let c = true; l = l.slice(); while (c && l.length > 3) { c = false; for (let i = 0; i < l.length; i++) { const a = l[(i + l.length - 1) % l.length], b = l[i], d = l[(i + 1) % l.length], L = Math.hypot(d[0] - a[0], d[1] - a[1]); if (L < .05 || Math.abs((d[0] - a[0]) * (a[1] - b[1]) - (a[0] - b[0]) * (d[1] - a[1])) / L < .12) { l.splice(i, 1); c = true; break } } } return l }
    const ls = loops.map(simp).filter(l => l.length > 2 && Math.abs(pa(l)) > 1.5).map((l, i) => (pa(l) > 0) === (i === 0) ? l : l.reverse()) // outer: positive area in x/z
    if (ls.length) out.push({ loops: ls, top: hs / area, area: Math.abs(pa(ls[0])) })
  }
  return out
}
const arc = edges.filter(e => e.cov && /下通|上通|新市街|玉屋/.test(e.name)); const onArc = (loops) => { let n = 0, t = 0; for (const e of arc) for (const p of e.s) { if (pip(p, loops[0])) n++ } return n }
function pip(p, l) { let c = false; for (let i = 0, j = l.length - 1; i < l.length; j = i++) if ((l[i][1] > p[1]) !== (l[j][1] > p[1]) && p[0] < ((l[j][0] - l[i][0]) * (p[1] - l[i][1])) / (l[j][1] - l[i][1]) + l[i][0]) c = !c; return c }
const named = ways.filter(w => w.tags.building && w.tags.name && w.nodes.length > 3).map(w => { const p = wayPts(w); return { n: w.tags.name, c: [p.reduce((a, q) => a + q[0], 0) / p.length, p.reduce((a, q) => a + q[1], 0) / p.length], p } })
const B = [], arcades = [], CASTLE = []
const lv = new Map(ways.filter(w => w.tags['building:levels']).map(w => [w.id, 1]))
// East of Kokai the 3D survey is older than the widening of the Shirakawa: houses that made way for the levee go, houses built since (OSM outlines) come in
const LEVEE = [[2315, -966], [2400, -996], [2460, -1012], [2507, -1029], [2552, -1025], [2595, -1017], [2610, -1005], [2632, -987], [2660, -986], [2670, -974], [2700, -970], [2700, -930], [2595, -985], [2525, -985], [2440, -965], [2300, -925]]
const outl = ways.filter(w => w.tags.building && w.nodes[0] === w.nodes.at(-1)).map(w => ({ t: w.tags, l: wayPts(w).slice(0, -1) })).filter(o => o.l.length > 2 && o.l.some(p => p[0] > 2290 || isOe(...p) && p[1] > 60)), covered = (l, test) => { const xs = l.map(p => p[0]), zs = l.map(p => p[1]); let n = 0, h = 0; for (let x = Math.min(...xs) + .5; x < Math.max(...xs); x++) for (let z = Math.min(...zs) + .5; z < Math.max(...zs); z++) if (pip([x, z], l)) { n++; if (test([x, z])) h++ } return n ? h / n : 1 }
for (const q of bl) {
  if (q.age === 2 && pip([q.cx, q.cz], LEVEE) && !outl.some(o => pip([q.cx, q.cz], o.l))) continue
  const ps = parts(q); if (!ps.length) continue; const main = ps.reduce((a, b) => a.area > b.area ? a : b)
  if (onArc(main.loops) > 12) { arcades.push({ loops: main.loops, top: main.top }); continue }
  const nm = named.find(n => pip([q.cx, q.cz], n.p)) || named.find(n => main.loops[0] && pip(n.c, main.loops[0]))
  for (const p of ps) { let g = 1e9; for (const v of p.loops[0]) g = Math.min(g, hAt(v[0], v[1])); p.g = g }
  B.push({ ps, usage: q.usage, st: q.st, fl: q.fl || 0, name: nm?.n || q.name || '', cx: q.cx, cz: q.cz, h: q.h, age: q.age })
}
{ const near = B.filter(b => b.cx > 2250 || b.age === 5); let n = 0
  for (const { t, l } of outl) { const cx = l.reduce((a, p) => a + p[0], 0) / l.length, cz = l.reduce((a, p) => a + p[1], 0) / l.length; const oe = isOe(cx, cz) && cz > 60; if (cx < 2313 && !oe || !live(cx, cz, 5)) continue; if (covered(l, p => near.some(b => Math.hypot(b.cx - p[0], b.cz - p[1]) < 70 && b.ps.some(q => pip(p, q.loops[0])))) > .1) continue
    const A = l.reduce((s, p, i) => { const q = l[(i + 1) % l.length]; return s + p[0] * q[1] - q[0] * p[1] }, 0) / 2, S2 = Math.abs(A); if (S2 < 25) continue; const g = Math.min(...l.map(p => hAt(p[0], p[1]))), h = parseFloat(t.height) || (+t['building:levels'] ? +t['building:levels'] * 2.9 + 1 : S2 > 350 ? 7.5 : S2 > 200 ? 9.4 : S2 < 50 ? 3.4 : 6.6)
    B.push({ ps: [{ loops: [A > 0 ? l : l.slice().reverse()], top: g + h, g, area: S2 }], usage: S2 > 350 ? '商業施設' : S2 > 200 || t.building === 'apartments' ? '共同住宅' : '住宅', st: S2 > 200 ? '鉄骨造' : '木造・土蔵造', fl: +t['building:levels'] || 0, name: t.name || '', cx, cz, h, age: oe ? 5 : 2 }); n++ } console.log('built since the survey', n); const a = B.filter(b => b.age !== 5 && before(b.cx, b.cz)), b = B.filter(b => b.age !== 5 && !before(b.cx, b.cz)), c = B.filter(b => b.age === 5); B.length = 0; for (const q of a) B.push(q); for (const q of b) { q.age = 4; B.push(q) } for (const q of c) { q.age = 5; B.push(q) } }
console.log('buildings', B.length, 'arcades', arcades.length)
if (process.argv.includes('--names')) console.log(B.filter(b => b.name).map(b => `${b.name}(${b.cx | 0},${b.cz | 0},h${b.h},p${b.ps.length})`).join(' '))
// building height raster (cm above datum)
let bb = ''; B.forEach((b, i) => { for (const p of b.ps) { const v = Math.round(p.top * 100) + 1000; bb += `<path d="${p.loops.map(l => svgPath(l, kM)).join('')}" fill-rule="evenodd" fill="rgb(${v >> 8},${v & 255},255)"/>` } })
const br = await raster(bb, true); const bH = new Float32Array(MX * MZ); for (let i = 0; i < bH.length; i++) bH[i] = br[i * 3 + 2] > 200 ? ((br[i * 3] << 8) + br[i * 3 + 1] - 1000) / 100 : -100
const bAt = (x, z) => { const i = idx(x, z); return i < 0 ? -100 : bH[i] }
let ab = ''; for (const a of arcades) ab += `<path d="${svgPath(a.loops[0], kM)}" fill="#fff"/>`; for (const e of edges) if (e.hw === 'pedestrian' && !e.cov) ab += `<path d="${svgPath(e.s, kM, false)}" fill="none" stroke="#fff" stroke-width="${Math.max(4, Math.min(22, e.mL + e.mR)) * kM}"/>`
const arcMask = mono(await raster(ab))
const arcAt = (x, z) => { const i = idx(x, z); return i >= 0 && arcMask[i] > 127 }
const major = mono(await raster(edges.filter(e => isDrive(e) && (majorDual(e) || e.sw >= 2.3)).map(e => `<path d="${svgPath(e.s, kM, false)}" fill="none" stroke="#fff" stroke-width="${(e.mL + e.mR + 3) * kM}"/>`).join('')))

// edge flags + neighbour heights
const strs = [], si = new Map(); const str = (s) => { if (!si.has(s)) { si.set(s, strs.length); strs.push(s) } return si.get(s) }
const bin = []; let nEdge = 0, hid = 0
for (const b of B) for (const p of b.ps) for (const l of p.loops) { l.fl = l.map((a, i) => { const c = l[(i + 1) % l.length], dx = c[0] - a[0], dz = c[1] - a[1], L = Math.hypot(dx, dz) || 1, nx = dz / L, nz = -dx / L // outward (outer loop positive area, z south)
  let mn = 1e9, front = 1; const ns = Math.max(1, Math.min(6, Math.round(L / 3))); let near = 0
  for (let k = 0; k < ns; k++) { const t = (k + .5) / ns, x = a[0] + dx * t, z = a[1] + dz * t; const h = Math.max(bAt(x + nx * .45, z + nz * .45), bAt(x + nx * .9, z + nz * .9)); mn = Math.min(mn, h); if (bAt(x + nx * 2.2, z + nz * 2.2) > p.top - 3) near++; for (const d of [.8, 1.6, 2.6, 4]) { const X = x + nx * d, Z = z + nz * d, q = idx(X, Z); if (q < 0) break; if (arcMask[q] > 127) { front = Math.max(front, 4); break } if (roadMask[q] > 127) { front = Math.max(front, major[q] > 127 ? 3 : 2); break } if (bH[q] > 0) break } }
  nEdge++; if (mn > p.top - .4) { hid++; return { f: 0, y: 0 } } return { f: near > ns / 2 && front < 2 ? 5 : front, y: mn > p.g + 1 ? mn : 0 } }) }
console.log('wall edges', nEdge, 'hidden', hid)
const USE = ['不明', '住宅', '共同住宅', '店舗等併用住宅', '店舗等併用共同住宅', '商業施設', '業務施設', '宿泊施設', '官公庁施設', '文教厚生施設', '運輸倉庫施設', '工場', '作業所併用住宅', '供給処理施設', '農林漁業用施設', '商業系複合施設', 'その他', '防衛施設']
const ST = ['不明', '木造・土蔵造', '鉄骨造', '鉄筋コンクリート造', '鉄骨鉄筋コンクリート造', '軽量鉄骨造', 'レンガ造・コンクリートブロック造・石造']
// roof colour from the aerial photo
const ortho = await sharp(W + '/ortho.png').removeAlpha().raw().toBuffer()
const oAt = (x, z) => { const i = idx(x, z); return i < 0 ? [90, 90, 90] : [ortho[i * 3], ortho[i * 3 + 1], ortho[i * 3 + 2]] }
let hold = 0; const bOut = B.map(b => (!hold && b.age === 4 && (hold = seed), { u: Math.max(0, USE.indexOf(b.usage)), s: Math.max(0, ST.indexOf(b.st)), f: b.fl, n: b.name ? str(b.name) : -1, p: b.ps.map(p => { const c = [[], [], []]; for (let k = 0; k < 60; k++) { const l = p.loops[0], a = l[(rnd() * l.length) | 0], d = l[(rnd() * l.length) | 0], t = rnd(), x = a[0] + (d[0] - a[0]) * t, z = a[1] + (d[1] - a[1]) * t; if (pip([x, z], l)) oAt(x, z).forEach((v, i) => c[i].push(v)) } const rc = c.map(v => v.length ? v.sort((a, b) => a - b)[(v.length * .6) | 0] : 120); return { t: +p.top.toFixed(2), g: +p.g.toFixed(2), c: rc, l: p.loops.map(l => l.flatMap((v, i) => [Math.round(v[0] * 100), Math.round(v[1] * 100), l.fl[i].f, l.fl[i].y ? Math.round(l.fl[i].y * 100) : 0])) } }) }))

// =================================================== land-cover weights
const areas = (f, m = 0) => ways.filter(w => f(w.tags) && w.nodes[0] === w.nodes.at(-1)).map(w => svgPath(wayPts(w), kM))
const castleZone = [[-420, -260], [130, -260], [165, 60], [95, 215], [-60, 330], [-420, 480]]
const veg = new Float32Array(MX * MZ) // greenness from orthophoto
for (let i = 0; i < MX * MZ; i++) { const r = ortho[i * 3], g = ortho[i * 3 + 1], b = ortho[i * 3 + 2], l = (r + g + b) / 3; const ex = (2 * g - r - b) / (l + 20); const warm = (r - b) / (l + 20); veg[i] = l < 175 ? Math.max(0, Math.min(1, (ex - .03) * 9 + Math.max(0, warm - .22) * 1.6)) : 0 }
const boxBlur = (src, r) => { const t = new Float32Array(MX * MZ), o = new Float32Array(MX * MZ), n = 2 * r + 1; for (let y = 0; y < MZ; y++) { let a = 0; for (let x = -r; x <= r; x++) a += src[y * MX + Math.max(0, x)]; for (let x = 0; x < MX; x++) { t[y * MX + x] = a / n; a += src[y * MX + Math.min(MX - 1, x + r + 1)] - src[y * MX + Math.max(0, x - r)] } } for (let x = 0; x < MX; x++) { let a = 0; for (let y = -r; y <= r; y++) a += t[Math.max(0, y) * MX + x]; for (let y = 0; y < MZ; y++) { o[y * MX + x] = a / n; a += t[Math.min(MZ - 1, y + r + 1) * MX + x] - t[Math.max(0, y - r) * MX + x] } } return o }
const vb = boxBlur(boxBlur(veg, 3), 3)
const parkM = mono(await raster(areas(t => t.leisure === 'park' || t.leisure === 'garden' || ['grass', 'forest'].includes(t.landuse) || t.natural === 'wood').map(d => `<path d="${d}" fill="#fff"/>`).join('') + `<path d="${svgPath(castleZone, kM)}" fill="#fff"/>`))
const lotM = mono(await raster(areas(t => t.amenity === 'parking').map(d => `<path d="${d}" fill="#fff"/>`).join('')))
const schoolM = mono(await raster(areas(t => t.leisure === 'pitch' || t.leisure === 'playground').map(d => `<path d="${d}" fill="#fff"/>`).join('')))

// the wooded foot of Mt Tatsuta: closed canopy apart from a meadow and the garden of a house
const WOOD = [[2596, -1545], [2600, -1470], [2606, -1418], [2655, -1402], [2690, -1370], [2695, -1300], [2680, -1262], [2760, -1240], [2800, -1262], [2850, -1270], [2875, -1290], [2890, -1340], [2925, -1400], [2950, -1430], [2990, -1440], [3095, -1480], [3095, -1545]], GLADE = [[[2672, -1395], [2690, -1425], [2735, -1420], [2730, -1400], [2702, -1380]], [[2752, -1545], [2752, -1480], [2730, -1460], [2735, -1445], [2765, -1450], [2785, -1470], [2815, -1500], [2815, -1545]]]
const woodM = mono(await raster(`<path d="${svgPath(WOOD, kM)}" fill="#fff"/>` + GLADE.map(l => `<path d="${svgPath(l, kM)}" fill="#000"/>`).join('')))
{ // the east side of the hill: wherever the photo shows closed canopy
  const c = boxBlur(boxBlur(veg, 7), 7), l = boxBlur(boxBlur(Float32Array.from(veg, (_, i) => ortho[i * 3 + 1]), 7), 7), a = Math.round((LIVE[2][2] - X0) / P), b = Math.round((-640 - Z0) / P); let n = 0; for (let j = 0; j < b; j++) for (let i = a; i < MX; i++) if (c[j * MX + i] > .5 && l[j * MX + i] < 143 && !bank[(j >> 1) * NX + (i >> 1)]) { woodM[j * MX + i] = 255; n++ } console.log('canopy', (n * P * P / 1e4).toFixed(1), 'ha') }
const crown = mono(await raster(edges.filter(e => !isDrive(e) && !e.cov && e.s.some(p => p[0] > 2290 && p[1] < -540)).map(e => `<path d="${svgPath(e.s, kM, false)}" fill="none" stroke="#fff" stroke-width="${3.8 * kM}" stroke-linejoin="round"/>`).join(''))) // the concrete path along the top of the levee
// The Tsuboi River park: lawns (the photo shows them in their dry winter state), sports grounds, and the wild strip along the river
const GREEN = [[1222, -2318], [1352, -2318], [1352, -2050], [1330, -1935], [1290, -1880], [1250, -1868], [1120, -1868], [1000, -1866], [905, -1870], [895, -1880], [980, -1950], [1040, -2040], [1150, -2090], [1190, -2150], [1200, -2210]], REEDS = [[812, -1965], [848, -1880], [885, -1870], [980, -1955], [1040, -2045], [1145, -2092], [1186, -2160], [1198, -2230], [1228, -2310], [1240, -2335], [1330, -2360], [1318, -2500], [1130, -2500], [1105, -2340], [1080, -2240], [1010, -2140], [930, -2055], [840, -1985]]
const DIRT = [[[1233, -2230], [1240, -2262], [1262, -2280], [1300, -2280], [1322, -2262], [1332, -2230], [1332, -2150], [1326, -2125], [1306, -2106], [1284, -2101], [1262, -2106], [1240, -2125], [1233, -2150]], [[1104, -2040], [1110, -2048], [1130, -2052], [1152, -2047], [1160, -2036], [1160, -2022], [1146, -2006], [1128, -2010], [1108, -2024]], [[1062, -1915], [1064, -1938], [1078, -1950], [1092, -1948], [1099, -1936], [1098, -1920], [1084, -1912]], [[940, -1880], [983, -1884], [984, -1836], [945, -1828], [933, -1860]], [[944, -1826], [980, -1833], [992, -1788], [960, -1784]], [[1341, -2250], [1351, -2250], [1351, -2136], [1341, -2136]]]
const poly = async l => mono(await raster(l.map(p => `<path d="${svgPath(p, kM)}" fill="#fff"/>`).join(''))), greenM = await poly([GREEN, [[863, -1672], [968, -1670], [962, -1560], [866, -1556]]]), reedM = await poly([REEDS]), dirtM = await poly(DIRT)
// ---- output textures. A: carriageway sdf, road sdf, arcade, tram bed | B: grass, sand, parking, ao(building proximity)
const bm = new Uint8Array(MX * MZ); for (let i = 0; i < bm.length; i++) bm[i] = bH[i] > 0 ? 255 : 0
const bS = sdf(bm)
const carB = boxBlur(boxBlur(boxBlur(carS, 3), 3), 2), roadB = boxBlur(boxBlur(roadS, 2), 2)
const A = Buffer.alloc(MX * MZ * 3), Bb = Buffer.alloc(MX * MZ * 3), enc = (d, r = 6) => Math.max(0, Math.min(255, Math.round(127.5 + (d / r) * 127.5)))
const arcB = boxBlur(Float32Array.from(arcMask, v => v / 255), 1), trB = boxBlur(boxBlur(sdf(Uint8Array.from(tramMask, (v, i) => Math.max(v, railMask[i]))), 3), 2)
for (let i = 0; i < MX * MZ; i++) { A[i * 3] = enc(carB[i]); A[i * 3 + 1] = enc(roadB[i]); A[i * 3 + 2] = enc(trB[i]); const pk = parkM[i] > 127, bk = bank[(i / MX >> 1) * NX + (i % MX >> 1)] && bS[i] < -1, wd = woodM[i] > 127; Bb[i * 3] = Math.round(255 * Math.max(0, Math.min(1, wd ? .55 + vb[i] * .4 : bk ? crown[i] > 127 ? 0 : Math.min(.95, (bank[(i / MX >> 1) * NX + (i % MX >> 1)] > 9 ? .62 : .3) + vb[i] * 2) : pk ? .25 + vb[i] * 1.4 : vb[i] * 1.3 - .25))); Bb[i * 3 + 1] = schoolM[i] > 127 ? 255 : bk ? crown[i] > 127 ? 0 : Math.round(120 * Math.max(0, 1 - vb[i] * 4)) * (bank[(i / MX >> 1) * NX + (i % MX >> 1)] > 9 ? .3 : 1) : pk ? Math.round(255 * Math.max(0, .8 - vb[i] * 1.5)) : 0; Bb[i * 3 + 2] = arcMask[i] > 127 ? 255 : lotM[i] > 127 ? 128 : Math.round(110 * Math.max(0, 1 + Math.min(0, bS[i]) / 4)) }
for (let i = 0; i < MX * MZ; i++) if (railS[i] > .2 && carS[i] < 0) { Bb[i * 3] = 0; Bb[i * 3 + 1] = 0 } else if (dirtM[i] > 127) { Bb[i * 3] = Math.round(70 * vb[i]); Bb[i * 3 + 1] = 255; Bb[i * 3 + 2] = 0 } else if (greenM[i] > 127 && lotM[i] < 128) { Bb[i * 3] = Math.round(255 * (.72 + vb[i] * .28)); Bb[i * 3 + 1] = 0; Bb[i * 3 + 2] = 0 } else if (reedM[i] > 127) { Bb[i * 3] = 235; Bb[i * 3 + 1] = 0; Bb[i * 3 + 2] = 0 }
await sharp(Bb, { raw: { width: MX, height: MZ, channels: 3 } }).resize(MX / 2).webp({ quality: 88 }).toFile(OUT + '/splatB.webp')

// =================================================== contours → curbs + edge lines
function contour(field, iso) { // marching squares on every pixel, returns polylines
  const segs = new Map(); const key = (x, y) => Math.round(x * 64) + ',' + Math.round(y * 64), pt = new Map()
  const add = (a, b) => { const ka = key(...a), kb = key(...b); if (ka === kb) return; pt.set(ka, a); pt.set(kb, b); segs.set(ka, [...(segs.get(ka) || []), kb]) }
  for (let y = 1; y < MZ - 2; y++) for (let x = 1; x < MX - 2; x++) { const i = y * MX + x, a = field[i] - iso, b = field[i + 1] - iso, c = field[i + MX + 1] - iso, d = field[i + MX] - iso; const k = (a > 0 ? 1 : 0) | (b > 0 ? 2 : 0) | (c > 0 ? 4 : 0) | (d > 0 ? 8 : 0); if (!k || k === 15) continue
    const T = [x + a / (a - b), y], Rr = [x + 1, y + b / (b - c)], Bt = [x + d / (d - c), y + 1], Lf = [x, y + a / (a - d)]
    const tb = { 1: [[Lf, T]], 2: [[T, Rr]], 3: [[Lf, Rr]], 4: [[Rr, Bt]], 5: [[Lf, T], [Rr, Bt]], 6: [[T, Bt]], 7: [[Lf, Bt]], 8: [[Bt, Lf]], 9: [[Bt, T]], 10: [[T, Rr], [Bt, Lf]], 11: [[Bt, Rr]], 12: [[Rr, Lf]], 13: [[Rr, T]], 14: [[T, Lf]] }[k]; for (const s of tb) add(s[0], s[1]) }
  const lines = [], indeg = new Map(); for (const v of segs.values()) for (const k of v) indeg.set(k, (indeg.get(k) || 0) + 1)
  const starts = [...segs.keys()].filter(k => !indeg.get(k)); const walk = (s) => { const l = [pt.get(s)]; let c = s; while (segs.has(c)) { const v = segs.get(c), n = v.pop(); if (!v.length) segs.delete(c); l.push(pt.get(n)); c = n; if (c === s) break } if (l.length > 4) lines.push(l) }
  starts.forEach(walk); while (segs.size) walk(segs.keys().next().value)
  return lines.map(l => rdp(l, .12).map(p => [(p[0] + .5) * P + X0, (p[1] + .5) * P + Z0]))
}
function rdp(p, e) { const keep = new Uint8Array(p.length); keep[0] = keep[p.length - 1] = 1; const st = [[0, p.length - 1]]; while (st.length) { const [a, b] = st.pop(); let m = 0, k = -1; const A = p[a], B = p[b], L = Math.hypot(B[0] - A[0], B[1] - A[1]); for (let i = a + 1; i < b; i++) { const d = L < 1e-6 ? Math.hypot(p[i][0] - A[0], p[i][1] - A[1]) : Math.abs((B[0] - A[0]) * (A[1] - p[i][1]) - (A[0] - p[i][0]) * (B[1] - A[1])) / L; if (d > m) { m = d; k = i } } if (m > e) { keep[k] = 1; st.push([a, k], [k, b]) } } return p.filter((_, i) => keep[i]) }
const sm = carB
const sampleA = (F, x, z) => { const i = idx(x, z); return i < 0 ? -9 : F[i] }
const curbs = []; for (const l of contour(sm, 0)) { let cur = []; const fl = () => { if (cur.length > 1 && len(cur) > 1.2) curbs.push(cur); cur = [] }; const r = resample(l, 1); for (let i = 0; i < r.length; i++) { const p = r[i], [tx, tz] = tang(r, i); const o1 = sampleA(roadS, p[0] + tz * 1.1, p[1] - tx * 1.1), o2 = sampleA(roadS, p[0] - tz * 1.1, p[1] + tx * 1.1); const ok = Math.min(o1, o2) > .15 && sampleA(roadS, p[0], p[1]) > .8 && !arcAt(p[0] + tz * 1.5, p[1] - tx * 1.5) && !arcAt(p[0] - tz * 1.5, p[1] + tx * 1.5); if (ok) cur.push(p); else fl() } fl() }
const eline = []; const drS = boxBlur(boxBlur(boxBlur(sdf(car), 3), 3), 2); for (const l of contour(drS, .55)) { const r = resample(l, 1.5); let cur = []; for (let i = 0; i < r.length; i++) { const p = r[i]; if (trB[Math.max(0, idx(p[0], p[1]))] < -.4 && sampleA(roadS, p[0], p[1]) > .3) cur.push(p); else { if (cur.length > 3) eline.push(cur); cur = [] } } if (cur.length > 3) eline.push(cur) }
// Shiromi-cho street is a brick shopping lane: no white lines, a row of small trees on its north side
const shiromi = edges.filter(e => e.name === '城見町通り' && e.s[0][0] < 190), inBrick = (x, z) => shiromi.some(e => e.s.some(q => Math.hypot(q[0] - x, q[1] - z) < 7))
for (let i = eline.length - 1; i >= 0; i--) { const keep = eline[i].filter(p => !inBrick(p[0], p[1])); if (keep.length < eline[i].length) { if (keep.length > 3 && keep.every((p, k) => !k || Math.hypot(p[0] - keep[k - 1][0], p[1] - keep[k - 1][1]) < 4)) eline[i] = keep; else eline.splice(i, 1) } }
console.log('curb lines', curbs.length, 'edge lines', eline.length)

// =================================================== junctions, crosswalks, signals
const inc = gnodes.map(() => []); edges.forEach((e, i) => { inc[e.a].push(i); inc[e.b].push(i) })
const drv = (e) => isDrive(e) && e.hw !== 'service' && !e.cov
const sigN = gnodes.map((g, i) => i).filter(i => gnodes[i].sig || edges.some(() => 0)); for (const [id, t] of ntag) if (t.highway === 'traffic_signals' && inside(nodes.get(id)) && !gn.has(id)) { /* mid-edge signal */ }
const sigPts = [...ntag].filter(([id, t]) => t.highway === 'traffic_signals' && inside(nodes.get(id), 6)).map(([id]) => nodes.get(id)).sort((a, b) => (late(...a) === 2 ? 1 : 0) - (late(...b) === 2 ? 1 : 0))
// cluster into intersections
const cl = []; for (const p of sigPts) { const c = cl.find(c => c.some(q => Math.hypot(p[0] - q[0], p[1] - q[1]) < 30)); if (c) c.push(p); else cl.push([p]) }
const inter = cl.map(c => ({ c: [c.reduce((a, p) => a + p[0], 0) / c.length, c.reduce((a, p) => a + p[1], 0) / c.length], r: 0 })); for (let i = 0; i < inter.length; i++) inter[i].r = Math.max(9, ...cl[i].map(p => Math.hypot(p[0] - inter[i].c[0], p[1] - inter[i].c[1]) + 7))
for (const q of inter) if (Math.hypot(q.c[0] - SC[0], q.c[1] - SC[1]) < 3) q.s = 1
const marks = { cw: [], stop: [], tomare: [], arrow: [], dash: [], center: [] }, signals = []
const xing = [...ntag].filter(([id, t]) => t.highway === 'crossing' && inside(nodes.get(id), 6)).map(([id]) => id)
const crossAt = (e, d, dirIn, sig) => { // crosswalk centred at arclength d on edge
  let acc = 0; for (let i = 1; i < e.s.length; i++) { const a = e.s[i - 1], b = e.s[i], l = Math.hypot(b[0] - a[0], b[1] - a[1]); if (acc + l >= d || i === e.s.length - 1) { const t = Math.min(1, (d - acc) / l), p = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t], tx = (b[0] - a[0]) / l, tz = (b[1] - a[1]) / l; const w = e.cl + e.cr; const c = [p[0] + tz * (e.cl - w / 2), p[1] - tx * (e.cl - w / 2)]; const o = { c, t: [tx, tz], w: w - .5, d: e.sw >= 2.3 || majorDual(e) ? 4 : 3, sig }; if (marks.cw.some(q => Math.hypot(q.c[0] - c[0], q.c[1] - c[1]) < Math.min(w, 9) * .6)) return null; marks.cw.push(o); return { p, tx, tz, o } } acc += l } }
for (const e of edges) { // signalised approaches
  if (!drv(e)) continue
  for (const end of [0, 1]) {
    const n = end ? e.b : e.a, np = gnodes[n].p, far = gnodes[end ? e.a : e.b].p; const it = inter.findIndex(q => Math.hypot(np[0] - q.c[0], np[1] - q.c[1]) < q.r); if (it < 0 || inter[it].s) continue; const Q = inter[it]
    if (Math.hypot(far[0] - Q.c[0], far[1] - Q.c[1]) < Q.r + 4) continue // link inside the junction
    // distance from the node where the cross street's carriageway ends
    let clr = 3; for (const k of inc[n]) { const o = edges[k]; if (o === e || !drv(o)) continue; const ta = tang(e.s, end ? e.s.length - 1 : 0), tb = tang(o.s, o.b === n ? o.s.length - 1 : 0), sn = Math.abs(ta[0] * tb[1] - ta[1] * tb[0]); if (sn > .5) clr = Math.max(clr, Math.max(o.cl, o.cr) / sn + .5) }
    const hasSw = e.sw > 0; const d = clr + (hasSw ? 3.2 : 2); if (e.len < d + 6) continue
    const inbound = end === 1 || !e.one; const s = crossAt(e, end ? e.len - d : d, end, 1); if (!s) continue
    const dir = end ? 1 : -1 // travel direction towards the junction, along edge tangent
    if (inbound) { const hw_ = s.o.d / 2 + 1.6, q = [s.p[0] - s.tx * dir * hw_, s.p[1] - s.tz * dir * hw_], tx = s.tx * dir, tz = s.tz * dir, l = end ? e.cl : e.cr, r = e.one ? e.cr : 0; marks.stop.push({ a: [q[0] + tz * (l - .4), q[1] - tx * (l - .4)], b: [q[0] - tz * (r - .2), q[1] + tx * (r - .2)] }); signals.push({ it, e: edges.indexOf(e), end, d: d + hw_, t: [tx, tz], l, p: [np[0], np[1]], big: majorDual(e) || e.sw >= 2.3 ? 1 : 0, far: [Q.c[0], Q.c[1]] }) }
  }
}
{ const it = inter.findIndex(q => q.s), walk = (a, b, d) => { const l = Math.hypot(b[0] - a[0], b[1] - a[1]), nx = (b[0] - a[0]) / l, nz = (b[1] - a[1]) / l; marks.cw.push({ c: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], t: [-nz, nx], w: l, d, sig: 1 }) }
  walk([1244.6, -743.5], [1246, -765], 4); walk([1270.2, -749.5], [1268.4, -767], 4); walk([1248.6, -762.6], [1268.6, -751.4], 4) // west, east, and the long diagonal
  walk([1247.4, -745.6], [1254.6, -753.2], 4); walk([1259.4, -758.9], [1265.4, -765.2], 4); walk([1249, -742.6], [1267.2, -748.6], 4) // the other diagonal in two parts, and the wide south arm
  for (const [e, end, d] of [[scr.s, 1, 15.2], [scr.e, 1, 18.2], [scr.ww, 0, 3.4]]) { let acc = 0, p = null, t = null; const at = end ? e.len - d : d; for (let i = 1; i < e.s.length && !p; i++) { const a = e.s[i - 1], b = e.s[i], l = Math.hypot(b[0] - a[0], b[1] - a[1]); if (acc + l >= at) { const u = (at - acc) / l; p = [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u]; t = [(b[0] - a[0]) / l, (b[1] - a[1]) / l] } acc += l }
    const g = end ? 1 : -1, tx = t[0] * g, tz = t[1] * g, l = end ? e.cl : e.cr; marks.stop.push({ a: [p[0] + tz * (l - .4), p[1] - tx * (l - .4)], b: [p[0] + tz * .2, p[1] - tx * .2] }); signals.push({ it, e: edges.indexOf(e), end, d, t: [tx, tz], l, p: SC, big: 1, far: SC }) } }
for (const id of xing) { const p = nodes.get(id); const e = edges.find(e => drv(e) && e.nid.includes(id)); if (!e) continue; let d = 0, best = 1e9, acc = 0; for (let i = 0; i < e.s.length; i++) { if (i) acc += Math.hypot(e.s[i][0] - e.s[i - 1][0], e.s[i][1] - e.s[i - 1][1]); const q = Math.hypot(e.s[i][0] - p[0], e.s[i][1] - p[1]); if (q < best) { best = q; d = acc } } if (d < 5 || d > e.len - 5) continue; crossAt(e, d, 0, 0) }
for (const e of edges) { // unsignalised stop: minor meets major
  if (!drv(e) || e.len < 14) continue
  for (const end of [0, 1]) { if (e.one && !end) continue; const n = end ? e.b : e.a; if (inter.some(q => Math.hypot(gnodes[n].p[0] - q.c[0], gnodes[n].p[1] - q.c[1]) < q.r + 3)) continue; const others = inc[n].map(k => edges[k]).filter(o => o !== e && drv(o)); const mj = others.find(o => DRIVE[o.hw] > DRIVE[e.hw] || o.sw > e.sw + 1 || (others.length > 1 && DRIVE[o.hw] >= DRIVE[e.hw] && o.cl + o.cr > e.cl + e.cr + .8)); if (!mj) continue; const ta = tang(e.s, end ? e.s.length - 1 : 0), tb = tang(mj.s, mj.b === n ? mj.s.length - 1 : 0); if (Math.abs(ta[0] * tb[1] - ta[1] * tb[0]) < .5) continue; const d = Math.max(mj.cl, mj.cr) + (mj.sw || 0) + 1; if (d > e.len - 8) continue; const k = Math.round((end ? e.len - d : d) / e.len * (e.s.length - 1)), p = e.s[k], t = tang(e.s, k), g = end ? 1 : -1, tx = t[0] * g, tz = t[1] * g, l = end ? e.cl : e.cr, r = e.one ? e.cr : 0; marks.stop.push({ a: [p[0] + tz * (l - .3), p[1] - tx * (l - .3)], b: [p[0] - tz * (r - .1), p[1] + tx * (r - .1)] }); marks.tomare.push({ p: [p[0] + tz * (l - r) / 2 - tx * 2.6, p[1] - tx * (l - r) / 2 - tz * 2.6], t: [tx, tz], w: Math.min(2.4, (l + r) * .7) }) }
}
const nearInter = (p, m) => inter.some(q => Math.hypot(p[0] - q.c[0], p[1] - q.c[1]) < q.r + m)
const nearNode = (e, d) => { // clearance from junction flares
  const c = (n, end) => { let r = 2; for (const k of inc[n]) { const o = edges[k]; if (o !== e && drv(o)) r = Math.max(r, Math.max(o.cl, o.cr) + 1) } return r }; return d < c(e.a) || d > e.len - c(e.b) }
for (const e of edges) if (drv(e) && e.cl + e.cr > 5.4 && e.name !== '子飼商店街' && !shiromi.includes(e) && !(e.s[0][0] > 2313 && DRIVE[e.hw] < 3 && e.cl + e.cr < 7) /* back streets of Kurokami */) { let d = 0; const lanes = []; if (e === scr.s) { d = -1; lanes.push([5.6, 'dash'], [2.4, 'dash']) } else if (e.one) { for (let k = 1; k < e.nl; k++) lanes.push([e.cl - (k * (e.cl + e.cr)) / e.nl, 'dash']) } else { const mid = (e.cl - e.cr) / 2; lanes.push([mid, e.cl + e.cr > 8 && DRIVE[e.hw] >= 3 && !e.was ? 'center' : 'dash']); if (e.nl === 4) { lanes.push([mid + (e.cl + e.cr) / 4, 'dash'], [mid - (e.cl + e.cr) / 4, 'dash']) } }
  for (const [off, kind] of lanes) { let run = []; e.s.forEach((p, i) => { const dd = (i / (e.s.length - 1)) * e.len, t = tang(e.s, i), q = [p[0] + t[1] * off, p[1] - t[0] * off]; const cwN = marks.cw.some(c => Math.hypot(c.c[0] - q[0], c.c[1] - q[1]) < c.d / 2 + 3 + Math.abs(off) * .4 && true); if (nearNode(e, dd) || (cwN && e.len > 20)) { if (run.length > 1) marks[kind].push(run); run = [] } else run.push(q) }); if (run.length > 1) marks[kind].push(run) } }
console.log('signal junctions', inter.length, 'signals', signals.length, 'crosswalks', marks.cw.length, 'stops', marks.stop.length)

// =================================================== vegetation
const trees = [], cell = new Map(), ck = (x, z) => Math.floor(x / 5) + ',' + Math.floor(z / 5)
const free = (x, z, r) => { const cx = Math.floor(x / 5), cz = Math.floor(z / 5), k = Math.ceil(r / 5); for (let i = -k; i <= k; i++) for (let j = -k; j <= k; j++) for (const t of cell.get(cx + i + ',' + (cz + j)) || []) if (Math.hypot(t[0] - x, t[1] - z) < r) return false; return true }
const plant = (x, z, kind, s) => { const t = [+x.toFixed(2), +z.toFixed(2), kind, +s.toFixed(2)]; trees.push(t); const k = ck(x, z); cell.set(k, [...(cell.get(k) || []), t]) }
const okGround = (x, z, m) => { const i = idx(x, z); if (i < 0 || railS[i] > -1.4) return false; const w = ((z - Z0) / S | 0) * NX + ((x - X0) / S | 0); return bS[i] < -m && carS[i] < -.6 && !water[w] && arcMask[i] < 128 }
const slopeAt = (x, z) => Math.hypot(hAt(x + 1, z) - hAt(x - 1, z), hAt(x, z + 1) - hAt(x, z - 1)) / 2
// street trees — ginkgo/camphor/zelkova rows on wide pavements
if (hold) seed = hold
let burnt = 0, hold2 = 0; for (const e of edges) if (!hold2 && !e.s.some(p => before(...p)) && (hold2 = seed) && 0) { /* never */ } else if (e.was) { if (!burnt++) for (let k = 0; k < 39; k++) rnd() /* keeps the draw order of everything planted after it */ } else if (drv(e) && e.sw >= 2.8 && !e.bridge) { let nxt = 6; e.s.forEach((p, i) => { const d = (i / (e.s.length - 1)) * e.len; if (d < nxt) return; const t = tang(e.s, i); let ok = false; for (const sd of e.one && majorDual(e) ? [1] : [1, -1]) { const o = (sd > 0 ? e.cl : e.cr) + 1.1, x = p[0] + t[1] * o * sd, z = p[1] - t[0] * o * sd; if (nearInter([x, z], 0) || nearNode(e, d) || marks.cw.some(c => Math.hypot(c.c[0] - x, c.c[1] - z) < c.w / 2 + 3.5)) continue; if (/高森/.test(e.name) && x > 120 && x < 640 && z > 200 && z < 420 || e.name === '国道3号' && z < -1500) continue; /* no rows of trees here in street photos */ if (okGround(x, z, 1.6) && free(x, z, 7)) { plant(x, z, /玉名|高森/.test(e.name) ? 2 : e.name === '国道3号' ? 1 : 2, .75 + rnd() * .3); ok = true } } nxt = d + (ok ? 9.5 : 2) }) }
if (hold2) seed = hold2
for (const [id, t] of [...ntag].filter(([, t]) => t.natural === 'tree').sort(([a], [b]) => late(...nodes.get(a)) - late(...nodes.get(b)))) if (t.natural === 'tree') { const p = nodes.get(id); if (inside(p, 5) && okGround(p[0], p[1], .5) && free(p[0], p[1], 4)) plant(p[0], p[1], 0, .8 + rnd() * .4) }
const dens = boxBlur(boxBlur(veg, 4), 4)
{ // a row of street trees is only a guess: keep those that the aerial photo confirms with a crown
  const seen = (x, z) => { let m = 0; for (const [a, b] of [[0, 0], [2, 0], [-2, 0], [0, 2], [0, -2]]) { const i = Math.round((z + b - Z0) / P) * MX + Math.round((x + a - X0) / P); m = Math.max(m, dens[i] ?? 0) } return m }, hist = new Array(11).fill(0); let gone = 0
  for (let i = trees.length - 1; i >= 0; i--) { const t = trees[i], v = seen(t[0], t[1]); hist[Math.min(10, v * 20 | 0)]++; if (v < .14) { gone++; trees.splice(i, 1); const k = ck(t[0], t[1]); cell.set(k, cell.get(k).filter(q => q !== t)) } } console.log('street trees without a crown in the photo', gone, 'of', gone + trees.length, hist.join(' ')) }
for (const e of shiromi) { let nxt = 7; e.s.forEach((p, i) => { const d = (i / (e.s.length - 1)) * e.len; if (d < nxt || d > e.len - 6) return; const t = tang(e.s, i); plant(p[0] - t[1] * (e.cr + .7), p[1] + t[0] * (e.cr + .7), 2, .5); nxt = d + 8.5 }) }
const street = trees.length; seed = 89497236 /* so that a change to one street does not replant all the parks */
const MXO = Math.round((LIVE[1][2] - X0) / P); const MZO = Math.round((LIVE[1][1] - Z0) / P), MXN = Math.round((XN - X0) / P); for (const [xa, xb, ya, yb] of [[8, MXO - 8, MZO + 8, MZ - 8], [MXO - 8, MXN - 8, MZO + 8, MZ - 8], [8, MXN - 8, 8, MZO + 8], [MXN - 8, MX - 8, 8, MZ - 8]]) { // oldest part of the map first, so that growing it does not replant what was there
const cand = []; for (let y = ya; y < yb; y += 4) for (let x = xa; x < xb; x += 4) { const i = y * MX + x; if (dens[i] > .3) { let l = 0; for (const o of [0, 5, -5, 5 * MX, -5 * MX]) l += ortho[(i + o) * 3 + 1]; l /= 5; if (l < 118) cand.push([dens[i] + (118 - l) / 200 + rnd() * .15, x, y]) } }
cand.sort((a, b) => b[0] - a[0])
for (const [sc, x, y] of cand) { const X = (x + rnd() * 3) * P + X0, Z = (y + rnd() * 3) * P + Z0, i = y * MX + x, pk = parkM[i] > 127; if (woodM[i] > 127 || dirtM[i] > 127 || (ya === 8 && !live(X, Z, -90) && rnd() < .45) || !okGround(X, Z, pk ? 1.8 : 1.2) || roadS[i] > (pk ? 1.2 : -.3) || slopeAt(X, Z) > .75) continue; const s = pk ? .8 + rnd() * .55 : .4 + rnd() * .3; if (!free(X, Z, pk ? 5.2 + s * 2 : 4)) continue; const r = ortho[i * 3], g = ortho[i * 3 + 1], b = ortho[i * 3 + 2]; const kind = r > g * 1.02 ? (rnd() < .5 ? 3 : 1) : rnd() < .72 ? 0 : rnd() < .5 ? 3 : 2; plant(X, Z, kind, s) }
}
{ // woods: every crown in the photo touches the next one
  const E = edges.filter(e => e.s.some(p => p[0] > 2580 && p[1] < -1230)), road = (x, z) => E.some(e => e.s.some(p => Math.hypot(p[0] - x, p[1] - z) < 3.4 + (e.cl || 0))); let n = 0
  for (let z = -1540; z < -1230; z += 4.6) for (let x = 2590; x < 3083; x += 4.6) { const X = x + rnd() * 3.4, Z = z + rnd() * 3.4, s = .72 + rnd() * .5, k = rnd(), i = idx(X, Z); if (i < 0 || woodM[i] < 128 || !okGround(X, Z, 2.5) || slopeAt(X, Z) > 1.3 || road(X, Z) || !free(X, Z, 4.4)) continue; const r = ortho[i * 3], g = ortho[i * 3 + 1]; plant(X, Z, r > g * 1.05 ? (k < .6 ? 3 : 2) : r > g * 1.01 && k < .16 ? 1 : k < .8 ? 0 : 2, s); n++ } console.log('woods', n)
  const E2 = edges.filter(e => e.s.some(p => p[0] > XN - 20)), road2 = (x, z) => E2.some(e => Math.abs(e.s[0][0] - x) < e.len + 9 && Math.abs(e.s[0][1] - z) < e.len + 9 && e.s.some(p => Math.hypot(p[0] - x, p[1] - z) < 3 + (e.cl || 0))); let m = 0
  for (let z = Z0 + 6; z < -640; z += 6.2) for (let x = XN + 2; x < X1 - 6; x += 6.2) { const X = x + rnd() * 4.4, Z = z + rnd() * 4.4, s = .82 + rnd() * .5, k = rnd(), i = idx(X, Z), inn = live(X, Z, -40); if (i < 0 || woodM[i] < 128 || (!inn && k < .35) || !okGround(X, Z, 2.5) || slopeAt(X, Z) > 1.4 || road2(X, Z) || !free(X, Z, 5)) continue; const r = ortho[i * 3], g = ortho[i * 3 + 1]; plant(X, Z, r > g * 1.05 ? (k < .6 ? 3 : 2) : k < .8 ? 0 : 2, s); m++ } console.log('woods east', m) }
{ // and on up the hill beyond the edge of the map, standing on the coarse relief of backdrop.ts
  const f = JSON.parse(fs.readFileSync('src/data/far.json')).mid, d = new Int16Array(zlib.gunzipSync(fs.readFileSync(OUT + '/mid.bin')).buffer.slice(0)), G = f.g, h = new Float32Array(G * G); for (let j = 0; j < G; j++) { let v = 0; for (let i = 0; i < G; i++) { v += d[j * G + i]; h[j * G + i] = v / 10 } }
  const im = await sharp(W + '/mid.png', { limitInputPixels: false }).blur(1.2).removeAlpha().raw().toBuffer({ resolveWithObject: true }), IW = im.info.width, u = f.size / IW, out = (x, z) => Math.max(X0 + 46 - x, x - X1 + 46, Z0 + 46 - z, z - Z1 + 46)
  const hy = (x, z) => { const fx = (x - f.x) / f.size * G - .5, fz = (z - f.z) / f.size * G - .5, i = fx | 0, j = fz | 0, a = fx - i, b = fz - j, q = (i, j) => { const x = f.x + (i + .5) / G * f.size, z = f.z + (j + .5) / G * f.size; return h[j * G + i] - (x * x + z * z) / 14.6e6 - (out(x, z) < 90 ? 1.2 : 0) }; const A = q(i, j), C = q(i + 1, j + 1); return b > a ? A + (q(i, j + 1) - A) * b + (C - q(i, j + 1)) * a : A + (q(i + 1, j) - A) * a + (C - q(i + 1, j)) * b } // the two triangles of the relief mesh
  let n = 0; for (let z = LIVE[1][1] - 330; z < -1100; z += 8.5) for (let x = 1500; x < X1 + 330; x += 8.5) { const X = x + rnd() * 6, Z = z + rnd() * 6, s = 1.05 + rnd() * .5, k = rnd(); if (X < X1 + 4 && Z > Z0 - 4) continue; const i = (((Z - f.z) / u | 0) * IW + ((X - f.x) / u | 0)) * 3, r = im.data[i], g = im.data[i + 1], b = im.data[i + 2]; if (g < b * 1.13 || r > g * 1.12 || r + g + b > 440) continue; const t = [+X.toFixed(1), +Z.toFixed(1), r > g * 1.03 ? (k < .5 ? 3 : 2) : k < .8 ? 0 : 2, +s.toFixed(2), +hy(X, Z).toFixed(1)]; trees.push(t); n++ } console.log('hill trees', n) }
seed = 559369272; for (let i = trees.length - 1; i >= 0; i--) if (trees[i][0] > 744 && trees[i][0] < 1002 && Math.abs(sando(trees[i][0], trees[i][1])?.o ?? 99) < 10) trees.splice(i, 1) // fujisaki.ts plants the pines
{ // --keep <world.bin>: the older quarters keep the very trees of an earlier build, which the hand-made places were fitted to
  const k = process.argv.indexOf('--keep'); if (k > 0) { const o = JSON.parse(zlib.gunzipSync(fs.readFileSync(process.argv[k + 1]))).trees.filter(q => !isOe(q[0], q[1]) || q[1] < 60), n = trees.filter(q => isOe(q[0], q[1]) && q[1] >= 60); trees.length = 0; for (const q of o) trees.push(q); for (const q of n) trees.push(q) } }
console.log('trees', trees.length, 'street', street)

// =================================================== street furniture
const props = { pole: [], lamp: [], vend: [], bus: [], bike: [], sign: [], guard: [] }, clear = (x, z) => okGround(x, z, .25) && !nearInter([x, z], -3)
for (const e of edges) { if (!isDrive(e) || e.bridge || e.cov) continue
  if (e.was) { const line = []; for (let s = 9; s < e.len - 5; s += 29) { const i = Math.min(e.s.length - 1, Math.round(s / e.len * (e.s.length - 1))), p = e.s[i], t = tang(e.s, i), x = p[0] - t[1] * 9.2, z = p[1] + t[0] * 9.2; if (bAt(x, z) < 0 && okGround(x, z, 1)) line.push([x, z, Math.atan2(t[0], t[1])]) } if (line.length) props.pole.push(line) }
  else if (e.sw >= 2.3) { let n = 10; e.s.forEach((p, i) => { const d = (i / (e.s.length - 1)) * e.len; if (d < n || nearNode(e, d)) return; const t = tang(e.s, i); let ok = 0; for (const sd of e.one && majorDual(e) ? [1] : [1, -1]) { const o = (sd > 0 ? e.cl : e.cr) + .7, x = p[0] + t[1] * o * sd, z = p[1] - t[0] * o * sd; if (clear(x, z) && free(x, z, 2.2)) { props.lamp.push([x, z, Math.atan2(-t[1] * sd, t[0] * sd), majorDual(e) ? 1 : 0]); ok = 1 } } n = d + (ok ? 27 : 2) }) }
  else if (e.hw !== 'service' && e.len > 18) { const line = []; let n = 4; e.s.forEach((p, i) => { const d = (i / (e.s.length - 1)) * e.len; if (d < n || nearNode(e, d)) return; const t = tang(e.s, i); for (const k of [.1, -.35, .5]) { const o = e.cl - k, x = p[0] + t[1] * o, z = p[1] - t[0] * o; if (bAt(x, z) < 0 && !arcAt(x, z) && bS[idx(x, z)] < -.18 && railS[idx(x, z)] < -.6) { line.push([x, z, Math.atan2(t[0], t[1])]); n = d + 26; return } } }); if (line.length) props.pole.push(line) }
}
let kept = 0; for (const b of B) for (const p of b.ps) for (const l of p.loops) l.forEach((a, i) => { if (!kept && b.age === 2) kept = seed; const f = l.fl[i]; if (f.f < 2 || f.f > 4 || f.y) return; const c = l[(i + 1) % l.length], L = Math.hypot(c[0] - a[0], c[1] - a[1]); if (L < 5) return; const nx = (c[1] - a[1]) / L, nz = -(c[0] - a[0]) / L; if (rnd() < .07) { const t = .2 + rnd() * .6, x = a[0] + (c[0] - a[0]) * t + nx * .42, z = a[1] + (c[1] - a[1]) * t + nz * .42; if (bAt(x, z) < 0 && sampleA(carS, x + nx * .4, z + nz * .4) < .9) { props.vend.push([x, z, Math.atan2(nx, nz), (rnd() * 3) | 0]); if (rnd() < .5) props.vend.push([x + (c[0] - a[0]) / L * 1.15, z + (c[1] - a[1]) / L * 1.15, Math.atan2(nx, nz), (rnd() * 3) | 0]) } } else if (rnd() < .12) { const n = 1 + (rnd() * 5 | 0); for (let k = 0; k < n; k++) { const t = 1.2 + k * .65; if (t > L - 1) break; const x = a[0] + (c[0] - a[0]) / L * t + nx * .95, z = a[1] + (c[1] - a[1]) / L * t + nz * .95; if (bAt(x, z) < 0 && sampleA(carS, x + nx * .5, z + nz * .5) < .8) props.bike.push([x, z, Math.atan2(nx, nz) + (rnd() - .5) * .25, (rnd() * 2) | 0]) } } })
for (const [id, t] of ntag) if (t.highway === 'bus_stop') { const p = nodes.get(id); if (!inside(p, 8)) continue; let b = null, bd = 14; for (const e of edges) if (drv(e)) e.s.forEach((q, i) => { const d = Math.hypot(q[0] - p[0], q[1] - p[1]); if (d < bd) { bd = d; b = [e, i] } }); if (!b) continue; const [e, i] = b, tt = tang(e.s, i), side = e.one ? 1 : ((p[0] - e.s[i][0]) * tt[1] - (p[1] - e.s[i][1]) * tt[0]) >= 0 ? 1 : -1, o = (side > 0 ? e.cl : e.cr) + .9, x = e.s[i][0] + tt[1] * o * side, z = e.s[i][1] - tt[0] * o * side; if (e.sw > 1.4 && okGround(x, z, .6) && !props.bus.some(q => Math.hypot(q[0] - x, q[1] - z) < 25)) props.bus.push([x, z, Math.atan2(-tt[1] * side, tt[0] * side), e.sw >= 3 ? 1 : 0, str(t.name || 'バスのりば')]) }
// parked cars in lots
if (kept) seed = kept; const was = w => w.nodes.some(n => { const p = nodes.get(n); return p && LIVE.slice(0, 2).some(([a, b, c, d]) => p[0] > a && p[1] > b && p[0] < c && p[1] < d) }); const parked = []; const inOe = w => !was(w) && w.nodes.every(n => { const p = nodes.get(n); return !p || late(...p) === 2 }); for (const w of [...ways.filter(was), ...ways.filter(w => !was(w) && !inOe(w)), ...ways.filter(inOe)]) if (w.tags.amenity === 'parking' && w.nodes[0] === w.nodes.at(-1) && w.tags.parking !== 'underground' && w.tags.parking !== 'multi-storey') { const l = wayPts(w); if (l.length < 4) continue; let bi = 0, bL = 0; for (let i = 1; i < l.length; i++) { const L = Math.hypot(l[i][0] - l[i - 1][0], l[i][1] - l[i - 1][1]); if (L > bL) { bL = L; bi = i } } const a = l[bi - 1], b = l[bi], ux = (b[0] - a[0]) / bL, uz = (b[1] - a[1]) / bL; const area = Math.abs(l.reduce((s, p, i) => { const n = l[(i + 1) % l.length]; return s + p[0] * n[1] - n[0] * p[1] }, 0) / 2); if (area < 120) continue; let sgn = pip([(a[0] + b[0]) / 2 - uz * 2, (a[1] + b[1]) / 2 + ux * 2], l) ? 1 : -1; const vx = -uz * sgn, vz = ux * sgn; for (let r = 0; r < 14; r++) { const off = 2.9 + Math.floor(r / 2) * 16.2 + (r % 2) * 10.9; for (let u = 1.6; u < bL + 60; u += 2.6) { const x = a[0] + ux * (u - 20) + vx * off, z = a[1] + uz * (u - 20) + vz * off; const cs = [[1.2, 2.4], [-1.2, 2.4], [1.2, -2.4], [-1.2, -2.4]].every(([p, q]) => { const X = x + ux * p + vx * q, Z = z + uz * p + vz * q; return pip([X, Z], l) && okGround(X, Z, .3) }); if (cs) { parked.push([+x.toFixed(2), +z.toFixed(2), +Math.atan2(vx * (r % 2 ? 1 : -1), vz * (r % 2 ? 1 : -1)).toFixed(3), rnd() < .58 ? 1 : 0]) } } } }
console.log(Object.entries(props).map(([k, v]) => k + ':' + v.length).join(' '), 'parking bays', parked.length)

{ // --keep also holds on to the vending machines, bicycles, lamps and parked cars of the older quarters
  const k = process.argv.indexOf('--keep'); if (k > 0) { const o = JSON.parse(zlib.gunzipSync(fs.readFileSync(process.argv[k + 1]))), nw = (x, z) => isOe(x, z) && z >= 60; for (const n of ['vend', 'bike', 'lamp']) props[n] = [...o.props[n].filter(q => !nw(q[0], q[1])), ...props[n].filter(q => nw(q[0], q[1]))]; const l = [...o.parked.filter(q => !nw(q[0], q[1])), ...parked.filter(q => nw(q[0], q[1]))]; parked.length = 0; for (const q of l) parked.push(q) } }

// =================================================== tram route
const T = (id) => wayPts(ways.find(w => w.id === id)).map(p => p); const j = (...a) => a.reduce((o, l) => { if (o.length && Math.hypot(o.at(-1)[0] - l[0][0], o.at(-1)[1] - l[0][1]) > Math.hypot(o.at(-1)[0] - l.at(-1)[0], o.at(-1)[1] - l.at(-1)[1])) l = l.slice().reverse(); return [...o, ...(o.length ? l.slice(1) : l)] }, [])
const eastE = [T(24927210), T(24927209), T(188452403), T(1332169620), T(1332169621), T(24927254)], westW = [T(1086686030), T(1332169623), T(1332169622), T(1086686018), T(1086686029), T(1086686017)]
// line A runs to Kumamoto Station, line B turns off west of Karashimachō towards Kami-Kumamoto
const tramE = j(T(24927207), T(24926101), ...eastE), tramW = j(...westW, T(1086686009)), spurE = j(T(24926099), T(342293984), T(342293983)), spurW = j(T(996245121), T(996245122), T(996245120)), tramBE = j(spurE, T(24926101), ...eastE), tramBW = j(...westW, spurW)
const stops = [...ntag].filter(([id, t]) => t.railway === 'tram_stop' && inside(nodes.get(id), 10)).map(([id, t]) => ({ n: t.name, en: t['name:en'], ref: t.ref, p: nodes.get(id) }))
// keep trams off the straight-bridge kink
const clipIn = (l) => l.filter(p => inside(p, 2))
const r2 = (p) => [+p[0].toFixed(2), +p[1].toFixed(2)]
const world = {
  x0: X0, z0: Z0, x1: X1, z1: Z1, nx: NX, nz: NZ, s: S, live: LIVE.map(b => b.map(v => +v.toFixed(2))), strs,
  nodes: gnodes.map(g => r2(g.p)), edges: edges.map(e => ({ a: e.a, b: e.b, h: isPed(e) ? 'ped' : isDrive(e) ? e.hw : 'foot', o: e.one, n: e.name ? str(e.name) : -1, p: resample(e.pts, 4).flatMap(r2), nl: e.nl || 0, cl: +(e.cl || 0).toFixed(2), cr: +(e.cr || 0).toFixed(2), sw: +(e.sw || 0).toFixed(2), l: +e.mL.toFixed(1), r: +e.mR.toFixed(1), br: e.bridge, cv: e.cov, d: majorDual(e) ? 1 : 0 })),
  bridges: bridges.map(b => ({ ...b, pts: b.pts.map(p => p.map(v => +v.toFixed(2))) })), arcades: arcades.map(a => ({ l: a.loops[0].flatMap(r2), t: +a.top.toFixed(2) })),
  arcLines: edges.filter(e => e.cov && /下通|上通|新市街/.test(e.name)).map(e => ({ n: e.name, p: e.s.flatMap(r2), l: e.mL, r: e.mR })),
  inter: inter.map(q => ({ c: r2(q.c), r: +q.r.toFixed(1), s: q.s, k: q.s && [[1245.6, -764], [1267.6, -766], [1268.6, -751.8], [1267.8, -748.4], [1246, -746], [1248.6, -743.2]] })), signals: signals.map(s => ({ ...s, p: undefined, far: undefined, d: +s.d.toFixed(2), t: r2(s.t) })),
  curbs: curbs.map(l => l.flatMap(r2)), eline: eline.map(l => l.flatMap(r2)), marks: { cw: marks.cw.map(c => ({ c: r2(c.c), t: r2(c.t), w: +c.w.toFixed(2), d: c.d, s: c.sig })), stop: marks.stop.map(s => [...r2(s.a), ...r2(s.b)]), tomare: marks.tomare.map(t => [...r2(t.p), ...r2(t.t), +t.w.toFixed(2)]), dash: marks.dash.map(l => l.flatMap(r2)), center: marks.center.map(l => l.flatMap(r2)) },
  far: blFar.flatMap(q => parts(q).map(p => ({ t: +p.top.toFixed(1), g: +q.y0.toFixed(1), l: p.loops[0].flatMap(v => [Math.round(v[0] * 10), Math.round(v[1] * 10)]) }))),
  trees, props: Object.fromEntries(Object.entries(props).map(([k, v]) => [k, k === 'pole' ? v.map(l => l.map(q => q.map(x => +x.toFixed(2)))) : v.map(q => q.map(x => +x.toFixed(2)))])), parked,
  rail: { hohi: HOHI.map(l => l.flatMap(q => [+q.x.toFixed(2), +q.z.toFixed(2), +q.y.toFixed(2), q.b])), fuji: RAIL[0].flatMap(q => [+q.x.toFixed(2), +q.z.toFixed(2), +q.y.toFixed(2), q.b]), kiku: RAIL[1].filter(q => q.x > 262 /* the mouth of the tunnel */).flatMap(q => [+q.x.toFixed(2), +q.z.toFixed(2), +q.y.toFixed(2), q.b]), yard: YARD.map(l => l.filter(q => q.z > Z0 + 40).flatMap(q => [+q.x.toFixed(2), +q.z.toFixed(2), +q.y.toFixed(2), q.b])), cross: [...ntag].filter(([id, t]) => /crossing$/.test(t.railway ?? '') && !/tram/.test(t.railway) && t['crossing:bell'] === 'yes' && t.name && inside(nodes.get(id), 4)).map(([id, t]) => ({ n: t.name, p: r2(nodes.get(id)) })) },
  tram: { e: clipIn(tramE).flatMap(r2), w: clipIn(tramW).flatMap(r2), be: clipIn(tramBE).flatMap(r2), bw: clipIn(tramBW).flatMap(r2), spur: [clipIn(spurE).flatMap(r2), clipIn(spurW).flatMap(r2)], stops: stops.map(s => ({ ...s, p: r2(s.p) })) }, buildings: bOut,
}
if (process.argv.includes('--kokai')) for (let z = -772; z <= -734; z += 1) { let l = String(z).padStart(5) + ' '; for (let x = 1232; x <= 1286; x++) { const v = sampleA(carS, x, z); l += bAt(x, z) >= 0 ? 'B' : v > 0 ? '.' : v > -1 ? '+' : '#' } console.log(l) }
const gz = (f, b) => { const z = zlib.gzipSync(b, { level: 9 }); fs.writeFileSync(OUT + '/' + f, z); console.log(f, (z.length / 1024).toFixed(0) + ' KB') }
gz('world.bin', Buffer.from(JSON.stringify(world)))
{ // beyond the built-up part the ground is only seen from afar: no fine detail there, which makes the files much smaller
  const D = new Uint8Array(NX * NZ); for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++) { const x = (i + .5) * S + X0, z = (j + .5) * S + Z0; let d = 1e9; for (const [a, b, c, e] of LIVE) d = Math.min(d, Math.hypot(Math.max(a - x, 0, x - c), Math.max(b - z, 0, z - e))); D[j * NX + i] = Math.max(0, Math.min(255, d - 45)) }
  const bl = (src, r) => { const t = new Float32Array(NX * NZ), o = new Float32Array(NX * NZ); for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++) { let s = 0; for (let k = -r; k <= r; k++) s += src[j * NX + Math.min(NX - 1, Math.max(0, i + k))]; t[j * NX + i] = s / (2 * r + 1) } for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++) { let s = 0; for (let k = -r; k <= r; k++) s += t[Math.min(NZ - 1, Math.max(0, j + k)) * NX + i]; o[j * NX + i] = s / (2 * r + 1) } return o }
  const b = bl(bl(H, 4), 4); let n = 0; for (let k = 0; k < H.length; k++) if (D[k] && !water[k]) { const f = Math.min(1, D[k] / 30); H[k] += (b[k] - H[k]) * f; if (f === 1) H[k] = Math.round(H[k] * 10) / 10; n++ } console.log('simplified', (n / H.length * 100).toFixed(0) + ' %')
  const near = Buffer.alloc(NX * NZ); for (let k = 0; k < near.length; k++) near[k] = 255 - Math.min(255, D[k] * 6)
  const alpha = await sharp(near, { raw: { width: NX, height: NZ, channels: 1 } }).resize(MX, MZ, { kernel: 'linear' }).raw().toColourspace('b-w').toBuffer(), soft = await sharp(W + '/ortho.png').blur(3).removeAlpha().raw().toBuffer(), mix = Buffer.alloc(MX * MZ * 3); for (let i = 0; i < MX * MZ; i++) { const a = alpha[i] / 255; for (let c = 0; c < 3; c++) mix[i * 3 + c] = ortho[i * 3 + c] * a + soft[i * 3 + c] * (1 - a) } await sharp(mix, { raw: { width: MX, height: MZ, channels: 3 } }).webp({ quality: 62 }).toFile(OUT + '/ortho.webp')
  for (let i = 0; i < MX * MZ; i++) if (!alpha[i]) for (let c = 0; c < 3; c++) A[i * 3 + c] = Math.min(255, Math.round(A[i * 3 + c] / 17) * 17) ; await sharp(A, { raw: { width: MX, height: MZ, channels: 3 } }).webp({ lossless: true, effort: 5 }).toFile(OUT + '/splatA.webp') }
// heights: cm, row-delta encoded int16; water as separate layer
const enc16 = (A, off) => { const o = new Int16Array(NX * NZ); for (let y = 0; y < NZ; y++) { let pv = 0; for (let x = 0; x < NX; x++) { const v = Math.round((isNaN(A[y * NX + x]) ? off : A[y * NX + x]) * 100); o[y * NX + x] = v - pv; pv = v } } return Buffer.from(o.buffer) }
gz('height.bin', enc16(H, 0)); gz('water.bin', enc16(waterY, 0))
// debug map
const dbg = Buffer.alloc(MX * MZ * 3); for (let i = 0; i < MX * MZ; i++) { const c = bH[i] > 0 ? [70, 80, 100] : arcMask[i] > 127 ? [250, 160, 90] : trB[i] > 0 ? [120, 200, 120] : car[i] > 127 ? [60, 60, 60] : roadS[i] > 0 ? [190, 185, 175] : lotM[i] > 127 ? [130, 120, 160] : [220 - vb[i] * 120, 225, 210 - vb[i] * 120]; dbg.set(c, i * 3) }
const dl = (l, c, w = 1) => `<path d="${svgPath(l, kM, false)}" fill="none" stroke="${c}" stroke-width="${w}"/>`
let ds = curbs.map(l => dl(l, '#f0f')).join('') + eline.map(l => dl(l, '#fff', .7)).join('') + marks.dash.map(l => dl(l, '#ff0')).join('') + marks.center.map(l => dl(l, '#fa0', 1.5)).join('') + marks.cw.map(c => dl([[c.c[0] + c.t[1] * c.w / 2, c.c[1] - c.t[0] * c.w / 2], [c.c[0] - c.t[1] * c.w / 2, c.c[1] + c.t[0] * c.w / 2]], c.sig ? '#0ff' : '#08f', c.d * kM)).join('') + marks.stop.map(s => dl([s.a, s.b], '#f00', 2)).join('') + trees.map(t => `<circle cx="${(t[0] - X0) * kM}" cy="${(t[1] - Z0) * kM}" r="${t[3] * 5}" fill="${['#0a0', '#cc0', '#6c0', '#f8c'][t[2]]}" fill-opacity=".6"/>`).join('') + bridges.map(b => dl(b.pts, '#00f', 3)).join('') + props.lamp.map(p => `<circle cx="${(p[0] - X0) * kM}" cy="${(p[1] - Z0) * kM}" r="2" fill="#f00"/>`).join('') + props.pole.flat().map(p => `<circle cx="${(p[0] - X0) * kM}" cy="${(p[1] - Z0) * kM}" r="2" fill="#a0f"/>`).join('')
await sharp(dbg, { raw: { width: MX, height: MZ, channels: 3 } }).composite([{ input: Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${MX}" height="${MZ}">${ds}</svg>`) }]).png().toFile(R + '/../ref/dbg.png')
await sharp(R + '/../ref/dbg.png').extract({ left: 1100, top: 2700, width: 1000, height: 1000 }).resize(1600).toFile(R + '/../ref/dbg2.png'); await sharp(R + '/../ref/dbg.png').resize(1500).toFile(R + '/../ref/dbg1.png')
