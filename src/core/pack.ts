// Tight storage for the shape of the ground and for the longest lists of the city. Used by the game for reading and by tools/23-pack.mjs for writing, so nothing here may need the browser.
const zig = (v: number) => (v << 1) ^ (v >> 31), zag = (q: number) => (q >>> 1) ^ -(q & 1)
// ---- ground: each height is guessed from its neighbours and only the difference is kept. Differences are sorted into streams by how rough the ground is there, which gzip then packs far better. ----
const CTX = 10, ESC = 255, LEVEL = new Uint8Array(1024).map((_, v) => v < 1 ? 0 : v < 2 ? 1 : v < 4 ? 2 : v < 7 ? 3 : v < 12 ? 4 : v < 20 ? 5 : v < 36 ? 6 : v < 70 ? 7 : v < 150 ? 8 : 9)
/** Side of a square that is kept either at every metre or, far from the streets, at every fourth. */ const BLOCK = 16
const guess = (L: number, U: number, D: number) => D >= L && D >= U ? (L < U ? L : U) : D <= L && D <= U ? (L > U ? L : U) : L + U - D
const abs = (v: number) => v < 0 ? -v : v
/** The rough ground of the whole city, one height in every 4 m, and where in it a patch begins. */
export interface Rough { c: Int16Array; n: number; m: number; x: number; y: number }
/** Goes over a grid row by row; `next` gives the difference for a cell (or takes it, when writing). */
function weave(n: number, m: number, fine: Uint8Array | null, far: Rough | null, next: (ctx: number, p: number, i: number) => number, row: (y: number, r: Int16Array) => void): void {
  let up = new Int16Array(n), r = new Int16Array(n); const bn = n / BLOCK
  for (let y = 0; y < m; y++) {
    const q = (y >> 4) * bn
    if (fine && far) { const { c: coarse, n: cn, m: cm } = far, fy = Math.max(0, Math.min((cm - 1) * 8, (y + far.y) * 2 - 3)), j = Math.min(cm - 2, fy >> 3), v = fy - j * 8, a = j * cn
      for (let b = 0; b < bn; b++) if (!fine[q + b]) for (let x = b * BLOCK, e = x + BLOCK; x < e; x++) { const fx = Math.max(0, Math.min((cn - 1) * 8, (x + far.x) * 2 - 3)), i = Math.min(cn - 2, fx >> 3), u = fx - i * 8, k = a + i; r[x] = ((coarse[k] * (8 - u) + coarse[k + 1] * u) * (8 - v) + (coarse[k + cn] * (8 - u) + coarse[k + cn + 1] * u) * v + 32) >> 6 } }
    for (let b = 0; b < bn; b++) { if (fine && !fine[q + b]) continue
      for (let x = b * BLOCK, e = Math.min(n, x + BLOCK); x < e; x++) { const U = y ? up[x] : x ? r[x - 1] : 0, L = x ? r[x - 1] : U, D = y && x ? up[x - 1] : U, R = y && x < n - 1 ? up[x + 1] : U, g = abs(L - D) + abs(U - D) + abs(R - U), p = guess(L, U, D); r[x] = p + next(LEVEL[g > 1023 ? 1023 : g], p, y * n + x) } }
    row(y, r); const t = up; up = r; r = t
  }
}
function unweave(b: Uint8Array, o: { at: number }, n: number, m: number, fine: Uint8Array | null, far: Rough | null, row: (y: number, r: Int16Array) => void): void {
  const dv = new DataView(b.buffer, b.byteOffset), at = new Uint32Array(CTX); let p = o.at + CTX * 4 + 4; for (let c = 0; c < CTX; c++) { at[c] = p; p += dv.getUint32(o.at + c * 4, true) } let x = p; o.at = p + dv.getUint32(o.at + CTX * 4, true)
  weave(n, m, fine, far, c => { let q = b[at[c]++]; if (q === ESC) { q = b[x] | b[x + 1] << 8; x += 2 } return zag(q) }, row)
}
/** Reads the ground back, one row after another from the north; a row is only good until the next one. */
export function readGround(buf: ArrayBuffer, row: (y: number, r: Int16Array) => void): void {
  const b = new Uint8Array(buf), dv = new DataView(buf), n = dv.getUint32(4, true), m = dv.getUint32(8, true), bn = Math.ceil(n / BLOCK), bm = Math.ceil(m / BLOCK); if (dv.getUint32(0, true) !== 0x3147484b) throw new Error('height.bin: unknown format')
  const fine = b.subarray(12, 12 + bn * bm), o = { at: 12 + bn * bm }, cn = n >> 2, c = new Int16Array(cn * (m >> 2)); unweave(b, o, cn, m >> 2, null, null, (y, r) => c.set(r, y * cn)); unweave(b, o, n, m, fine, { c, n: cn, m: m >> 2, x: 0, y: 0 }, row)
}
/** slack: by how many centimetres a cell may differ; fine: which squares keep every metre. */
/** A square of the ground by itself, written by writePatch. */
export function readPatch(buf: ArrayBuffer, far: Rough, row: (y: number, r: Int16Array) => void): void { const b = new Uint8Array(buf), dv = new DataView(buf), n = dv.getUint32(0, true), m = dv.getUint32(4, true), k = n / BLOCK * (m / BLOCK); unweave(b, { at: 8 + k }, n, m, b.subarray(8, 8 + k), far, row) }
export function writePatch(h: Int16Array, n: number, m: number, fine: Uint8Array, slack: Uint8Array, far: Rough): Uint8Array { const head = new Uint8Array(8), dv = new DataView(head.buffer); dv.setUint32(0, n, true); dv.setUint32(4, m, true); const out = [head, fine]; weaveOut(out, h, n, m, fine, far, slack); return join(out) }
/** One grid as it is, such as the rough ground. */
export function readGrid(buf: ArrayBuffer): { n: number; m: number; h: Int16Array } { const dv = new DataView(buf), n = dv.getUint32(0, true), m = dv.getUint32(4, true), h = new Int16Array(n * m); unweave(new Uint8Array(buf), { at: 8 }, n, m, null, null, (y, r) => h.set(r, y * n)); return { n, m, h } }
export function writeGrid(h: Int16Array, n: number, m: number, slack = 0): Uint8Array { const head = new Uint8Array(8), dv = new DataView(head.buffer); dv.setUint32(0, n, true); dv.setUint32(4, m, true); const out = [head]; weaveOut(out, h, n, m, null, null, new Uint8Array(n * m).fill(slack)); return join(out) }
/** The middle height of every 4 m. */
export function rough(h: Int16Array, n: number, m: number): Int16Array { const cn = n >> 2, cm = m >> 2, c = new Int16Array(cn * cm); for (let j = 0; j < cm; j++) for (let i = 0; i < cn; i++) { let a = 0; for (let q = 0; q < 16; q++) a += h[(j * 4 + (q >> 2)) * n + i * 4 + (q & 3)]; c[j * cn + i] = Math.round(a / 16) } return c }
function weaveOut(out: Uint8Array[], A: Int16Array, n: number, m: number, fine: Uint8Array | null, far: Rough | null, sl: Uint8Array | null): void {
  const s: number[][] = Array.from({ length: CTX }, () => []), x: number[] = []; weave(n, m, fine, far, (k, p, i) => { let e = A[i] - p; const T = sl ? sl[i] : 0; if (T) { const w = 2 * T + 1; e = Math.round(e / w) * w } const q = zig(e); if (q >= ESC) { s[k].push(ESC); x.push(q & 255, q >> 8) } else s[k].push(q); return e }, () => {})
  const l = new Uint32Array([...s.map(v => v.length), x.length]); out.push(new Uint8Array(l.buffer), ...s.map(v => Uint8Array.from(v)), Uint8Array.from(x))
}
export function writeGround(h: Int16Array, n: number, m: number, fine: Uint8Array, slack: Uint8Array): Uint8Array {
  const head = new Uint8Array(12), dv = new DataView(head.buffer); dv.setUint32(0, 0x3147484b, true); dv.setUint32(4, n, true); dv.setUint32(8, m, true); const c = rough(h, n, m), out: Uint8Array[] = [head, fine]
  weaveOut(out, c, n >> 2, m >> 2, null, null, null); weaveOut(out, h, n, m, fine, { c, n: n >> 2, m: m >> 2, x: 0, y: 0 }, slack); return join(out)
}
function join(l: Uint8Array[]): Uint8Array { const o = new Uint8Array(l.reduce((a, b) => a + b.length, 0)); let p = 0; for (const b of l) { o.set(b, p); p += b.length } return o }
// ---- the city: its longest lists leave the JSON text and become columns of whole numbers, which pack far better side by side. ----
/** Columns on the way out. Refuses what it could not give back exactly. */
class Out { cols: number[][] = Array.from({ length: 40 }, () => []); put(c: number, v: number, k = 1) { const q = Math.round(v * k); if (q / k !== v) throw new Error(`column ${c}: ${v} does not fit`); this.cols[c].push(q) }
  bytes(): Uint8Array[] { return this.cols.map(c => { const q = Uint32Array.from(c, zig), w = q.reduce((a, v) => v > a ? v : a, 0), n = w < 256 ? 1 : w < 65536 ? 2 : 4, b = new Uint8Array(5 + q.length * n); new DataView(b.buffer).setUint32(0, q.length, true); b[4] = n; for (let i = 0; i < q.length; i++) for (let k = 0; k < n; k++) b[5 + k * q.length + i] = q[i] >>> 8 * k & 255; return b }) } }
