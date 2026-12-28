// Grass on the banks and rice in the paddies, planted only around the viewer.
import * as THREE from 'three'
import { season } from '../core/season'
import type { QualityProfile } from '../core/settings'
import { stdMat } from '../gfx/shared'
import type { Annex, World } from './data'
const hash = (a: number, b: number) => { const s = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return s - Math.floor(s) }
export class Sward {
  readonly mesh: THREE.InstancedMesh; private last = new THREE.Vector3(1e9, 0, 0); private M = new THREE.Matrix4(); private Q = new THREE.Quaternion(); private C = new THREE.Color(); private max: number
  constructor(private mask: (x: number, z: number, c: number) => number, private w: World, private q: QualityProfile, private a: Annex, private bare: (x: number, z: number) => boolean) {
    this.max = q.lite ? 900 : 5200; const p: number[] = [], n: number[] = [], u: number[] = [], ix: number[] = []; for (let k = 0; k < 3; k++) { const r = k * 1.047, c = Math.cos(r) * .5, s = Math.sin(r) * .5, o = p.length / 3; p.push(-c, 0, -s, c, 0, s, c, 1, s, -c, 1, -s); for (let i = 0; i < 4; i++) n.push(0, 1, 0); u.push(0, 1, 1, 1, 1, 0, 0, 0); ix.push(o, o + 1, o + 2, o, o + 2, o + 3) }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(u, 2)); g.setIndex(ix)
    const m = stdMat({ map: blades(), alphaTest: .32, side: THREE.DoubleSide, roughness: .8 }, { key: 'sward', wet: .3, lamp: .6, vPars: 'varying float vHi;', vBegin: 'vHi=position.y;\n#ifdef USE_INSTANCING\n{ vec3 iw=instanceMatrix[3].xyz; transformed.xz+=uWind*position.y*position.y*(.09*sin(uTime*1.7+iw.x*.9+iw.z*.6)+.05*sin(uTime*3.9+iw.x*2.1))*.9; }\n#endif', fPars: 'varying float vHi;', color: 'diffuseColor.rgb*=mix(.6,1.25,vHi); snowK=vHi*.6;', normal: 'normal=normalize((viewMatrix*vec4(0.,1.,0.,0.)).xyz);', ao: '{ vec3 v=normalize(vWP-cameraPosition); reflectedLight.directDiffuse+=diffuseColor.rgb*uSunCol*.1*pow(max(dot(v,uSunDir),0.),2.)*vHi; reflectedLight.indirectSpecular*=.3; reflectedLight.directSpecular*=.2; }' })
    this.mesh = new THREE.InstancedMesh(g, m, this.max); this.mesh.frustumCulled = false; this.mesh.receiveShadow = true; this.mesh.count = 0; this.mesh.setColorAt(0, this.C)
  }
  reseason() { this.last.set(1e9, 0, 0) }
  update(cam: THREE.Camera) {
    const c = cam.position; if (Math.hypot(c.x - this.last.x, c.z - this.last.z) < 1.5) return; this.last.copy(c); let n = 0; const T = { spring: [.3, .36, .13], summer: [.2, .34, .1], autumn: [.42, .43, .2], winter: [.44, .37, .22] }[season.now], rice = { spring: null, summer: [.62, .2, .4, .08], autumn: [.72, .62, .46, .13], winter: [.17, .42, .36, .2] }[season.now], Y = new THREE.Vector3(0, 1, 0), S = new THREE.Vector3(), P = new THREE.Vector3()
    const put = (x: number, z: number, wd: number, h: number, r: number, col: number[], v: number) => { if (n >= this.max) return; P.set(x, this.w.heightAt(x, z) - .04, z); this.M.compose(P, this.Q.setFromAxisAngle(Y, r), S.set(wd, h, wd)); this.mesh.setMatrixAt(n, this.M); this.mesh.setColorAt(n++, this.C.setRGB(col[0] * v, col[1] * v, col[2] * v, THREE.SRGBColorSpace)) }
    const sow = (st: number, R: number, f: (x: number, z: number, h: number, k: number, d: number) => void) => { for (let i = Math.floor((c.x - R) / st); i <= (c.x + R) / st; i++) for (let j = Math.floor((c.z - R) / st); j <= (c.z + R) / st; j++) { const a = hash(i, j), b = hash(j + 7, i - 3), x = (i + a * .8) * st, z = (j + b * .8) * st, d = Math.hypot(x - c.x, z - c.z); if (d > R || x < this.a.x0 + 2 || z < this.a.z0 + 2 || x > this.a.x1 - 2 || z > this.a.z1 - 2) continue; f(x, z, a, b, Math.min(1, (R - d) / 4)) } }
    if (rice) sow(q0(this.q, .36), this.q.lite ? 7 : 11, (x, z, a, b, k) => { if (this.mask(x, z, 2) > 150) put(x, z, .42, rice[0] * k * (.85 + a * .3), b * 6, [rice[1], rice[2], rice[3]], .8 + b * .4) })
    sow(q0(this.q, .74), this.q.lite ? 12 : 26, (x, z, a, b, k) => { if (this.mask(x, z, 0) > 60 || this.mask(x, z, 1) > 70 || this.mask(x, z, 2) > 100 || this.w.waterAt(x, z) !== null || this.w.waterAt(x + 1, z + 1) !== null || this.bare(x, z) || this.a.inside?.(x, z)) return; const e = .6, sl = Math.abs(this.w.heightAt(x + e, z) - this.w.heightAt(x - e, z)) + Math.abs(this.w.heightAt(x, z + e) - this.w.heightAt(x, z - e)); if (sl > 3) return; const tall = hash(Math.floor(x / 5), Math.floor(z / 5)); put(x, z, .7 + a * .6, k * (.16 + a * .22 + (tall > .72 ? .4 * b : 0)), b * 6, T, .75 + b * .5) })
    this.mesh.count = n; this.mesh.instanceMatrix.needsUpdate = true; if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true
  }
}
const q0 = (q: QualityProfile, st: number) => q.lite ? st * 1.7 : st
function blades(): THREE.Texture {
  const c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d')!; for (let i = 0; i < 58; i++) { const a = hash(i, 1), b = hash(i, 2), x = 20 + a * 216, h = 110 + hash(i, 3) * 140, l = (b - .5) * 110, v = 150 + hash(i, 4) * 105; g.fillStyle = `rgb(${v},${v},${v * .94})`; g.beginPath(); g.moveTo(x - 4, 256); g.quadraticCurveTo(x - 3 + l * .15, 256 - h * .6, x + l, 256 - h); g.quadraticCurveTo(x + 4 + l * .25, 256 - h * .55, x + 5, 256); g.fill() }
  const d = g.getImageData(0, 0, 256, 256); for (let i = 0; i < d.data.length; i += 4) if (d.data[i + 3] < 100) { d.data[i] = d.data[i + 1] = d.data[i + 2] = 190 } const t = new THREE.DataTexture(new Uint8Array(d.data.buffer), 256, 256); t.colorSpace = THREE.SRGBColorSpace; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.anisotropy = 4; t.needsUpdate = true; return t
}
