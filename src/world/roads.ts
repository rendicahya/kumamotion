// Everything painted on or built into the streets: markings, curbs, tram rails, bridges, water.
import { MIRROR } from '../gfx/mirror'
import { LEAF, LEAF_PARS } from '../gfx/leaves'
import * as THREE from 'three'
import { Path, hash, toU8 } from '../core/mathx'
import { stdMat, U } from '../gfx/shared'
import { Geo, L, meshOf, type RGB } from '../gfx/solid'
import type { Collider } from './collide'
import { SIGN, type Rect } from './buildings'
import { ranged } from '../gfx/range'
import type { World } from './data'
const CH = 128
export class ChunkGeo { // spatially-bucketed solid geometry
  readonly m = new Map<string, Geo>()
  at(x: number, z: number): Geo { const k = Math.floor(x / CH) + ',' + Math.floor(z / CH); let g = this.m.get(k); if (!g) this.m.set(k, g = new Geo()); return g }
  into(grp: THREE.Group, mat: THREE.Material, cast = true, range = 0) { for (const g of this.m.values()) { const o = meshOf(g.build(), mat, cast); if (o) { if (range) ranged(o, range); grp.add(o) } } this.m.clear() }
}
class Paint { // ground decals: position, uv, colour
  p: number[] = []; u: number[] = []; c: number[] = []; i: number[] = []
  quad(q: number[][], c: RGB, r?: Rect) { const o = this.p.length / 3; for (const v of q) { this.p.push(v[0], v[1], v[2]); this.c.push(...c) } if (r) { const [x, y, w, h] = r; this.u.push(x / SIGN.w, (y + h) / SIGN.h, (x + w) / SIGN.w, (y + h) / SIGN.h, (x + w) / SIGN.w, y / SIGN.h, x / SIGN.w, y / SIGN.h) } else this.u.push(-1, -1, -1, -1, -1, -1, -1, -1); this.i.push(o, o + 1, o + 2, o, o + 2, o + 3) }
}
export function buildRoads(w: World, col: Collider, solid: THREE.Material, signTex: THREE.Texture): THREE.Group {
  const grp = new THREE.Group(); grp.name = 'roads'; const J = w.j, paints = new Map<string, Paint>(), P = (x: number, z: number) => { const k = Math.floor(x / CH) + ',' + Math.floor(z / CH); let g = paints.get(k); if (!g) paints.set(k, g = new Paint()); return g }
  const Y = (x: number, z: number) => w.groundAt(x, z) + .014, W: RGB = [.86, .86, .84], YL: RGB = [.86, .62, .12]
  const strip = (pts: ArrayLike<number>, wd: number, c: RGB, on = 1e9, off = 0, ph = 0, sm = .8) => { const p = new Path(pts), st = Math.min(1.5, on); if (p.length < .5) return; const a: number[] = [], b: number[] = []; let s = ph; while (s < p.length) { if (w.win) { p.at(s, a); if (!w.here(a[0], a[1], -30)) { s += off ? on + off : 1.5; continue } } const e = Math.min(p.length, s + on); for (let d = s, d2 = s; d < e - .01; d = d2) { d2 = Math.min(e, d + st); p.smoothAt(d, sm, a); p.smoothAt(d2, sm, b); if (a[2] * b[2] + a[3] * b[3] < .995) { d2 = Math.min(e, d + st / 3); p.smoothAt(d2, sm, b) } const h = wd / 2, q = [[a[0] - a[3] * h, a[1] + a[2] * h], [a[0] + a[3] * h, a[1] - a[2] * h], [b[0] + b[3] * h, b[1] - b[2] * h], [b[0] - b[3] * h, b[1] + b[2] * h]]; P(a[0], a[1]).quad(q.map(v => [v[0], Y(v[0], v[1]), v[1]]).reverse(), c) } s = e + off; if (!off) break } }
  // no kerbs or edge lines across the mouths of the market street, no edge lines on the campus lanes
  const mk = J.edges.flatMap((e, i) => w.str(e.n) === '子飼商店街' ? [w.paths[i]] : []), market = (x: number, z: number) => x > 900 && x < 1290 && z < -490 && z > -740 && mk.some(p => p.nearest(x, z).d < 3.4), campus = (x: number, z: number) => x > 1650 && x < 2085 && z < -626 && (z < -962 || z > -925)
  const cut = (ls: number[][], no: (x: number, z: number) => boolean) => ls.flatMap(l => { const out: number[][] = []; let c: number[] = []; for (let i = 0; i < l.length; i += 2) { if (no(l[i], l[i + 1])) { if (c.length > 2) out.push(c); c = [] } else c.push(l[i], l[i + 1]) } if (c.length > 2) out.push(c); return out })
  for (const l of cut(J.eline, (x, z) => market(x, z) || campus(x, z))) strip(l, .15, W, 1e9, 0, 0, 1.5)
  for (const l of J.marks.dash) strip(l, .15, W, 4, 5, 2)
  for (const l of J.marks.center) strip(l, .15, hash(l[0], l[1]) < .45 ? YL : W)
  for (const c of J.marks.cw) { const n = Math.floor(c.w / .9), [tx, tz] = c.t, nx = tz, nz = -tx; for (let k = 0; k < n; k++) { const o = (k - (n - 1) / 2) * .9, cx = c.c[0] + nx * o, cz = c.c[1] + nz * o; if (w.carriage(cx, cz) < -.1) continue; const f = (a: number, b: number) => { const x = cx + tx * a + nx * b, z = cz + tz * a + nz * b; return [x, Y(x, z), z] }; for (const [u, v] of [[-c.d / 2, 0], [0, c.d / 2]]) P(cx, cz).quad([f(u, -.225), f(v, -.225), f(v, .225), f(u, .225)], W) } }
  for (const s of J.marks.stop) { const L0 = Math.hypot(s[2] - s[0], s[3] - s[1]), n = Math.max(1, Math.ceil(L0 / 1.5)), tx = (s[2] - s[0]) / L0, tz = (s[3] - s[1]) / L0; for (let k = 0; k < n; k++) { const a = L0 * k / n, b = L0 * (k + 1) / n, f = (d: number, o: number) => { const x = s[0] + tx * d - tz * o, z = s[1] + tz * d + tx * o; return [x, Y(x, z), z] }; const q = [f(a, .2), f(b, .2), f(b, -.2), f(a, -.2)]; P(s[0], s[1]).quad(q, W) } }
  for (const t of J.marks.tomare) { const [x, z, tx, tz, wd] = t, rx = -tz, rz = tx, h = wd * .62; const f = (a: number, b: number) => { const X = x + rx * a + tx * b, Z = z + rz * a + tz * b; return [X, Y(X, Z), Z] }; P(x, z).quad([f(-wd / 2, -h), f(wd / 2, -h), f(wd / 2, h), f(-wd / 2, h)], W, SIGN.name.tomare) }
  const pm = stdMat({ vertexColors: true, roughness: .7, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }, {
    key: 'paint', snow: .6, uniforms: { sT: { value: signTex } }, vPars: 'varying vec2 vU;', vBegin: 'vU=uv;', fPars: 'varying vec2 vU; uniform sampler2D sT;',
    color: 'diffuseColor.rgb=pow(diffuseColor.rgb,vec3(2.2)); float wr=fbm2(vWP.xz*6.)*.6+fbm2(vWP.xz*1.1)*.5; diffuseColor.a=smoothstep(.98,.55,wr)*.94; if(vU.x>=0.) diffuseColor.a*=smoothstep(.3,.7,texture2D(sT,vU).r);',
  })
  for (const p of paints.values()) { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(p.p), 3)); const n = new Int8Array(p.p.length); for (let i = 1; i < n.length; i += 3) n[i] = 127; g.setAttribute('normal', new THREE.BufferAttribute(n, 3, true)); g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(p.u), 2)); g.setAttribute('color', new THREE.BufferAttribute(toU8(p.c), 3, true)); g.setIndex(p.i); g.computeBoundingSphere(); const m = new THREE.Mesh(g, pm); m.receiveShadow = true; m.renderOrder = 2; m.matrixAutoUpdate = false; grp.add(ranged(m, 520)) }
  // ---- curbs
  const CG = new ChunkGeo(), cc: RGB = [.7, .7, .68]
  const low = (x: number, z: number) => J.marks.cw.some(c => { const dx = x - c.c[0], dz = z - c.c[1]; return Math.abs(dx * c.t[0] + dz * c.t[1]) < c.d / 2 + .8 && Math.abs(dx * c.t[1] - dz * c.t[0]) < c.w / 2 + 3 })
  for (const l of cut(J.curbs, (x, z) => market(x, z) || (x > 1847 && x < 1871 && z > -1061 && z < -1035.5))) { const p = new Path(l), at: number[] = [0]; { let d = 0; const a: number[] = [], b: number[] = []; while (d < p.length - .3) { p.smoothAt(d, 1.1, a); p.smoothAt(Math.min(p.length, d + 1.6), 1.1, b); d = Math.min(p.length, d + (a[2] * b[2] + a[3] * b[3] < .992 ? .55 : 2)); at.push(d) } at[at.length - 1] = p.length } let pv: { v: number[][]; h: number } | null = null // short pieces where it bends
    for (const d of at) { const o = p.smoothAt(d, 1.1), x = o[0], z = o[1], nx = -o[3], nz = o[2], h = low(x, z) ? .025 : d < .01 || d > p.length - .01 ? .03 : .13, y = w.groundAt(x, z), hw = .085, v = [[x + nx * hw, y, z + nz * hw], [x - nx * hw, y, z - nz * hw]]
      if (pv) { const [a, b] = pv.v, [d, e] = v, G = CG.at(x, z), up = (q: number[], hh: number, off = 0): [number, number, number] => [q[0], q[1] + hh + off, q[2]]; G.quad(up(b, pv.h), up(a, pv.h), up(d, h), up(e, h), cc, L.concrete); G.quad(up(a, 0, -.05), up(d, 0, -.05), up(d, h), up(a, pv.h), cc, L.concrete); G.quad(up(e, 0, -.05), up(b, 0, -.05), up(b, pv.h), up(e, h), cc, L.concrete) }
      pv = { v, h } } }
  // ---- tram rails
  for (const l of [J.tram.e, J.tram.w, ...J.tram.spur]) { const p = new Path(l), n = Math.round(p.length / 2), prev: number[][] = []; for (let k = 0; k <= n; k++) { const o = p.smoothAt(p.length * k / n, 1.5), cur: number[] = [], out = !w.here(o[0], o[1], -30); [-.7175, .7175].forEach((g, r) => { const x = o[0] - o[3] * g, z = o[1] + o[2] * g, y = w.groundAt(x, z) + .016; cur.push(x, y, z); if (k && !out) { const q = prev[k - 1], a = [q[r * 3], q[r * 3 + 1], q[r * 3 + 2]], nx = -o[3], nz = o[2]; const s = (off0: number, off1: number, c: RGB, lay: number, dy: number) => CG.at(x, z).quad([a[0] + nx * off0, a[1] + dy, a[2] + nz * off0], [a[0] + nx * off1, a[1] + dy, a[2] + nz * off1], [x + nx * off1, y + dy, z + nz * off1], [x + nx * off0, y + dy, z + nz * off0], c, lay); s(-.035, .035, [.62, .6, .57], L.metal, .004); const ins = g < 0 ? 1 : -1; s(Math.min(ins * .035, ins * .085), Math.max(ins * .035, ins * .085), [.09, .085, .08], L.plain, .002) } }); prev.push(cur) } }
  // ---- manholes
  { let k = 0; for (const e of J.edges) if (e.cl + e.cr > 4 && !e.br && !e.cv) { const p = w.paths[J.edges.indexOf(e)]; for (let d = 9 + hash(k, 1) * 20; d < p.length - 6; d += 26 + hash(k, 2) * 40) { k++; const o = p.at(d), s = (hash(k, 3) - .5) * (e.cl + e.cr) * .5 + (e.cl - e.cr) / 2, x = o[0] + o[3] * s, z = o[1] - o[2] * s, y = w.groundAt(x, z) + .017, G = CG.at(x, z), N = 14; if (w.carriage(x, z) < .5 || !w.here(x, z, -20)) continue; for (let i = 0; i < N; i++) { const a = i / N * 6.2832, b = (i + 1) / N * 6.2832; G.tri([x, y, z], [x + Math.sin(a) * .32, y, z + Math.cos(a) * .32], [x + Math.sin(b) * .32, y, z + Math.cos(b) * .32], [.24, .235, .23], L.concrete); G.quad([x + Math.sin(a) * .32, y, z + Math.cos(a) * .32], [x + Math.sin(a) * .37, y, z + Math.cos(a) * .37], [x + Math.sin(b) * .37, y, z + Math.cos(b) * .37], [x + Math.sin(b) * .32, y, z + Math.cos(b) * .32], [.42, .41, .4], L.concrete) } } } }
  // ---- bridges
  const BG = new ChunkGeo()
  for (const b of w.bridges) { if (b.l < 0 || !w.sees(b.pts.flat(), 60, 3)) continue; const p = b.path, n = Math.max(1, Math.round(p.length / 3)), yAt = (d: number) => { const i = p.seg(d), t = (d - p.acc[i]) / (p.acc[i + 1] - p.acc[i] || 1); return b.ys[i] + (b.ys[i + 1] - b.ys[i]) * t }; let pv: number[] | null = null
    const stone: RGB = b.foot ? [.62, .55, .48] : [.62, .62, .6], sw = Math.min(b.sw, 3)
    for (let k = 0; k <= n; k++) { const d = p.length * k / n, o = p.smoothAt(d, .5), y = yAt(d), Lx = o[0] + o[3] * b.l, Lz = o[1] - o[2] * b.l, Rx = o[0] - o[3] * b.r, Rz = o[1] + o[2] * b.r, cur = [Lx, y, Lz, Rx, y, Rz]
      if (pv) { const q = pv, G = BG.at(o[0], o[1]), T = 1.0; const mix = (a: number[], t: number, dy = 0): [number, number, number] => [a[0] + (a[3] - a[0]) * t, a[1] + dy, a[2] + (a[5] - a[2]) * t], W0 = b.l + b.r, s = b.foot ? 0 : sw / W0
        G.quad(mix(q, s), mix(q, 1 - (b.major ? 0 : s)), mix(cur, 1 - (b.major ? 0 : s)), mix(cur, s), b.foot ? [.7, .6, .52] : [.34, .34, .35], b.foot ? L.granite : L.asphalt)
        if (s > 0) for (const [u, v] of b.major ? [[0, s]] : [[0, s], [1 - s, 1]]) { G.quad(mix(q, u, .12), mix(q, v, .12), mix(cur, v, .12), mix(cur, u, .12), [.6, .56, .52], L.pave); const e = u ? u : v; G.quad(mix(q, e, 0), mix(cur, e, 0), mix(cur, e, .12), mix(q, e, .12), cc, L.concrete); G.quad(mix(cur, e, 0), mix(q, e, 0), mix(q, e, .12), mix(cur, e, .12), cc, L.concrete) }
        for (const t of b.major ? [0] : [0, 1]) { G.quad(mix(t ? q : cur, t, -T), mix(t ? cur : q, t, -T), mix(t ? cur : q, t, .16), mix(t ? q : cur, t, .16), stone, L.concrete); const a = mix(q, t), c = mix(cur, t), m: [number, number, number] = [(a[0] + c[0]) / 2, 0, (a[2] + c[2]) / 2], len = Math.hypot(c[0] - a[0], c[2] - a[2]), r = Math.atan2(c[0] - a[0], c[2] - a[2]), my = (a[1] + c[1]) / 2; G.box(m[0], my + .95, m[2], .07, .1, len / 2, r, stone, L.concrete, { bottom: true }); G.box(m[0], my + .16, m[2], .1, .12, len / 2, r, stone, L.concrete); G.box(a[0], a[1] + .1, a[2], .12, 1.05, .12, r, stone, L.granite); for (let i = 1; i < 6; i++) G.box(a[0] + (c[0] - a[0]) * i / 6, my + .28, a[2] + (c[2] - a[2]) * i / 6, .025, .68, .025, r, [.4, .38, .36], L.metal); col.addSeg({ ax: a[0], az: a[2], bx: c[0], bz: c[2], y0: my - .5, y1: my + 1.1 }) }
        G.quad(mix(cur, 0, -T), mix(cur, 1, -T), mix(q, 1, -T), mix(q, 0, -T), [.45, .45, .44], L.concrete)
        if (k % 6 === 3 && p.length > 24) { const g = w.heightAt(o[0], o[1]); if (y - g > 2.5 && !w.rails.some(r => r.path.nearest(o[0], o[1]).d < 6)) G.box(o[0], g - 1, o[1], (b.l + b.r) / 2 * .85, y - g, .7, Math.atan2(o[2], o[3]), [.55, .55, .53], L.concrete) } }
      pv = cur } }
  CG.into(grp, solid, true, 330); BG.into(grp, solid, true); return grp
}
export function buildWater(w: World): THREE.Group {
  const n = w.j.nx, nz = w.j.nz, S = w.j.s, { x0, z0 } = w.j, p: number[] = [], idx: number[] = [], id = new Map<number, number>(), wet = (i: number, j: number) => i >= 0 && j >= 0 && i < n && j < nz && w.wy[j * n + i] !== 0
  const st = 2, V = (i: number, j: number) => { const k = j * (n + 1) + i; let v = id.get(k); if (v === undefined) { let s = 0, c = 0; for (let a = -3; a <= 3; a++) for (let b = -3; b <= 3; b++) if (wet(i + a, j + b)) { s += w.wy[(j + b) * n + i + a] / 100; c++ } v = p.length / 3; p.push(i * S + x0, c ? s / c : 0, j * S + z0); id.set(k, v) } return v }
  for (let j = 0; j < nz; j += st) for (let i = 0; i < n; i += st) { let any = false; for (let a = -1; a <= st && !any; a++) for (let b = -1; b <= st; b++) if (wet(i + a, j + b)) { any = true; break } if (any) { const a = V(i, j), b = V(i + st, j), c = V(i + st, j + st), d = V(i, j + st); idx.push(a, d, c, a, c, b) } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(p), 3)); const nn = new Int8Array(p.length); for (let i = 1; i < nn.length; i += 3) nn[i] = 127; g.setAttribute('normal', new THREE.BufferAttribute(nn, 3, true)); g.setIndex(idx); g.computeBoundingSphere()
  const o = new THREE.Mesh(g, waterMaterial()); o.receiveShadow = true; o.renderOrder = 1; const grp = new THREE.Group(); grp.name = 'water'; grp.add(o); return grp
}
let water: THREE.MeshStandardMaterial | null = null
export function waterMaterial(): THREE.MeshStandardMaterial {
  return water ??= stdMat({ color: 0x1a2018, roughness: .06, metalness: 0, transparent: true, opacity: .93 }, {
    key: 'water', wet: 0, snow: 0, uniforms: { ...MIRROR, ...LEAF }, color: '{ float px=max(length(dFdx(vWP.xz)),length(dFdy(vWP.xz))); if(uLeafS>0.){ vec2 q=vWP.xz+vec2(.045,.02)*uTime, wq=q+vec2(vn(q*.21),vn(q*.21+9.))*5.; float raft=smoothstep(.54,.8,vn(wq*vec2(.16,.34))*.65+vn(wq*.9)*.35); leafF=leaves(q,(vWP.xz-uMap.xy)*uMap.zw,.1+1.9*raft,px); diffuseColor=mix(diffuseColor,vec4(leafF.rgb,1.),leafF.a*.94); } }', rough: 'roughnessFactor=mix(roughnessFactor,.8,leafF.a);', fPars: LEAF_PARS + 'vec4 leafF=vec4(0.); uniform sampler2D uRefl; uniform mat4 uReflM; uniform vec2 uReflP; vec3 wvN;', normal: `{ vec2 q=vWP.xz; float t=uTime*.35; vec2 e=vec2(.08,0.); 
#define WH(p) (fbm2((p)*.9+vec2(t,t*.6))*.6+fbm2((p)*2.7-vec2(t*1.3,t*.4))*.3+uRain*.35*vn((p)*9.+t*14.))
 float h0=WH(q),hx=WH(q+e.xy),hz=WH(q+e.yx); float k=.22*(1.-smoothstep(30.,250.,distance(vWP,cameraPosition))*.8); vec3 wn=normalize(vec3((h0-hx)*k/.08*.35,1.,(h0-hz)*k/.08*.35)); wvN=wn; normal=normalize((viewMatrix*vec4(wn,0.)).xyz); }`,
    ao: '{ vec3 V=normalize(cameraPosition-vWP); float fr=.02+.98*pow(1.-max(V.y,0.),5.); reflectedLight.indirectSpecular*=mix(1.15,.62,fr); reflectedLight.indirectSpecular*=mix(vec3(1.),vec3(.36,.42,.32),smoothstep(.34,.03,reflect(-V,wvN).y)); float ra=uReflP.y*smoothstep(1.8,.5,abs(vWP.y-uReflP.x)); if(ra>.01){ vec4 rp=uReflM*vec4(vWP,1.); vec2 ru=rp.xy/rp.w; float rd=distance(vWP,cameraPosition); ru+=wvN.xz*vec2(.55,1.1)*min(1.,6./rd+.25); vec2 rb=vec2(0.,.0035); vec3 rc=texture2D(uRefl,ru).rgb*.4+texture2D(uRefl,ru+rb).rgb*.3+texture2D(uRefl,ru-rb).rgb*.3; float f2=.05+.88*pow(1.-max(dot(V,wvN),0.),4.); ra*=step(0.,rp.w); reflectedLight.indirectSpecular=mix(reflectedLight.indirectSpecular,min(rc,vec3(8.))*f2,ra); reflectedLight.indirectSpecular*=1.-.93*leafF.a; diffuseColor.a=mix(diffuseColor.a,1.,f2*ra); } }',
  })
}
void U