/** And on the way in. */
class In { private c: { b: Uint8Array; n: number; w: number; i: number }[] = []; constructor(b: Uint8Array, p: number) { while (p < b.length) { const n = (b[p] | b[p + 1] << 8 | b[p + 2] << 16 | b[p + 3] << 24) >>> 0, w = b[p + 4]; this.c.push({ b: b.subarray(p + 5, p + 5 + n * w), n, w, i: 0 }); p += 5 + n * w } }
  get(c: number): number { const s = this.c[c], i = s.i++, b = s.b, n = s.n; if (i >= n) throw new Error('world.bin: too short'); return zag(s.w === 1 ? b[i] : s.w === 2 ? b[i] | b[n + i] << 8 : (b[i] | b[n + i] << 8 | b[2 * n + i] << 16 | b[3 * n + i] << 24) >>> 0) } }
interface Lists { trees: [x: number, z: number, kind: number, scale: number, y?: number, turn?: number][]; far: { t: number; g: number; l: number[] }[]; edges: { p: number[] }[]; curbs: number[][]; eline: number[][]; buildings: { u: number; s: number; f: number; n: number; p: { t: number; g: number; c: number[]; l: number[][] }[] }[] }
const cm = (v: number) => { const q = Math.round(v * 100); if (q / 100 !== v) throw new Error(`${v} is finer than a centimetre`); return q }
/** Lines of points in centimetres: where each begins as steps from the one before, then how much each step differs from the last. */
function linesOut(o: Out, c: number, L: number[][]) { let X = 0, Z = 0; for (const l of L) { o.put(c, l.length); let x = X, z = Z, u = 0, v = 0; for (let i = 0; i < l.length; i += 2) { const a = cm(l[i]), b = cm(l[i + 1]), k = i ? c + 2 : c + 1; o.put(k, a - x - u); o.put(k, b - z - v); u = i ? a - x : 0; v = i ? b - z : 0; x = a; z = b; if (!i) { X = a; Z = b } } } }
function lineIn(o: In, c: number, at: [number, number]): number[] { const n = o.get(c), l = new Array<number>(n); let [x, z] = at, u = 0, v = 0; for (let i = 0; i < n; i += 2) { const k = i ? c + 2 : c + 1, a = o.get(k) + u, b = o.get(k) + v; x += a; z += b; l[i] = x / 100; l[i + 1] = z / 100; if (i) { u = a; v = b } else { at[0] = x; at[1] = z } } return l }
/** JSON with the long lists taken out, its length in front, the columns behind. */
export function packWorld(j: Lists): Uint8Array {
  const o = new Out(); let x = 0, z = 0, g = 0
  for (const t of j.trees) { if (t.length > 5) throw new Error('a tree with a turn of its own'); const a = cm(t[0]), b = cm(t[1]); o.put(0, t.length); o.put(1, a - x); o.put(2, b - z); x = a; z = b; o.put(3, t[2]); o.put(4, t[3], 100); if (t.length > 4) o.put(5, t[4]!, 10) }
  x = z = 0; for (const f of j.far) { const a = Math.round(f.t * 10), b = Math.round(f.g * 10); if (a / 10 !== f.t || b / 10 !== f.g) throw new Error('a height finer than 10 cm'); o.put(6, f.l.length); o.put(7, a - b); o.put(8, b - g); g = b; for (let i = 0; i < f.l.length; i += 2) { const k = i ? 10 : 9; o.put(k, f.l[i] - x); o.put(k, f.l[i + 1] - z); x = f.l[i]; z = f.l[i + 1] } }
  x = z = g = 0; for (const b of j.buildings) { o.put(11, b.u); o.put(12, b.s); o.put(13, b.f); o.put(14, b.n); o.put(15, b.p.length)
    for (const p of b.p) { const a = cm(p.t), q = cm(p.g); o.put(16, a - q); o.put(17, q - g); g = q; o.put(18, p.c[0]); o.put(19, p.c[1] - p.c[0]); o.put(20, p.c[2] - p.c[1]); o.put(21, p.l.length); for (const l of p.l) { o.put(22, l.length / 4); for (let i = 0; i < l.length; i += 4) { const k = i ? 24 : 23; o.put(k, l[i] - x); o.put(k, l[i + 1] - z); x = l[i]; z = l[i + 1]; o.put(25, l[i + 2]); o.put(26, l[i + 3]) } } } }
  linesOut(o, 27, j.edges.map(e => e.p)); linesOut(o, 30, j.curbs); linesOut(o, 33, j.eline)
  const text = new TextEncoder().encode(JSON.stringify({ ...j, trees: j.trees.length, far: j.far.length, buildings: j.buildings.length, curbs: j.curbs.length, eline: j.eline.length, edges: j.edges.map(e => ({ ...e, p: 0 })) })), n = new Uint8Array(4); new DataView(n.buffer).setUint32(0, text.length, true); return join([n, text, ...o.bytes()])
}
export function unpackWorld<T>(buf: ArrayBuffer): T {
  const b = new Uint8Array(buf), n = new DataView(buf).getUint32(0, true), j = JSON.parse(new TextDecoder().decode(b.subarray(4, 4 + n))) as Record<string, unknown>, o = new In(b, 4 + n), list = <V>(k: string, f: () => V) => { const l: V[] = []; for (let i = j[k] as number; i > 0; i--) l.push(f()); j[k] = l }; let x = 0, z = 0, g = 0
  list('trees', () => { const n = o.get(0), t = [(x += o.get(1)) / 100, (z += o.get(2)) / 100, o.get(3), o.get(4) / 100]; if (n > 4) t.push(o.get(5) / 10); return t })
  x = z = 0; list('far', () => { const n = o.get(6), h = o.get(7), l: number[] = []; g += o.get(8); for (let i = 0; i < n; i += 2) { const k = i ? 10 : 9; l.push(x += o.get(k), z += o.get(k)) } return { t: (g + h) / 10, g: g / 10, l } })
  x = z = g = 0; list('buildings', () => { const b = { u: o.get(11), s: o.get(12), f: o.get(13), n: o.get(14), p: [] as unknown[] }; for (let k = o.get(15); k > 0; k--) { const h = o.get(16), r = (g += o.get(17), o.get(18)), e = r + o.get(19), c = [r, e, e + o.get(20)], l: number[][] = []
    for (let q = o.get(21); q > 0; q--) { const a: number[] = []; for (let i = 0, m = o.get(22); i < m; i++) { const k = i ? 24 : 23; a.push(x += o.get(k), z += o.get(k), o.get(25), o.get(26)) } l.push(a) } b.p.push({ t: (g + h) / 100, g: g / 100, c, l }) } return b })
  let at: [number, number] = [0, 0]; for (const e of j.edges as { p: unknown }[]) e.p = lineIn(o, 27, at); at = [0, 0]; list('curbs', () => lineIn(o, 30, at)); at = [0, 0]; list('eline', () => lineIn(o, 33, at)); return j as T
}
