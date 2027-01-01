// Blades of grass around the viewer, wherever the ground of the city is grass: lawns, river banks, verges. They take their colour from the ground they stand on.
import * as THREE from 'three'
import { loadPixels } from '../core/assets'
import type { QualityProfile } from '../core/settings'
import { NOISE, stdMat } from '../gfx/shared'
import { L } from '../gfx/solid'
import type { World } from './data'
import type { GroundTextures } from './terrain'
/** Tufts per cell, one in each square of a grid so that no bald spots are left. */ const M = 15, N = M * M, WILD = 255, HARD = 1
const hash = (a: number, b: number) => { const s = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return s - Math.floor(s) }
interface Ring { C: number; R: number; near: boolean; cells: Map<number, { slot: number; x: number; z: number }> }
/** What covers the ground: the survey says where grass grows (one value for every two metres), and on top of it, in tiles of 32 m wherever something was laid by hand, one value for every half metre: hard, or lawn in one of a few colours. */
export class Cover {
  private wild: Uint8Array; private n: number; private m: number; private tile = new Map<number, Uint8Array>(); readonly tints: [number, number, number][] = [[0, 0, 0], [0, 0, 0]]
  constructor(private w: World, land: Uint8Array) { this.n = Math.round(w.j.nx / 2); this.m = Math.round(w.j.nz / 2); this.wild = new Uint8Array(this.n * this.m); for (let i = 0; i < this.wild.length; i++) this.wild[i] = land[i * 3 + 2] < 180 ? land[i * 3] : 0 }
  private put(i: number, j: number, v: number) { const k = (i >> 6) * 4096 + (j >> 6); let t = this.tile.get(k); if (!t) this.tile.set(k, t = new Uint8Array(4096)); const e = (j & 63) * 64 + (i & 63); if (v === HARD || t[e] !== HARD) t[e] = v }
  /** Lays the pavings, paths, floors and lawns of a finished part of the city over the survey. */
  add(root: THREE.Object3D) {
    const J = this.w.j, idx = new Map<string, number>()
    root.traverse(o => {
      const g = (o as THREE.Mesh).geometry as THREE.BufferGeometry | undefined, l = g?.getAttribute('aL')?.array; if (!g?.index || !l?.length) return; const I = g.index.array, P = g.getAttribute('position').array, U = g.getAttribute('normal').array, C = g.getAttribute('color').array, flat = U instanceof Int8Array ? 50 : .4
      for (let t = 0; t < I.length; t += 3) {
        const a = I[t], b = I[t + 1], c = I[t + 2]; if (U[a * 3 + 1] < flat) continue
        const ax = P[a * 3], az = P[a * 3 + 2], bx = P[b * 3], bz = P[b * 3 + 2], cx = P[c * 3], cz = P[c * 3 + 2], mx = (ax + bx + cx) / 3, mz = (az + bz + cz) / 3; if (mx < J.x0 || mz < J.z0 || mx > J.x1 || mz > J.z1) continue; const up = (P[a * 3 + 1] + P[b * 3 + 1] + P[c * 3 + 1]) / 3 - this.w.heightAt(mx, mz); if (up > .5 || up < -.4) continue
        let v = HARD; if (l[a] === L.grass) { const q = `${C[a * 3] >> 3},${C[a * 3 + 1] >> 3},${C[a * 3 + 2] >> 3}`; v = idx.get(q) ?? 0; if (!v) { v = Math.min(WILD - 1, this.tints.length); idx.set(q, v); this.tints[v] = [C[a * 3], C[a * 3 + 1], C[a * 3 + 2]] } }
        const x0 = (ax - J.x0) * 2, z0 = (az - J.z0) * 2, x1 = (bx - J.x0) * 2, z1 = (bz - J.z0) * 2, x2 = (cx - J.x0) * 2, z2 = (cz - J.z0) * 2, ar = (x1 - x0) * (z2 - z0) - (x2 - x0) * (z1 - z0), s = Math.sign(ar), i0 = Math.max(0, Math.floor(Math.min(x0, x1, x2))), j0 = Math.max(0, Math.floor(Math.min(z0, z1, z2)))
        if (Math.abs(ar) > .02) this.put(Math.floor((mx - J.x0) * 2), Math.floor((mz - J.z0) * 2), v); if (Math.abs(ar) < .5) continue
        for (let j = j0; j <= Math.max(z0, z1, z2); j++) for (let i = i0; i <= Math.max(x0, x1, x2); i++) { const x = i + .5, z = j + .5; if (((x1 - x0) * (z - z0) - (x - x0) * (z1 - z0)) * s >= 0 && ((x2 - x1) * (z - z1) - (x - x1) * (z2 - z1)) * s >= 0 && ((x0 - x2) * (z - z2) - (x - x2) * (z0 - z2)) * s >= 0) this.put(i, j, v) }
      }
    })
  }
  at(x: number, z: number): number {
    const J = this.w.j; if (x < J.x0 || z < J.z0 || x > J.x1 || z > J.z1) return 0; const i = Math.floor((x - J.x0) * 2), j = Math.floor((z - J.z0) * 2), v = this.tile.get((i >> 6) * 4096 + (j >> 6))?.[(j & 63) * 64 + (i & 63)]; if (v) return v
    if (Math.max(Math.abs(x + 479) / 82, Math.abs(z + 137) / 108) < .95) return WILD // the wide lawn of Ninomaru, as in the shader of the ground
    const fx = Math.min(this.n - 1.01, Math.max(0, (x - J.x0) / (J.x1 - J.x0) * this.n - .5)), fz = Math.min(this.m - 1.01, Math.max(0, (z - J.z0) / (J.z1 - J.z0) * this.m - .5)), a = fx | 0, b = fz | 0, p = fx - a, q = fz - b, k = b * this.n + a, A = this.wild; return (A[k] * (1 - p) + A[k + 1] * p) * (1 - q) + (A[k + this.n] * (1 - p) + A[k + this.n + 1] * p) * q > 112 ? WILD : 0
  }
}
export const loadCover = async (w: World) => new Cover(w, await (w.half ? loadPixels('lite/splatB.webp', w.part) : loadPixels('data/splatB.webp', w.part, .5)))
export class Lawn {
  readonly mesh: THREE.Mesh; private rings: Ring[]; private pos: THREE.InstancedBufferAttribute; private tint: THREE.InstancedBufferAttribute; private free: number[] = []; private geo = new THREE.InstancedBufferGeometry(); private was = new THREE.Vector3(1e9, 0, 0); private slots: number
  constructor(private w: World, q: QualityProfile, private cover: Cover, g: GroundTextures) {
    const R = 26 * q.lodK; this.rings = [{ C: 4, R, near: false, cells: new Map() }, { C: 2, R: R * .32, near: true, cells: new Map() }]
    this.slots = this.rings.reduce((s, r) => s + Math.ceil(Math.PI * (r.R / r.C + 2.2) ** 2), 0); for (let i = this.slots - 1; i >= 0; i--) this.free.push(i)
    const p: number[] = [], u: number[] = [], n: number[] = [], ix: number[] = []; for (const s of [1, -1]) { const o = p.length / 3; p.push(-.5 * s, 0, 0, .5 * s, 0, 0, .5 * s, 1, .5 * s, -.5 * s, 1, .5 * s); u.push(0, 1, 1, 1, 1, 0, 0, 0); for (let i = 0; i < 4; i++) n.push(0, 1, 0); ix.push(o, o + 1, o + 2, o, o + 2, o + 3) }
    const G = this.geo; G.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); G.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3)); G.setAttribute('uv', new THREE.Float32BufferAttribute(u, 2)); G.setIndex(ix)
    this.pos = new THREE.InstancedBufferAttribute(new Float32Array(this.slots * N * 4), 4); this.tint = new THREE.InstancedBufferAttribute(new Uint8Array(this.slots * N * 4), 4, true); for (const a of [this.pos, this.tint]) a.setUsage(THREE.DynamicDrawUsage); G.setAttribute('iP', this.pos); G.setAttribute('iC', this.tint); G.instanceCount = 0
    const m = stdMat({ map: blades(), alphaTest: .3, side: THREE.DoubleSide, roughness: .85, alphaToCoverage: q.msaa > 0 }, {
      key: 'lawn', wet: .2, lamp: .8, uniforms: { mA: { value: g.matA }, tO: { value: g.ortho }, uReach: { value: new THREE.Vector2(this.rings[0].R, this.rings[1].R) } },
      vPars: NOISE + 'attribute vec4 iP; attribute vec4 iC; varying vec3 vG; varying float vHi; uniform float uSnow; uniform vec2 uReach; uniform vec4 uGrass,uMap; uniform sampler2DArray mA; uniform sampler2D tO;',
      // the same mixture of green and withered grass as in the shader of the ground
      vBegin: `{ vec3 P=iP.xyz; float r1=h21(P.xz), r2=h21(P.zx+3.7), d=distance(P.xz,cameraPosition.xz), re=iP.w<0.?uReach.y:uReach.x, H=abs(iP.w)*smoothstep(re,re*.7,d)*(1.-.9*uSnow), a=r1*6.283, y=position.y; vec2 q=vec2(position.x*(.17+.13*r2),position.z*H*(.5+.9*r2)); q=vec2(q.x*cos(a)+q.y*sin(a),q.y*cos(a)-q.x*sin(a)); q+=uWind*y*y*H*(.35*sin(uTime*1.7+P.x*.9+P.z*.6)+.2*sin(uTime*4.1+P.x*2.3)); transformed=P+vec3(q.x,y*H,q.y); vHi=y;
 if(iC.a>.5) vG=pow(iC.rgb,vec3(2.2))*(.86+.22*fbm2(P.xz*.5)); else { float macro=fbm2(P.xz*.09), fine=vn(P.xz*3.1), dry=smoothstep(.42,.75,macro+.12*fine+uGrass.w); vec3 o=textureLod(tO,(P.xz-uMap.xy)*uMap.zw,1.).rgb, c=mix(textureLod(mA,vec3(P.xz*.42,3.),4.).rgb*vec3(.82,.95,.62),textureLod(mA,vec3(P.xz*.35,7.),4.).rgb*vec3(.95,.92,.72),dry*.65)*mix(.8,1.15,fine); vG=mix(c,c*clamp(o/max(vec3(.12),vec3(.16)),.6,1.5),.25)*uGrass.rgb; }
 vG*=.86+.3*r2; }`,
      fPars: 'varying vec3 vG; varying float vHi;', color: 'diffuseColor.rgb=mix(vec3(1.),diffuseColor.rgb*1.6,smoothstep(0.,.5,vHi))*vG*mix(.96,1.2,vHi); snowK=vHi*.7;', normal: 'normal=normalize((viewMatrix*vec4(0.,1.,0.,0.)).xyz);',
      ao: '{ vec3 v=normalize(vWP-cameraPosition); reflectedLight.directDiffuse+=diffuseColor.rgb*vec3(1.1,1.1,.6)*uSunCol*.12*pow(max(dot(v,uSunDir),0.),2.)*vHi; reflectedLight.indirectSpecular*=.25; reflectedLight.directSpecular*=.2; }',
    })
    this.mesh = new THREE.Mesh(G, m); this.mesh.name = 'lawn'; this.mesh.frustumCulled = false; this.mesh.receiveShadow = true; this.mesh.visible = false; this.mesh.matrixAutoUpdate = false
  }
  /** Height of the drawn ground: two flat triangles between four survey points, split along alternating diagonals, not the smooth surface in between. */
  private lie(x: number, z: number): number {
    const { j: J, h: A } = this.w; if (!this.w.here(x, z)) return this.w.heightAt(x, z); const fx = Math.min(J.nx - 1.001, Math.max(0, (x - J.x0) / J.s - .5)), fz = Math.min(J.nz - 1.001, Math.max(0, (z - J.z0) / J.s - .5)), i = fx | 0, j = fz | 0, u = fx - i, v = fz - j, k = j * J.nx + i, a = A[k], b = A[k + 1], c = A[k + J.nx], d = A[k + J.nx + 1]
    return ((i + j) & 1 ? u + v < 1 ? a + (b - a) * u + (c - a) * v : d + (c - d) * (1 - u) + (b - d) * (1 - v) : v > u ? a + (d - c) * u + (c - a) * v : a + (b - a) * u + (d - b) * v) / 100
  }
  /** Sows one cell; false when nothing grows there. */
  private sow(r: Ring, ci: number, cj: number, slot: number): boolean {
    const { w, cover } = this, A = this.pos.array, T = this.tint.array; let any = false
    for (let k = 0; k < N; k++) {
      const o = (slot * N + k) * 4, a = hash(ci * 1.37 + k, cj * 2.11 + (r.near ? 40.5 : 0)), b = hash(cj * 1.91 + k * 1.7, ci * 1.13 + 9.2), x = (ci + (k % M + a) / M) * r.C, z = (cj + ((k / M | 0) + b) / M) * r.C, c = cover.at(x, z); A[o + 3] = 0; if (c < 2) continue
      if (c === WILD && (w.road(x, z) > -.12 || w.tramBed(x, z) > -.3 || w.waterAt(x, z) !== null)) continue
      const y = this.lie(x, z), sl = Math.abs(w.heightAt(x + .6, z) - w.heightAt(x - .6, z)) + Math.abs(w.heightAt(x, z + .6) - w.heightAt(x, z - .6)); if (sl > 1.15) continue
      const mown = c !== WILD, pt = hash(Math.floor(x / 3.1), Math.floor(z / 3.1)), h = mown ? .05 + .04 * a : sl > .3 ? .12 + .2 * b * pt + .08 * a : .055 + .05 * a + (pt > .8 ? .07 * b : 0), t = cover.tints[c]
      A[o] = x; A[o + 1] = y - .008 + (mown ? .035 : 0); A[o + 2] = z; A[o + 3] = r.near ? -h : h; T[o] = mown ? t[0] : 0; T[o + 1] = mown ? t[1] : 0; T[o + 2] = mown ? t[2] : 0; T[o + 3] = mown ? 255 : 0; any = true
    }
    return any
  }
  update(c: THREE.Vector3) {
    const jump = this.was.distanceTo(c) > 12, end = performance.now() + (jump ? 40 : .8), high = c.y - this.w.heightAt(c.x, c.z) > 45; if (jump) this.was.copy(c); else this.was.lerp(c, .2); let top = 0; const todo: { r: Ring; i: number; j: number; k: number; d: number }[] = []
    for (const r of this.rings) {
      for (const [k, q] of r.cells) { if (Math.hypot(q.x - c.x, q.z - c.z) > r.R + r.C * 1.5 || high) { r.cells.delete(k); if (q.slot >= 0) { this.wipe(q.slot); this.free.push(q.slot) } } else if (q.slot >= top) top = q.slot + 1 }
      if (!high) { const n = Math.ceil(r.R / r.C) + 1, I = Math.floor(c.x / r.C), J = Math.floor(c.z / r.C); for (let i = I - n; i <= I + n; i++) for (let j = J - n; j <= J + n; j++) { const d = Math.hypot((i + .5) * r.C - c.x, (j + .5) * r.C - c.z), k = (i + 8192) * 16384 + j + 8192; if (d < r.R + r.C * .7 && !r.cells.has(k)) todo.push({ r, i, j, k, d }) } }
    }
    if (todo.length) { todo.sort((a, b) => a.d - b.d); this.free.sort((a, b) => b - a)
      for (const { r, i, j, k } of todo) { const s = this.free.pop(); if (s === undefined) break; const x = (i + .5) * r.C, z = (j + .5) * r.C, any = this.sow(r, i, j, s); r.cells.set(k, { slot: any ? s : -1, x, z }); if (any) { this.mark(s); if (s >= top) top = s + 1 } else this.free.push(s); if (performance.now() > end) break } }
    this.geo.instanceCount = top * N; this.mesh.visible = top > 0
  }
  private wipe(s: number) { const A = this.pos.array; for (let k = 0; k < N; k++) A[(s * N + k) * 4 + 3] = 0; this.mark(s) }
  private mark(s: number) { for (const a of [this.pos, this.tint]) { a.addUpdateRange(s * N * 4, N * 4); a.needsUpdate = true } }
}
/** A strip of blades of all lengths, bright at the tips. */
function blades(): THREE.Texture {
  const W = 512, H = 128, c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d')!
  for (let i = 0; i < 92; i++) { const b = H * .4 * hash(i, 7) ** 2, x = 14 + hash(i, 1) * (W - 28), h = Math.min(H * .97 - b, H * (.42 + hash(i, 3) * .5)), l = (hash(i, 2) - .5) * 70, v = 165 + hash(i, 4) * 90, e = 3.4 + hash(i, 5) * 3; g.fillStyle = `rgb(${v | 0},${v | 0},${v * .9 | 0})`; g.beginPath(); g.moveTo(x, H - b); g.quadraticCurveTo(x - e * 1.6 + l * .2, H - b - h * .5, Math.max(2, Math.min(W - 2, x + l)), H - b - h); g.quadraticCurveTo(x + e * 1.6 + l * .3, H - b - h * .45, x, H - b); g.fill() }
  const d = g.getImageData(0, 0, W, H).data; for (let i = 0; i < d.length; i += 4) if (d[i + 3] < 100) d[i] = d[i + 1] = d[i + 2] = 205
  const t = new THREE.DataTexture(new Uint8Array(d.buffer), W, H); t.colorSpace = THREE.SRGBColorSpace; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.anisotropy = 4; t.needsUpdate = true; return t
}
