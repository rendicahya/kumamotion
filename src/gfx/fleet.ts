// Instanced vehicles: packed car models plus hand-built bus and trams, wheels, lamps, damage and paint in one material.
import * as THREE from 'three'
import { fetchBin, loadArray } from '../core/assets'
import type { QualityProfile } from '../core/settings'
import vehMeta from '../data/veh.json'
import { SIGN, type Rect } from '../world/buildings'
import { busBody, jrCar, kumaBody, lightbar, railCar, taxiLamp, tramClassic, tramModern, type RawMesh } from './coach'
import { SEATS, cockpit, dialAt, needle, steering, wheelAt } from './cockpit'
import { WHEELS, carWheel, wireWheel } from './wheels'
import { stdMat } from './shared'
type Ref = [number, number]
interface Head { models: Record<string, { wheels: Record<string, [number, number, number, number]>; dims: [number, number, number]; /** a stand that folds: height and place of its hinge, angle */ stand?: [number, number, number]; parts: Record<string, { nv: number; p: Ref; n: Ref; u: Ref; c: Ref; r: Ref; i: Ref[] }> }> }
export type ModelName = 'keitruck' | 'hatch' | 'suv' | 'truck' | 'sedan86' | 'keivan' | 'keicar' | 'sedan10' | 'mzsedan' | 'mark2' | 'ae86' | 'crown' | 'moto' | 'bicycle' | 'bus' | 'tramA' | 'tramB' | 'rail' | 'jr' | 'busE' | 'busN' | 'lightbar' | 'taxiLamp'
export interface ModelInfo { w: number; h: number; L: number; wheels: { x: number; y: number; z: number; r: number; front: boolean }[]; wheelBase: number; a: number; b: number }
export interface VehVisual { model: ModelName; pos: THREE.Vector3; quat: THREE.Quaternion; a: THREE.Color; b: THREE.Color; brake: number; head: number; ind: number; siren: number; dmg: number; steer: number; spin: number; sus?: number[]; seed: number; /** standing for good: snow gathers on it */ still?: boolean; /** its stand: 1 down, 0 folded up */ stand?: number }
interface Batch { mesh: THREE.InstancedMesh; ia: THREE.InstancedBufferAttribute; ib: THREE.InstancedBufferAttribute; is: THREE.InstancedBufferAttribute; n: number }
interface Model extends ModelInfo { lods: Batch[]; wheel: Batch[]; stand?: { b: Batch[]; y: number; z: number; up: number } }
const uvR = (r: Rect) => [r[0] / SIGN.w, r[1] / SIGN.h, (r[0] + r[2]) / SIGN.w, (r[1] + r[3]) / SIGN.h]
const geo = (r: RawMesh) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(r.p), 3)); g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(r.n), 3)); g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(r.u), 2)); g.setAttribute('aC', new THREE.BufferAttribute(Uint8Array.from(r.c), 3, true)); g.setAttribute('aR', new THREE.BufferAttribute(Uint8Array.from(r.r), 2)); g.setIndex(r.i); return g }
export class Fleet {
  readonly group = new THREE.Group(); readonly m = {} as Record<ModelName, Model>; private mat: THREE.MeshStandardMaterial; private fr = new THREE.Frustum(); private pm = new THREE.Matrix4(); private cam = new THREE.Vector3(); private s = new THREE.Sphere(); private M = new THREE.Matrix4(); private W = new THREE.Matrix4(); private Q = new THREE.Quaternion(); private Q2 = new THREE.Quaternion(); private V = new THREE.Vector3(); private one = new THREE.Vector3(1, 1, 1); private X = new THREE.Vector3(1, 0, 0); private Y = new THREE.Vector3(0, 1, 0)
  constructor(buf: ArrayBuffer, tex: THREE.Texture, sign: THREE.Texture, private q: QualityProfile) {
    this.group.name = 'fleet'
    this.mat = stdMat({ roughness: .5, metalness: 0, envMapIntensity: 1.1 }, {
      key: 'fleet', wet: .5, uniforms: { tV: { value: tex }, tSg: { value: sign } },
      vPars: 'attribute vec3 aC; attribute vec2 aR; attribute vec4 iA,iB,iS; varying vec4 vA,vB,vS; varying vec3 vC,vLP; varying vec2 vU; flat varying vec2 vR;',
      vBegin: `vA=iA; vB=iB; vS=iS; vC=aC; vLP=position; vU=uv; vR=aR; if(iS.z>.01){ vec3 q=position*3.1+iS.w*17.; vec3 d=vec3(sin(q.y*2.+q.z*1.7),sin(q.x*1.9+q.z),sin(q.x*2.3+q.y*1.3)); float e=smoothstep(.35,1.6,abs(position.z)); transformed+=d*iS.z*.11*e; transformed.z-=sign(position.z)*iS.z*.16*e*(.5+.5*sin(q.x*1.3)); }`,
      fPars: `varying vec4 vA,vB,vS; varying vec3 vC,vLP; varying vec2 vU; flat varying vec2 vR; uniform sampler2DArray tV; uniform sampler2D tSg; int R; float gR,gM; vec3 gE;`,
      color: /* glsl */`R=int(vR.x+.5); gR=.55; gM=0.; gE=vec3(0.); { vec3 vc=pow(vC,vec3(2.2)),t=vec3(1.); if(R==6) t=texture2D(tSg,vU).rgb; else if(vR.y>.5) t=texture(tV,vec3(vU,floor(vR.y+.5))).rgb; vec3 c=t*vc;
 if(R==1){ c*=vA.rgb; gR=.26; gM=.18; } if(R==2){ c*=vB.rgb; gR=.28; gM=.18; } if(R==3){ c=vec3(.012,.015,.017); gR=.04; gM=.0; } if(R==5){ c=vec3(.62); gR=.2; gM=.95; }
 if(R==4){ gR=.15; float fr=step(0.,vLP.z); vec3 hd=vec3(1.,.95,.82)*(vB.w*3.6), rr=vec3(1.,.03,.015)*(vA.w*2.6+min(vB.w,1.)*.5); float side=vS.x*sign(vLP.x); float bl=step(.5,fract(uTime*1.45))*step(.5,max(side,step(1.5,abs(vS.x)))); vec3 am=vec3(1.9,.75,.04)*bl; gE=mix(rr*(c*.6+.25),hd*(c*.7+.2),fr); gE=mix(gE,am,bl*step(.25,abs(vLP.x))*.8); if(vS.y>.5){ float s=step(.5,fract(uTime*2.6+step(0.,vLP.x)*.5)); gE=vS.y>1.5?vec3(1.2,1.05,.7)*(.35+uNight):vec3(5.,.12,.06)*s; } }
 if(R==6){ gE=t*(.35+.9*uNight); gR=.3; } if(R==7){ float n=vn(vLP.zy*vec2(2.2,3.))*.5+.5; c=vec3(.018,.021,.024); gR=.05; gE=vec3(1.,.93,.8)*(uNight*.55*n+.012); }
 if(R==8) gR=.82; if(R==9){ gR=.6; gE=c*(.2+.55*uNight); }
 if(R<3){ float dt=smoothstep(.55,.1,vLP.y)*.35+max(vS.z,0.)*.35*vn(vLP.xz*4.+vLP.y*3.); c=mix(c,vec3(.12,.105,.09),dt*step(.5,vR.x)); gR=mix(gR,.8,dt); } diffuseColor.rgb=c; snowP=vLP.xz+vS.w*40.; snowK=vS.z<-.5?smoothstep(.55,.8,vLP.y):R==3||R==4||R>5?0.:.6*smoothstep(1.1,1.3,vLP.y); }`,
      rough: 'roughnessFactor=gR;', normal: 'metalnessFactor=gM;', emissive: 'totalEmissiveRadiance+=gE;', ao: /* glsl */`
#ifdef PROBE
 { vec3 V=normalize(vWP-cameraPosition), Nw=normalize(vWN), rv=reflect(V,Nw); float nv=max(dot(-V,Nw),0.), F=.04+.96*pow(1.-nv,5.); vec4 e=street(rv,.03), a=street(Nw,.95); reflectedLight.indirectDiffuse+=diffuseColor.rgb*a.rgb*a.a*uNight*.9;
 if(R==1||R==2){ float cl=smoothstep(.75,.35,gR); vec3 fl=street(rv,.4).rgb*mix(vec3(.05),diffuseColor.rgb,.75)*.3; reflectedLight.indirectSpecular=mix(reflectedLight.indirectSpecular,(e.rgb*F+fl)*cl,e.a); } // clear coat over the paint
 else if(R==3||R==7) reflectedLight.indirectSpecular=mix(reflectedLight.indirectSpecular,e.rgb*(.05+.95*pow(1.-nv,4.)),e.a);
 else if(R==5) reflectedLight.indirectSpecular=mix(reflectedLight.indirectSpecular,street(rv,.18).rgb*.62,e.a); }
#else
 { vec3 Nw=normalize(vWN); float rim=pow(1.-max(dot(normalize(cameraPosition-vWP),Nw),0.),3.); reflectedLight.indirectSpecular+=envS.rgb*(.012+.2*rim)*uNight; } // a glint of the street lamps
#endif`,
    })
    const raw = (...l: RawMesh[]) => l.map(geo), turned = (n: string, r: number) => raw(carWheel(r, WHEELS[n]), carWheel(r, WHEELS[n], true))
    const hl = new DataView(buf).getUint32(0, true), H = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, hl))) as Head, base = 4 + hl
    for (const [name, m] of Object.entries(H.models)) {
      const geo = (pn: string) => { const a = m.parts[pn], P = new Int16Array(buf, base + a.p[0], a.p[1]), g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(Float32Array.from(P, v => v / 1e4), 3)); g.setAttribute('normal', new THREE.BufferAttribute(new Int8Array(buf, base + a.n[0], a.n[1]), 3, true)); g.setAttribute('uv', new THREE.BufferAttribute(Float32Array.from(new Int16Array(buf, base + a.u[0], a.u[1]), v => v / 4096), 2)); g.setAttribute('aC', new THREE.BufferAttribute(new Uint8Array(buf, base + a.c[0], a.c[1]), 3, true)); g.setAttribute('aR', new THREE.BufferAttribute(new Uint8Array(buf, base + a.r[0], a.r[1]), 2)); return a.i.map(r => { const k = new THREE.BufferGeometry(); for (const n in g.attributes) k.setAttribute(n, g.attributes[n]); k.setIndex(new THREE.BufferAttribute(new Uint16Array(buf, base + r[0], r[1]), 1)); return k }) }
      this.add(name as ModelName, m.dims, Object.entries(m.wheels).map(([k, w]) => ({ x: w[0], y: w[1], z: w[2], r: w[3], front: k[0] === 'F' })), geo('body'), name in WHEELS ? turned(name, Object.values(m.wheels)[0][3]) : [geo('wheel')[0], ...raw(name === 'moto' ? wireWheel(.323, .042, .262, .075, 20) : wireWheel(.36, .019, .306, .022, 18))])
      if (m.stand) { const [y, z, up] = m.stand; this.m[name as ModelName].stand = { b: geo('stand').map((g, i) => this.batch(g, 40, !i)), y, z, up } }
    }
    const N = SIGN.name, one = (r: RawMesh) => { const [g] = raw(r); return [g, g, g] }, bw = [[1.12, 3.05], [-1.12, 3.05], [1.12, -2.55], [-1.12, -2.55]].map(([x, z]) => ({ x, y: .49, z, r: .49, front: z > 0 }))
    this.add('bus', [2.48, 3.1, 10.5], bw, one(busBody({ front: uvR(N.busdest), side: uvR(N.busdest), rear: uvR(N.busdest) })), turned('bus', .49))
    for (const [n, k] of [['busE', 'far'], ['busN', 'near']] as const) this.add(n, [2.48, 3.1, 10.5], bw, one(kumaBody(k)), turned('bus', .49))
    this.add('tramA', [2.32, 3.3, 12.4], [], one(tramClassic({ front: uvR(N.dest1), ad: uvR(SIGN.fascia[5]), no: uvR(N.dest2) })), []); this.add('tramB', [2.36, 3.3, 9.3], [], one(tramModern({ front: uvR(N.dest2) })), [])
    this.add('rail', [2.6, 3.6, 16], [], one(railCar({ front: uvR(N['to北熊本']) })), []); this.add('jr', [2.8, 3.7, 20], [], one(jrCar({ front: uvR(N.jr0) })), [])
    this.add('lightbar', [1.2, .15, .35], [], one(lightbar()), []); this.add('taxiLamp', [.5, .2, .2], [], one(taxiLamp()), [])
  }
  static async load(sign: THREE.Texture, q: QualityProfile): Promise<Fleet> { const [b, t] = await Promise.all([fetchBin('data/vehicles.bin'), loadArray('tex/veh.webp', { w: vehMeta.size, h: vehMeta.size, layers: vehMeta.layers, cols: vehMeta.cols, srgb: true, aniso: 4, ...(q.lite ? { scale: .5, half: true } : {}) })]); return new Fleet(b, t, sign, q) }
  private batch(g: THREE.BufferGeometry, cap: number, cast: boolean): Batch { const k = new THREE.BufferGeometry(); for (const n in g.attributes) k.setAttribute(n, g.attributes[n]); k.index = g.index; const mk = (n: string) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4); a.setUsage(THREE.DynamicDrawUsage); k.setAttribute(n, a); return a }, ia = mk('iA'), ib = mk('iB'), is = mk('iS'), mesh = new THREE.InstancedMesh(k, this.mat, cap); mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage); mesh.frustumCulled = false; mesh.castShadow = cast; mesh.receiveShadow = true; mesh.count = 0; mesh.visible = false; this.group.add(mesh); return { mesh, ia, ib, is, n: 0 } }
  private add(name: ModelName, d: [number, number, number], wheels: ModelInfo['wheels'], body: THREE.BufferGeometry[], wheel: THREE.BufferGeometry[]) {
    const f = wheels.find(w => w.front), r = wheels.find(w => !w.front), a = f?.z ?? d[2] * .33, b = -(r?.z ?? -d[2] * .33), many = name === 'bicycle'
    this.m[name] = { w: d[0], h: d[1], L: d[2], wheels, a, b, wheelBase: a + b, lods: body.map((g, i) => this.batch(g, (i === 2 ? 120 : 40) * (many ? 2.5 : 1), i < 2)), wheel: wheel.length ? [this.batch(wheel[0], 160, true), this.batch(wheel[1], many ? 560 : 320, false)] : [] }
  }
  private cabs: Partial<Record<ModelName, Batch>> = {}; private parts: Batch[] = []
  /** The car one sits in: in place of its body the bonnet, dashboard and window frames around the driver, with a wheel that turns and a speedometer. */
  inside(v: VehVisual, kmh: number) {
    const s = SEATS[v.model]; if (!s) { this.push(v); return } if (!this.parts.length) this.parts = [steering(), needle()].map(r => this.batch(geo(r), 1, false)); const B = this.cabs[v.model] ??= this.batch(geo(cockpit(s)), 1, true), o = { ...v, dmg: 0, still: false }, rake = s.rake ?? .42, t = Math.max(-2.4, Math.min(2.4, v.steer * 6)); this.M.compose(v.pos, v.quat, this.one); this.put(B, this.M, o)
    this.V.set(...wheelAt(s)); this.Q.setFromAxisAngle(this.Y, Math.PI / 2).multiply(this.Q2.setFromAxisAngle(this.V2.set(0, 0, 1), rake)).multiply(this.Q2.setFromAxisAngle(this.X, t)); this.W.compose(this.V, this.Q, this.one).premultiply(this.M); this.put(this.parts[0], this.W, o)
    this.V.set(...dialAt(s)); this.Q.setFromAxisAngle(this.V2.set(0, 0, 1), -Math.PI * .75 + Math.min(1, kmh / 180) * Math.PI * 1.5); this.W.compose(this.V, this.Q, this.one).premultiply(this.M); this.put(this.parts[1], this.W, o)
  }
  private V2 = new THREE.Vector3(); private M2 = new THREE.Matrix4()
  private own() { return [...Object.values(this.cabs), ...this.parts] }
  begin(cam: THREE.Camera) { for (const b of this.own()) b.n = 0; this.cam.copy(cam.position); this.fr.setFromProjectionMatrix(this.pm.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse)); for (const k in this.m) { const m = this.m[k as ModelName]; for (const l of m.lods) l.n = 0; for (const l of m.wheel) l.n = 0; for (const l of m.stand?.b ?? []) l.n = 0 } }
  private put(B: Batch, M: THREE.Matrix4, v: VehVisual, rim = false) { if (B.n >= B.mesh.instanceMatrix.count) return; const i = B.n++; B.mesh.setMatrixAt(i, M); const a = B.ia.array as Float32Array, b = B.ib.array as Float32Array, s = B.is.array as Float32Array, o = i * 4; a[o] = v.a.r; a[o + 1] = v.a.g; a[o + 2] = v.a.b; a[o + 3] = v.brake; b[o] = v.b.r; b[o + 1] = v.b.g; b[o + 2] = v.b.b; b[o + 3] = v.head; if (rim) { a[o] = a[o + 1] = a[o + 2] = .56; b[o] = b[o + 1] = b[o + 2] = .56 } s[o] = v.ind; s[o + 1] = v.siren; s[o + 2] = v.still && !v.dmg ? -1 : v.dmg; s[o + 3] = v.seed }
  push(v: VehVisual, extra?: { model: 'lightbar' | 'taxiLamp'; y: number; z: number }) {
    const m = this.m[v.model], d = v.pos.distanceTo(this.cam); this.s.center.copy(v.pos); this.s.radius = m.L * .6 + (d < 60 ? 10 : 2); if (d > 420 || !this.fr.intersectsSphere(this.s)) return
    const k = this.q.lodK, l = d < 26 * k ? 0 : d < 75 * k ? 1 : 2; this.M.compose(v.pos, v.quat, this.one); this.put(m.lods[l], this.M, v)
    if (m.stand && l < 2) { const s = m.stand; this.W.compose(this.V.set(0, s.y, s.z), this.Q.setFromAxisAngle(this.X, s.up * (1 - (v.stand ?? 1))), this.one).multiply(this.M2.makeTranslation(0, -s.y, -s.z)).premultiply(this.M); this.put(s.b[l], this.W, v) }
    if (m.wheel.length && d < 170 * k) m.wheels.forEach((w, i) => { this.Q.setFromAxisAngle(this.Y, w.front ? v.steer : 0).multiply(this.Q2.setFromAxisAngle(this.X, v.spin / w.r)); if (w.x < -.01) this.Q.multiply(this.Q2.setFromAxisAngle(this.Y, Math.PI)); this.V.set(w.x, w.y + (v.sus?.[i] ?? 0), w.z); this.W.compose(this.V, this.Q, this.one).premultiply(this.M); this.put(m.wheel[l ? 1 : 0], this.W, v, true) })
    if (extra && d < 220) { this.V.set(0, extra.y, extra.z); this.W.makeTranslation(this.V.x, this.V.y, this.V.z).premultiply(this.M); const s = v.siren; if (extra.model === 'taxiLamp') v.siren = 2; this.put(this.m[extra.model].lods[l], this.W, v); v.siren = s }
  }
  end() { const f = (B: Batch) => { B.mesh.visible = B.n > 0; B.mesh.count = B.n; if (!B.n) return; for (const a of [B.mesh.instanceMatrix, B.ia, B.ib, B.is]) { a.clearUpdateRanges(); a.addUpdateRange(0, B.n * a.itemSize); a.needsUpdate = true } }; for (const k in this.m) { const m = this.m[k as ModelName]; m.lods.forEach(f); m.wheel.forEach(f); m.stand?.b.forEach(f) } this.own().forEach(f) }
}
