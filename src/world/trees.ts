// Procedural street and park trees: card foliage with spherical normals, three LODs re-bucketed around the camera.
import * as THREE from 'three'
import { rng } from '../core/mathx'
import { def, season } from '../core/season'
import { stdMat, U } from '../gfx/shared'
import type { World } from './data'
import type { QualityProfile } from '../core/settings'
/** Four leafy sprays, stem at the bottom centre: camphor, ginkgo, zelkova, cherry. Drawn as twigs with leaves so the outline stays ragged. */
function leafAtlas(): THREE.DataTexture {
  const S = 1024, c = document.createElement('canvas'); c.width = c.height = S * 2; const g = c.getContext('2d')!, R = rng(4)
  const pal = def().pal, spring = season.now === 'spring'
  for (let k = 0; k < 4; k++) {
    g.save(); g.beginPath(); g.rect((k & 1) * S, (k >> 1) * S, S, S); g.clip(); g.translate((k & 1) * S, (k >> 1) * S); g.lineCap = 'round'
    const leaf = (x: number, y: number, a: number, z: number, deep: number) => {
      const P = pal[k]; if (!P) return; const p = P[Math.min(3, (R() * R() * 3 + R() * 1.4) | 0)], v = (.62 + R() * .5) * (1 - deep * .4), col = (m: number) => `rgb(${Math.min(255, p[0] * v * m) | 0},${Math.min(255, p[1] * v * m) | 0},${Math.min(255, p[2] * v * m) | 0})`
      if (k === 3 && spring) { // a cluster of open five-petalled flowers
        for (let n = 0; n < 4; n++) { const fx = x + (R() - .5) * z * 1.5, fy = y + (R() - .5) * z * 1.5, r = z * (.3 + R() * .14), a0 = R() * 6.28, q = P[(R() * 4) | 0], e = (.84 + R() * .2) * (1 - deep * .16); for (let i = 0; i < 5; i++) { const b = a0 + i * 1.2566; g.fillStyle = `rgb(${Math.min(255, q[0] * e) | 0},${Math.min(255, q[1] * e) | 0},${Math.min(255, q[2] * e) | 0})`; g.beginPath(); g.ellipse(fx + Math.cos(b) * r * .56, fy + Math.sin(b) * r * .56, r * .56, r * .42, b, 0, 6.3); g.fill() } g.fillStyle = 'rgb(222,150,165)'; g.beginPath(); g.arc(fx, fy, r * .13, 0, 6.3); g.fill() } return }
      g.save(); g.translate(x, y); g.rotate(a); g.scale(1, .55 + R() * .45); const l = g.createLinearGradient(0, -z * .4, 0, z * .4); l.addColorStop(0, col(1.18)); l.addColorStop(.5, col(.98)); l.addColorStop(.52, col(.8)); l.addColorStop(1, col(.92)); g.fillStyle = l; g.beginPath()
      if (k === 1) { g.moveTo(0, 0); g.quadraticCurveTo(z * .3, -z * .25, z * .8, -z * .62); g.quadraticCurveTo(z * 1.12, -z * .3, z * .95, -z * .04); g.lineTo(z * .8, 0); g.lineTo(z * .95, z * .04); g.quadraticCurveTo(z * 1.12, z * .3, z * .8, z * .62); g.quadraticCurveTo(z * .3, z * .25, 0, 0) }
      else { const w = [.33, 0, .3, .4][k]; g.moveTo(0, 0); g.bezierCurveTo(z * .25, -z * w * 1.25, z * .75, -z * w, z * 1.15, 0); g.bezierCurveTo(z * .75, z * w, z * .25, z * w * 1.25, 0, 0) }
      g.fill(); g.strokeStyle = col(1.35); g.globalAlpha = .5; g.lineWidth = 1.6; g.beginPath(); g.moveTo(0, 0); g.lineTo(z, 0); g.stroke(); g.restore()
    }
    const twig = (x: number, y: number, a: number, len: number, w: number, lv: number) => { // walks outwards, sheds side twigs, then leaves
      const bare = !pal[k], n = Math.max(4, Math.round(len / 26)), pts: number[][] = [[x, y, a]]; let X = x, Y = y, A = a; for (let i = 0; i < n; i++) { A += (R() - .5) * .22; X += Math.cos(A) * len / n; Y += Math.sin(A) * len / n; pts.push([X, Y, A]) }
      g.strokeStyle = k === 1 ? 'rgb(92,78,52)' : 'rgb(66,50,36)'; for (let i = 0; i < n; i++) { g.lineWidth = Math.max(bare ? 3 : 1.6, w * (1 - i / n * .75) * (bare ? .9 : 1)); g.beginPath(); g.moveTo(pts[i][0], pts[i][1]); g.lineTo(pts[i + 1][0], pts[i + 1][1]); g.stroke() }
      if (lv) for (let i = 1; i < n; i++) { const t = i / n; if (R() < (bare ? .62 : lv > 1 ? .72 : .4)) twig(pts[i][0], pts[i][1], pts[i][2] + (i & 1 ? 1 : -1) * (.5 + R() * .5), len * (lv > 1 ? .56 : .46) * (1.05 - t * .62) * (.75 + R() * .5), w * .5, lv - 1) }
      const z = [43, 42, 40, 48][k]; for (let i = lv > 1 ? Math.ceil(n * .55) : 1; i <= n; i++) for (const sd of [-1, 1]) { if (R() < .3) continue; const q = pts[i], d = Math.min(1, Math.hypot(q[0] - S / 2, S - q[1]) / S); leaf(q[0], q[1], q[2] + sd * (.45 + R() * .75), z * (.7 + R() * .5), 1 - d) } leaf(X, Y, A + (R() - .5) * .3, z, 0)
    }
    twig(S / 2, S - 6, -Math.PI / 2, S * .74, 15, 2); g.restore()
  }
  // bleed leaf colour under the transparent texels so that mips do not turn dark at the edges
  const im = g.getImageData(0, 0, S * 2, S * 2), d = im.data; for (let k = 0; k < 4; k++) { const ox = (k & 1) * S, oy = (k >> 1) * S; let r = 0, gg = 0, b = 0, n = 0; for (let y = 0; y < S; y += 3) for (let x = 0; x < S; x += 3) { const o = ((oy + y) * S * 2 + ox + x) * 4; if (d[o + 3] > 200) { r += d[o]; gg += d[o + 1]; b += d[o + 2]; n++ } } r /= n; gg /= n; b /= n; for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { const o = ((oy + y) * S * 2 + ox + x) * 4; if (d[o + 3] < 110) { d[o] = r; d[o + 1] = gg; d[o + 2] = b; if (d[o + 3] < 8) d[o + 3] = 0 } } }
  const t = new THREE.DataTexture(new Uint8Array(d.buffer), S * 2, S * 2); t.colorSpace = THREE.SRGBColorSpace; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true; return t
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
  const R = rng(kind * 31 + 5), per = [46, 15, 5][lod], sz = [1.5, 2.5, 4.3][lod] * (kind === 1 ? .8 : kind === 3 ? .85 : 1), rows = lod ? 1 : 2, p: number[] = [], n: number[] = [], u: number[] = [], a: number[] = [], ix: number[] = []; const cy = sh.blobs.reduce((s, b) => s + b[1], 0) / sh.blobs.length, qx = (kind & 1) * .5, qy = (kind >> 1) * .5
  // each card is a spray that starts inside a blob, reaches outwards and sags a little at the tip
  const cards = sh.blobs.flatMap(b => Array.from({ length: per }, () => b)); for (let i = cards.length - 1; i > 0; i--) { const j = (R() * (i + 1)) | 0; [cards[i], cards[j]] = [cards[j], cards[i]] } // shuffled, so that a bare tree can draw just the first few
  for (const b of cards) {
    const th = R() * 6.283, ph = Math.acos(1 - 2 * R()), d = new THREE.Vector3(Math.sin(ph) * Math.cos(th), Math.cos(ph), Math.sin(ph) * Math.sin(th)), rr = .12 + Math.sqrt(R()) * .78, len = sz * (.72 + R() * .6), c = new THREE.Vector3(b[0] + d.x * b[3] * rr, b[1] + d.y * b[4] * rr, b[2] + d.z * b[3] * rr)
    const dir = d.clone().multiplyScalar(1.1).add(new THREE.Vector3((R() - .5) * 1.1, (R() - .5) * .9 + .22, (R() - .5) * 1.1)).normalize(), side = new THREE.Vector3(R() - .5, (R() - .5) * .5, R() - .5).cross(dir).normalize(); if (side.lengthSq() < .5) side.set(1, 0, 0)
    const m = c.clone().addScaledVector(dir, len * .5), nn = new THREE.Vector3(m.x * .55, (m.y - cy) * .9 + 1.1, m.z * .55).normalize().lerp(d, .45).normalize(), o = p.length / 3, inn = Math.min(1, Math.hypot((m.x - b[0]) / b[3], (m.y - b[1]) / b[4], (m.z - b[2]) / b[3])), dep = (.38 + .62 * inn) * Math.min(1, .62 + (m.y - cy + b[4]) / (sh.h * .55)), rnd = R(), w = len * .5
    for (let r = 0; r <= rows; r++) { const v = r / rows, sag = -len * .16 * v * v, q = c.clone().addScaledVector(dir, len * v); q.y += sag; for (const x of [-1, 1]) { p.push(q.x + side.x * w * x, q.y + side.y * w * x, q.z + side.z * w * x); n.push(nn.x, nn.y, nn.z); u.push(qx + (x * .5 + .5) * .5, qy + (1 - v) * .5); a.push(dep * (.72 + .28 * v), rnd) } if (r) { const e = o + (r - 1) * 2; ix.push(e, e + 1, e + 3, e, e + 3, e + 2) } }
  }
  const leaf = new THREE.BufferGeometry(); leaf.setAttribute('position', new THREE.BufferAttribute(new Float32Array(p), 3)); leaf.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(n), 3)); leaf.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(u), 2)); leaf.setAttribute('aD', new THREE.BufferAttribute(new Float32Array(a), 2)); leaf.setIndex(ix)
  const wp: number[] = [], wn: number[] = [], wi: number[] = [], limb = (A: THREE.Vector3, B: THREE.Vector3, r0: number, r1: number, seg: number) => { const d = B.clone().sub(A).normalize(), s = new THREE.Vector3().crossVectors(d, Math.abs(d.y) > .9 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 1, 0)).normalize(), t = new THREE.Vector3().crossVectors(s, d), o = wp.length / 3; for (let i = 0; i <= seg; i++) { const w = i / seg * 6.283, v = s.clone().multiplyScalar(Math.cos(w)).addScaledVector(t, Math.sin(w)); wp.push(A.x + v.x * r0, A.y + v.y * r0, A.z + v.z * r0, B.x + v.x * r1, B.y + v.y * r1, B.z + v.z * r1); wn.push(v.x, v.y, v.z, v.x, v.y, v.z) } for (let i = 0; i < seg; i++) { const q = o + i * 2; wi.push(q, q + 1, q + 2, q + 1, q + 3, q + 2) } }
  const top = new THREE.Vector3((R() - .5) * .3, sh.trunk, (R() - .5) * .3), sg = [8, 5, 3][lod]; limb(new THREE.Vector3(0, -.4, 0), new THREE.Vector3(0, .4, 0), sh.r * 1.7, sh.r * 1.1, sg); limb(new THREE.Vector3(0, .36, 0), top, sh.r * 1.12, sh.r * .8, sg); if (lod < 2) sh.blobs.forEach((b, i) => { if (lod && i % 2) return; const m = new THREE.Vector3(b[0] * .45, (sh.trunk + b[1]) / 2 + .2, b[2] * .45); limb(top, m, sh.r * .5, sh.r * .32, lod ? 3 : 5); limb(m, new THREE.Vector3(b[0], b[1], b[2]), sh.r * .32, sh.r * .1, lod ? 3 : 4) }); else limb(top, new THREE.Vector3(0, sh.h * .75, 0), sh.r * .7, sh.r * .2, 3)
  const wood = new THREE.BufferGeometry(); wood.setAttribute('position', new THREE.BufferAttribute(new Float32Array(wp), 3)); wood.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(wn), 3)); wood.setIndex(wi); return { leaf, wood }
}
export class Trees {
  /** Trees close to the camera: index into j.trees. */ readonly near: number[] = []; private leafM: THREE.MeshStandardMaterial
  readonly group = new THREE.Group(); private sets: { leaf: THREE.InstancedMesh; wood: THREE.InstancedMesh; n: number }[][] = []; private mats: THREE.Matrix4[]; private tint: THREE.Color[]; private last = new THREE.Vector3(1e9, 0, 0); private fr = new THREE.Frustum(); private pm = new THREE.Matrix4()
  constructor(private w: World, private q: QualityProfile) {
    this.group.name = 'trees'; const T = w.j.trees; for (const t of T) if (t[2] !== 3 && t[0] > -520 && t[0] < 90 && t[1] > -140 && t[1] < 470 && Math.abs(Math.sin(t[0] * 12.9 + t[1] * 78.2) * 43758.5) % 1 < (t[2] ? .75 : .42)) { t[2] = 3; t[3] = Math.min(1.5, t[3] * 1.35) } // the castle grounds are planted with hundreds of cherries
    const R = rng(99), sh = shapes(), cnt = [0, 0, 0, 0]; for (const t of T) cnt[t[2]]++
    const leafM = this.leafM = stdMat({ map: leafAtlas(), alphaTest: .36, side: THREE.DoubleSide, roughness: .75 }, {
      key: 'leaf', wet: .3, lamp: .55, vPars: 'attribute vec2 aD; varying vec2 vD;', vBegin: `vD=aD; #ifdef USE_INSTANCING
 vec3 iw=instanceMatrix[3].xyz; float sw=sin(uTime*1.3+iw.x*.31+iw.z*.17)*.6+sin(uTime*2.9+position.x*1.7+position.y+iw.x)*.4; transformed.xz+=uWind*sw*.035*max(0.,position.y-2.)*.35;
#endif`.replace('vD=aD; #ifdef', 'vD=aD;\n#ifdef'), fPars: 'varying vec2 vD;', color: 'diffuseColor.rgb*=mix(.5,1.16,vD.x)*mix(vec3(.84,.9,.86),vec3(1.16,1.08,.98),vD.y);',
      normal: 'normal=normalize((viewMatrix*vec4(normalize(vWN),0.)).xyz);', ao: `{ vec3 v=normalize(vWP-cameraPosition); float tr=pow(max(dot(v,uSunDir),0.),3.)*.55+.10; reflectedLight.directDiffuse+=diffuseColor.rgb*(diffuseColor.b>diffuseColor.g*.72?vec3(1.05,.9,.92):diffuseColor.r>diffuseColor.g*1.06?vec3(1.1,.95,.6):vec3(1.15,1.1,.5))*uSunCol*tr*.22*vD.x; reflectedLight.indirectDiffuse*=mix(.45,1.,vD.x); reflectedLight.indirectSpecular*=.4; }`,
    }), woodM = stdMat({ color: 0x55483a, roughness: .95 }, { key: 'bark', lamp: .7, color: 'diffuseColor.rgb*=.7+.6*vn(vec2(vWP.x*9.+vWP.z*9.,vWP.y*2.5));', wet: .3 })
    for (let k = 0; k < 4; k++) this.sets.push([0, 1, 2].map(l => { const g = treeGeo(sh[k], k, l), mk = (geo: THREE.BufferGeometry, m: THREE.Material, cast: boolean) => { const o = new THREE.InstancedMesh(geo, m, Math.max(1, l === 0 ? Math.min(cnt[k], 420) : l === 1 ? Math.min(cnt[k], 1500) : cnt[k])); o.frustumCulled = false; o.castShadow = cast; o.receiveShadow = l < 2; o.count = 0; o.setColorAt(0, new THREE.Color(1, 1, 1)); this.group.add(o); return o }; return { leaf: mk(g.leaf, leafM, l < 2), wood: mk(g.wood, woodM, l < 2), n: 0 } }))
    const qn = new THREE.Quaternion(), Yx = new THREE.Vector3(0, 1, 0); this.mats = T.map(t => { const s = t[3] * (.92 + R() * .16); return new THREE.Matrix4().compose(new THREE.Vector3(t[0], (t[4] ?? w.heightAt(t[0], t[1])) - .1, t[1]), qn.setFromAxisAngle(Yx, R() * 6.28), new THREE.Vector3(s * (.92 + R() * .16), s, s)) }); this.thin(); this.tint = T.map(() => { const v = .82 + R() * .36; return new THREE.Color(v * (.94 + R() * .14), v, v * (.9 + R() * .15)) })
  }
  /** Repaints the foliage after the season has changed. */
  reseason() { const o = this.leafM.map; this.leafM.map = leafAtlas(); o?.dispose(); this.last.set(1e9, 0, 0); this.thin() }
  private thin() { def().pal.forEach((p, k) => this.sets[k].forEach(l => { const g = l.leaf.geometry; g.setDrawRange(0, p ? Infinity : Math.round(g.index!.count / 12 * .3) * 12) })) }
  update(cam: THREE.Camera, force = false) {
    const c = cam.position; if (!force && c.distanceToSquared(this.last) < 4 && this.tick++ % 6) return; this.last.copy(c); this.fr.setFromProjectionMatrix(this.pm.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse)); const T = this.w.j.trees, near = this.q.treeNear, mid = near * 3.4, s = new THREE.Sphere(); for (const a of this.sets) for (const l of a) l.n = 0; this.near.length = 0
    for (let i = 0; i < T.length; i++) { const t = T[i], d = Math.hypot(t[0] - c.x, t[1] - c.z); if (d < 34) this.near.push(i); s.center.set(t[0], this.mats[i].elements[13] + 6 * t[3], t[1]); s.radius = 11 * t[3] + (d < 130 ? 45 : 12); if (!this.fr.intersectsSphere(s)) continue; let l = d < near ? 0 : d < mid ? 1 : 2, S = this.sets[t[2]][l]; while (S.n >= S.leaf.instanceMatrix.count && l < 2) S = this.sets[t[2]][++l]; if (S.n >= S.leaf.instanceMatrix.count) continue; S.leaf.setMatrixAt(S.n, this.mats[i]); S.wood.setMatrixAt(S.n, this.mats[i]); S.leaf.setColorAt(S.n, this.tint[i]); S.n++ }
    for (const a of this.sets) for (const l of a) { l.leaf.count = l.wood.count = l.n; l.leaf.instanceMatrix.needsUpdate = l.wood.instanceMatrix.needsUpdate = true; if (l.leaf.instanceColor) l.leaf.instanceColor.needsUpdate = true }
  }
  private tick = 0
}
void U
