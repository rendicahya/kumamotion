// Procedural street and park trees: card foliage with spherical normals, three LODs re-bucketed around the camera.
import * as THREE from 'three'
import { rng } from '../core/mathx'
import { stdMat, U } from '../gfx/shared'
import type { World } from './data'
import type { QualityProfile } from '../core/settings'
function leafAtlas(): THREE.CanvasTexture { // 4 quadrants: camphor, ginkgo, zelkova, cherry/maple
  const S = 512, c = document.createElement('canvas'); c.width = c.height = S * 2; const g = c.getContext('2d')!, R = rng(4)
  const pal = [[[44, 64, 28], [68, 90, 38], [94, 114, 52]], [[176, 146, 26], [206, 172, 40], [150, 140, 40]], [[74, 96, 34], [116, 118, 40], [140, 104, 40]], [[96, 74, 30], [142, 74, 32], [84, 92, 36]]]
  for (let k = 0; k < 4; k++) { const ox = (k & 1) * S, oy = (k >> 1) * S; g.save(); g.beginPath(); g.rect(ox, oy, S, S); g.clip()
    for (let tw = 0; tw < 9; tw++) { const a = R() * 6.28; g.strokeStyle = 'rgb(58,46,32)'; g.lineWidth = 4; g.beginPath(); g.moveTo(ox + S / 2, oy + S / 2); g.lineTo(ox + S / 2 + Math.cos(a) * S * .4, oy + S / 2 + Math.sin(a) * S * .4); g.stroke() }
    for (let i = 0; i < 620; i++) { const r = Math.sqrt(R()) * S * .46, a = R() * 6.28, x = ox + S / 2 + Math.cos(a) * r, y = oy + S / 2 + Math.sin(a) * r, p = pal[k][(R() * 3) | 0], s = .72 + R() * .55, z = [15, 14, 14, 15][k] * (.8 + R() * .6); g.save(); g.translate(x, y); g.rotate(R() * 6.28); g.fillStyle = `rgb(${p[0] * s | 0},${p[1] * s | 0},${p[2] * s | 0})`; g.beginPath(); if (k === 1) { g.moveTo(0, z); g.arc(0, 0, z, Math.PI * 1.08, Math.PI * 1.92); g.closePath() } else { g.moveTo(0, -z * 1.25); g.quadraticCurveTo(z * .75, 0, 0, z * 1.25); g.quadraticCurveTo(-z * .75, 0, 0, -z * 1.25) } g.fill(); g.restore() } g.restore() }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.flipY = false; t.anisotropy = 4; return t
}
interface Shape { h: number; trunk: number; r: number; blobs: [number, number, number, number, number][] } // blob: x,y,z,rx,ry in unit tree metres
function shapes(): Shape[] {
  const R = rng(77), ring = (n: number, rad: number, y: number, r: number, ry: number, j = .25): Shape['blobs'] => Array.from({ length: n }, (_, i) => { const a = i / n * 6.283 + R() * .7; return [Math.cos(a) * rad * (1 + (R() - .5) * j), y * (1 + (R() - .5) * .12), Math.sin(a) * rad * (1 + (R() - .5) * j), r * (.85 + R() * .3), ry] })
  return [
    { h: 13, trunk: 4.2, r: .42, blobs: [...ring(7, 4, 7.4, 2.7, 2), ...ring(5, 2.3, 9.8, 2.5, 1.9), [0, 11.4, 0, 2.4, 1.7]] },
    { h: 14, trunk: 3.2, r: .24, blobs: [...ring(4, 1.5, 5, 1.7, 1.6), ...ring(4, 1.2, 7.6, 1.55, 1.6), ...ring(3, .8, 10, 1.25, 1.5), [0, 12.3, 0, .95, 1.5]] },
    { h: 13, trunk: 4, r: .3, blobs: [...ring(6, 2.9, 8, 1.9, 1.7), ...ring(5, 2, 10.4, 1.8, 1.5), [0, 11.8, 0, 1.8, 1.3], [0, 8.6, 0, 1.9, 1.6]] },
    { h: 7, trunk: 2.1, r: .23, blobs: [...ring(6, 2.6, 4.2, 1.7, 1.1), ...ring(4, 1.3, 5.6, 1.6, 1), [0, 6.1, 0, 1.3, .9]] },
  ]
}
function treeGeo(sh: Shape, kind: number, lod: number): { leaf: THREE.BufferGeometry; wood: THREE.BufferGeometry } {
  const R = rng(kind * 31 + 5), per = [34, 11, 3][lod], sz = [1.35, 2.2, 4.0][lod] * (kind === 1 ? .82 : kind === 3 ? .85 : 1), p: number[] = [], n: number[] = [], u: number[] = [], a: number[] = [], ix: number[] = []; const cy = sh.blobs.reduce((s, b) => s + b[1], 0) / sh.blobs.length, qx = (kind & 1) * .5, qy = (kind >> 1) * .5
  for (const b of sh.blobs) for (let i = 0; i < per; i++) { const th = R() * 6.283, ph = Math.acos(1 - 2 * R()), rr = (.55 + R() * .62), d = new THREE.Vector3(Math.sin(ph) * Math.cos(th), Math.cos(ph), Math.sin(ph) * Math.sin(th)), c = new THREE.Vector3(b[0] + d.x * b[3] * rr, b[1] + d.y * b[4] * rr, b[2] + d.z * b[3] * rr); const ax = new THREE.Vector3(R() - .5, (R() - .5) * .7, R() - .5).normalize(), ay = new THREE.Vector3().crossVectors(ax, d).normalize(), s = sz * (.75 + R() * .5) / 2; if (ay.lengthSq() < .1) ay.set(0, 1, 0); const nn = new THREE.Vector3(c.x * .55, (c.y - cy) * .9 + 1.1, c.z * .55).normalize().lerp(d, .4).normalize(), o = p.length / 3, depth = .5 + .5 * rr * Math.min(1, .6 + (c.y - cy + b[4]) / (sh.h * .6)); for (const [x, y] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { p.push(c.x + ax.x * x * s + ay.x * y * s, c.y + ax.y * x * s + ay.y * y * s, c.z + ax.z * x * s + ay.z * y * s); n.push(nn.x, nn.y, nn.z); u.push(qx + (x * .5 + .5) * .5, qy + (y * .5 + .5) * .5); a.push(depth) } ix.push(o, o + 1, o + 2, o, o + 2, o + 3) }
  const leaf = new THREE.BufferGeometry(); leaf.setAttribute('position', new THREE.BufferAttribute(new Float32Array(p), 3)); leaf.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(n), 3)); leaf.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(u), 2)); leaf.setAttribute('aD', new THREE.BufferAttribute(new Float32Array(a), 1)); leaf.setIndex(ix)
  const wp: number[] = [], wn: number[] = [], wi: number[] = [], limb = (A: THREE.Vector3, B: THREE.Vector3, r0: number, r1: number, seg: number) => { const d = B.clone().sub(A).normalize(), s = new THREE.Vector3().crossVectors(d, Math.abs(d.y) > .9 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 1, 0)).normalize(), t = new THREE.Vector3().crossVectors(s, d), o = wp.length / 3; for (let i = 0; i <= seg; i++) { const w = i / seg * 6.283, v = s.clone().multiplyScalar(Math.cos(w)).addScaledVector(t, Math.sin(w)); wp.push(A.x + v.x * r0, A.y + v.y * r0, A.z + v.z * r0, B.x + v.x * r1, B.y + v.y * r1, B.z + v.z * r1); wn.push(v.x, v.y, v.z, v.x, v.y, v.z) } for (let i = 0; i < seg; i++) { const q = o + i * 2; wi.push(q, q + 1, q + 2, q + 1, q + 3, q + 2) } }
  const top = new THREE.Vector3((R() - .5) * .3, sh.trunk, (R() - .5) * .3), sg = [8, 5, 3][lod]; limb(new THREE.Vector3(0, -.4, 0), new THREE.Vector3(0, .4, 0), sh.r * 1.7, sh.r * 1.1, sg); limb(new THREE.Vector3(0, .4, 0), top, sh.r * 1.1, sh.r * .8, sg); if (lod < 2) sh.blobs.forEach((b, i) => { if (lod && i % 2) return; const m = new THREE.Vector3(b[0] * .45, (sh.trunk + b[1]) / 2 + .2, b[2] * .45); limb(top, m, sh.r * .5, sh.r * .32, lod ? 3 : 5); limb(m, new THREE.Vector3(b[0], b[1], b[2]), sh.r * .32, sh.r * .1, lod ? 3 : 4) }); else limb(top, new THREE.Vector3(0, sh.h * .75, 0), sh.r * .7, sh.r * .2, 3)
  const wood = new THREE.BufferGeometry(); wood.setAttribute('position', new THREE.BufferAttribute(new Float32Array(wp), 3)); wood.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(wn), 3)); wood.setIndex(wi); return { leaf, wood }
}
export class Trees {
  readonly group = new THREE.Group(); private sets: { leaf: THREE.InstancedMesh; wood: THREE.InstancedMesh; n: number }[][] = []; private mats: THREE.Matrix4[]; private tint: THREE.Color[]; private last = new THREE.Vector3(1e9, 0, 0); private fr = new THREE.Frustum(); private pm = new THREE.Matrix4()
  constructor(private w: World, private q: QualityProfile) {
    this.group.name = 'trees'; const T = w.j.trees, R = rng(99), sh = shapes(), cnt = [0, 0, 0, 0]; for (const t of T) cnt[t[2]]++
    const leafM = stdMat({ map: leafAtlas(), alphaTest: .42, side: THREE.DoubleSide, roughness: .75 }, {
      key: 'leaf', wet: .3, lamp: .55, vPars: 'attribute float aD; varying float vD;', vBegin: `vD=aD; #ifdef USE_INSTANCING
 vec3 iw=instanceMatrix[3].xyz; float sw=sin(uTime*1.3+iw.x*.31+iw.z*.17)*.6+sin(uTime*2.9+position.x*1.7+position.y+iw.x)*.4; transformed.xz+=uWind*sw*.035*max(0.,position.y-2.)*.35;
#endif`.replace('vD=aD; #ifdef', 'vD=aD;\n#ifdef'), fPars: 'varying float vD;', color: 'diffuseColor.rgb*=mix(.55,1.15,vD);',
      normal: 'normal=normalize((viewMatrix*vec4(normalize(vWN),0.)).xyz);', ao: `{ vec3 v=normalize(vWP-cameraPosition); float tr=pow(max(dot(v,uSunDir),0.),3.)*.55+.10; reflectedLight.directDiffuse+=diffuseColor.rgb*vec3(1.15,1.1,.5)*uSunCol*tr*.22*vD; reflectedLight.indirectDiffuse*=mix(.55,1.,vD); reflectedLight.indirectSpecular*=.4; }`,
    }), woodM = stdMat({ color: 0x55483a, roughness: .95 }, { key: 'bark', lamp: .7, color: 'diffuseColor.rgb*=.7+.6*vn(vec2(vWP.x*9.+vWP.z*9.,vWP.y*2.5));', wet: .3 })
    for (let k = 0; k < 4; k++) this.sets.push([0, 1, 2].map(l => { const g = treeGeo(sh[k], k, l), mk = (geo: THREE.BufferGeometry, m: THREE.Material, cast: boolean) => { const o = new THREE.InstancedMesh(geo, m, Math.max(1, l === 0 ? Math.min(cnt[k], 420) : l === 1 ? Math.min(cnt[k], 1500) : cnt[k])); o.frustumCulled = false; o.castShadow = cast; o.receiveShadow = l < 2; o.count = 0; o.setColorAt(0, new THREE.Color(1, 1, 1)); this.group.add(o); return o }; return { leaf: mk(g.leaf, leafM, l < 2), wood: mk(g.wood, woodM, l < 2), n: 0 } }))
    const qn = new THREE.Quaternion(), Yx = new THREE.Vector3(0, 1, 0); this.mats = T.map(t => { const s = t[3] * (.92 + R() * .16); return new THREE.Matrix4().compose(new THREE.Vector3(t[0], (t[4] ?? w.heightAt(t[0], t[1])) - .1, t[1]), qn.setFromAxisAngle(Yx, R() * 6.28), new THREE.Vector3(s * (.92 + R() * .16), s, s)) }); this.tint = T.map(() => { const v = .82 + R() * .36; return new THREE.Color(v * (.94 + R() * .14), v, v * (.9 + R() * .15)) })
  }
  update(cam: THREE.Camera, force = false) {
    const c = cam.position; if (!force && c.distanceToSquared(this.last) < 4 && this.tick++ % 6) return; this.last.copy(c); this.fr.setFromProjectionMatrix(this.pm.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse)); const T = this.w.j.trees, near = this.q.treeNear, mid = near * 3.4, s = new THREE.Sphere(); for (const a of this.sets) for (const l of a) l.n = 0
    for (let i = 0; i < T.length; i++) { const t = T[i], d = Math.hypot(t[0] - c.x, t[1] - c.z); s.center.set(t[0], this.mats[i].elements[13] + 6 * t[3], t[1]); s.radius = 11 * t[3] + (d < 130 ? 45 : 12); if (!this.fr.intersectsSphere(s)) continue; let l = d < near ? 0 : d < mid ? 1 : 2, S = this.sets[t[2]][l]; while (S.n >= S.leaf.instanceMatrix.count && l < 2) S = this.sets[t[2]][++l]; if (S.n >= S.leaf.instanceMatrix.count) continue; S.leaf.setMatrixAt(S.n, this.mats[i]); S.wood.setMatrixAt(S.n, this.mats[i]); S.leaf.setColorAt(S.n, this.tint[i]); S.n++ }
    for (const a of this.sets) for (const l of a) { l.leaf.count = l.wood.count = l.n; l.leaf.instanceMatrix.needsUpdate = l.wood.instanceMatrix.needsUpdate = true; if (l.leaf.instanceColor) l.leaf.instanceColor.needsUpdate = true }
  }
  private tick = 0
}
void U
