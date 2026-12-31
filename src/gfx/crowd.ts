// GPU-instanced skinned characters: every avatar × clip frame is baked into one bone-matrix texture, so player, pedestrians and police share one path.
import * as THREE from 'three'
import { fetchBin, loadArray } from '../core/assets'
import type { QualityProfile } from '../core/settings'
import { stdMat } from './shared'
type Ref = [number, number]
interface Head { bones: number; par: number[]; refH: number; layers: number; cols: number; clips: { name: string; n: number; fps: number; speed: number; loop: boolean; up?: number; air?: number; mate?: number[]; q: Ref; r: Ref }[]; avatars: { name: string; h: number; nv: number; rest: Ref; p: Ref; n: Ref; u: Ref; l: Ref; bi: Ref; bw: Ref; i: Ref[] }[] }
export interface Clip { id: number; name: string; n: number; fps: number; speed: number; loop: boolean; start: number; dur: number; /** jumps: seconds until the feet leave the ground, seconds in the air */ up: number; air: number; /** where in the run and sprint loops the legs match the start (or end) of this clip, 0..1 */ mate: number[] }
export const HAND_R = 13, HAND_L = 9, HEAD = 5
/** Where the hips of whoever rides a motorcycle are, above the ground and behind its middle. */
export const RIDE_Y = .83, RIDE_Z = -.18
const COLS = 4
/** Length of the 'drink' clip in seconds, and how far the can is raised to the mouth at a moment of it, 0..1: a sip and then a longer one. */
export const SIP = 4.7, sipAt = (t: number) => { const s = (a: number) => { const k = Math.min(1, Math.max(0, (t - a) / .42)); return k * k * (3 - 2 * k) }; return Math.max(s(.8) * (1 - s(1.65)), s(2.4) * (1 - s(3.65))) }
/** Playback state with a crossfade between two clips. */
export class Anim {
  t = 0; pt = 0; k = 1; fade = .18; rate = 1; prev: Clip
  constructor(public clip: Clip) { this.prev = clip; this.t = Math.random() * clip.dur }
  play(c: Clip, fade = .18, restart = false) { if (c === this.clip && !restart) return; this.prev = this.clip; this.pt = this.t; this.clip = c; this.k = fade > 0 ? 0 : 1; this.fade = fade; this.t = c.loop && this.prev.loop && this.prev.speed > 0 && c.speed > 0 ? this.pt / this.prev.dur * c.dur : 0 }
  update(dt: number) { this.t += dt * this.rate; this.pt += dt; if (this.k < 1) this.k = Math.min(1, this.k + dt / this.fade) }
  get done() { return !this.clip.loop && this.t >= this.clip.dur - .02 }
}
const frame = (c: Clip, t: number, o: Float32Array, i: number) => { let f = t * c.fps; if (c.loop) { f %= c.n; if (f < 0) f += c.n } else f = Math.min(Math.max(f, 0), c.n - 1); const a = Math.floor(f), b = c.loop ? (a + 1) % c.n : Math.min(a + 1, c.n - 1); o[i] = c.start + a; o[i + 1] = c.start + b; o[i + 2] = f - a }
const FR = new Float32Array(3)
interface Batch { mesh: THREE.Mesh; geo: THREE.InstancedBufferGeometry; pos: Float32Array; quat: Float32Array; fa: Float32Array; fb: Float32Array; tint: Float32Array; n: number; cap: number; attrs: THREE.InstancedBufferAttribute[] }
const VPARS = /* glsl */`
attribute vec4 iPos,iQuat,iFA,iTint; attribute vec3 iFB; attribute vec4 aBi,aBw; uniform highp sampler2D tBone; uniform float uRows,uAv;
mat4 bm(float b,float f){ float av=mod(uAv,4.),row=floor(uAv/4.)*uRows+f; int x=int(av)*NB3+int(b)*3,y=int(row); vec4 a=texelFetch(tBone,ivec2(x,y),0),c=texelFetch(tBone,ivec2(x+1,y),0),d=texelFetch(tBone,ivec2(x+2,y),0); return mat4(a.x,c.x,d.x,0.,a.y,c.y,d.y,0.,a.z,c.z,d.z,0.,a.w,c.w,d.w,1.); }
mat4 skinF(vec3 f){ mat4 m=mat4(0.); for(int i=0;i<4;i++){ float w=aBw[i]; if(w<.004) continue; mat4 a=bm(aBi[i],f.x); if(f.z>.01) a=a*(1.-f.z)+bm(aBi[i],f.y)*f.z; m+=a*w; } return m; }
vec3 qrot(vec4 q,vec3 v){ return v+2.*cross(q.xyz,cross(q.xyz,v)+q.w*v); }`
export class Crowd {
  readonly group = new THREE.Group(); readonly clips: Record<string, Clip> = {}; readonly names: string[]; readonly heights: number[]
  private b: Batch[][] = []; private umb: Batch[] = []; private lid: Batch[] = []; private fr = new THREE.Frustum(); private pm = new THREE.Matrix4(); private cam = new THREE.Vector3(); private sp = new THREE.Sphere(new THREE.Vector3(), 2.5)
  private rest: THREE.Matrix4[][] = []; private rot: Int16Array[] = []; private root: Float32Array[] = []; private hd: Head; private off: THREE.Vector3[][] = []
  constructor(buf: ArrayBuffer, tex: THREE.Texture, private q: QualityProfile) {
    const hl = new DataView(buf).getUint32(0, true), H = this.hd = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, hl))) as Head, base = 4 + hl, NB = H.bones; this.names = H.avatars.map(a => a.name); this.heights = H.avatars.map(a => a.h); this.group.name = 'crowd'
    const own: { q: Int16Array; r: Float32Array }[] = []; for (const [n, from, st] of [['floor', 'sit', 'idle'], ['floorF', 'sitF', 'idleF']]) { const c = H.clips.find(k => k.name === from)!, e = H.clips.find(k => k.name === st)!, m = Math.floor(c.n / 3), sq = new Int16Array(buf, base + c.q[0], c.q[1]), eq = new Int16Array(buf, base + e.q[0], e.q[1]), sr = new Float32Array(buf, base + c.r[0], c.r[1]), q = new Int16Array(m * NB * 4), r = new Float32Array(m * 3)
      for (let f = 0; f < m; f++) { q.set(sq.subarray(f * 3 * NB * 4, (f * 3 + 1) * NB * 4), f * NB * 4); for (const b of [15, 16, 17, 19, 20, 21]) q.set(eq.subarray(b * 4, b * 4 + 4), (f * NB + b) * 4); r.set([sr[f * 9], sr[f * 9 + 1] - .4, sr[f * 9 + 2]], f * 3) } H.clips.push({ ...c, name: n, n: m, fps: c.fps / 3 }); own[H.clips.length - 1] = { q, r } } // on a picnic sheet: the bench pose on the ground, legs stretched out
    own[H.clips.length] = this.drink(buf, base); own[H.clips.findIndex(c => c.name === 'ride')] = this.grips(buf, base)
    let F = 0; H.clips.forEach((c, id) => { this.clips[c.name] = { id, name: c.name, n: c.n, fps: c.fps, speed: c.speed, loop: c.loop, start: F, dur: c.n / c.fps, up: c.up ?? 0, air: c.air ?? 0, mate: c.mate ?? [] }; F += c.n; this.rot.push(own[id]?.q ?? new Int16Array(buf, base + c.q[0], c.q[1])); this.root.push(own[id]?.r ?? new Float32Array(buf, base + c.r[0], c.r[1])) })
    // --- bake bone matrices (3×4, half float)
    const W = NB * 3 * COLS, rows = F * Math.ceil(H.avatars.length / COLS), data = new Uint16Array(W * rows * 4), M = new THREE.Matrix4(), one = new THREE.Vector3(1, 1, 1), hf = THREE.DataUtils.toHalfFloat, wq = new Float64Array(NB * 4), wp = new Float64Array(NB * 3)
    H.avatars.forEach((a, ai) => {
      const R = new Float32Array(buf, base + a.rest[0], a.rest[1]), rm = Array.from({ length: NB }, (_, i) => new THREE.Matrix4().compose(new THREE.Vector3(R[i * 7 + 4], R[i * 7 + 5], R[i * 7 + 6]), new THREE.Quaternion(R[i * 7], R[i * 7 + 1], R[i * 7 + 2], R[i * 7 + 3]), one)), inv = rm.map(m => m.clone().invert()); this.rest.push(rm)
      const off = rm.map((m, i) => i ? new THREE.Vector3().setFromMatrixPosition(m).applyMatrix4(inv[H.par[i]]) : new THREE.Vector3()), sc = R[5] / H.refH, x0 = (ai % COLS) * NB * 3, y0 = Math.floor(ai / COLS) * F; this.off.push(off)
      H.clips.forEach((c, ci) => { const q = this.rot[ci], r = this.root[ci], st = this.clips[c.name].start
        for (let f = 0; f < c.n; f++) for (let i = 0; i < NB; i++) { this.fk(q, r, f, i, off, sc, wq, wp); const x = wq[i * 4], y = wq[i * 4 + 1], z = wq[i * 4 + 2], w = wq[i * 4 + 3], e = inv[i].elements, m = M.elements
          const r00 = 1 - 2 * (y * y + z * z), r01 = 2 * (x * y - z * w), r02 = 2 * (x * z + y * w), r10 = 2 * (x * y + z * w), r11 = 1 - 2 * (x * x + z * z), r12 = 2 * (y * z - x * w), r20 = 2 * (x * z - y * w), r21 = 2 * (y * z + x * w), r22 = 1 - 2 * (x * x + y * y)
          for (let k = 0; k < 4; k++) { const a0 = e[k * 4], a1 = e[k * 4 + 1], a2 = e[k * 4 + 2], t = k === 3 ? 1 : 0; m[k * 4] = r00 * a0 + r01 * a1 + r02 * a2 + t * wp[i * 3]; m[k * 4 + 1] = r10 * a0 + r11 * a1 + r12 * a2 + t * wp[i * 3 + 1]; m[k * 4 + 2] = r20 * a0 + r21 * a1 + r22 * a2 + t * wp[i * 3 + 2] }
          const o = ((y0 + st + f) * W + x0 + i * 3) * 4; for (let k = 0; k < 4; k++) { data[o + k] = hf(m[k * 4]); data[o + 4 + k] = hf(m[k * 4 + 1]); data[o + 8 + k] = hf(m[k * 4 + 2]) } } }) })
    const bt = new THREE.DataTexture(data, W, rows, THREE.RGBAFormat, THREE.HalfFloatType); bt.needsUpdate = true; bt.onUpdate = () => { (bt.image as { data: Uint16Array | null }).data = null }
    const defs = { NB3: String(NB * 3) }, uni = (av: number) => ({ tBone: { value: bt }, uRows: { value: F }, uAv: { value: av }, tAv: { value: tex } })
    const sk = 'mat4 sm=skinF(iFA.xyz); if(iFA.w>.01) sm=sm*(1.-iFA.w)+skinF(iFB)*iFA.w;'
    const mat = (av: number, umb = false) => { const m = stdMat({ roughness: .82, side: THREE.DoubleSide, envMapIntensity: .9 }, { key: umb ? 'umb' : 'avatar', wet: .35, snow: umb ? .7 : 0, uniforms: uni(av), vPars: VPARS + '\nattribute vec4 aLy; varying vec4 vTn; varying vec4 vLy;', vNormal: `${sk} objectNormal=qrot(iQuat,normalize(mat3(sm)*objectNormal));`, vBegin: 'transformed=qrot(iQuat,(sm*vec4(position,1.)).xyz*iPos.w)+iPos.xyz; vTn=iTint; vLy=vec4(uv,aLy.xy);',
      fPars: 'varying vec4 vTn; varying vec4 vLy; uniform sampler2DArray tAv;',
      color: umb ? 'diffuseColor.rgb=vTn.rgb; if(vLy.w>.5) diffuseColor.rgb=vec3(.05); snowK=gl_FrontFacing?1.:0.; snowP=vTn.xy*50.+vWP.y*3.;' : /* glsl */`{ vec4 t=texture(tAv,vec3(vLy.xy,floor(vLy.z+.5))); if(vLy.w>1.5&&t.a<.38) discard; vec3 c=t.rgb; if(vLy.w<.5){ float sk=smoothstep(1.12,1.32,c.r/max(c.g,.002))*smoothstep(.94,1.1,c.g/max(c.b,.002))*smoothstep(.004,.016,c.r)*smoothstep(16.,11.,c.r/max(c.b,.0008)); float an=vTn.x,cs=cos(an),sn=sin(an); vec3 kx=vec3(.57735); vec3 h=c*cs+cross(kx,c)*sn+kx*dot(kx,c)*(1.-cs); h=max(h,0.); h=mix(vec3(dot(h,vec3(.3,.59,.11))),h,.46); c=mix(h*vTn.y,c,sk); } diffuseColor.rgb=c*1.06; }`,
      emissive: 'if(vTn.w>.5) totalEmissiveRadiance+=vec3(.35,.05,.03);', ao: /* glsl */`
#ifdef PROBE
 { vec3 V=normalize(vWP-cameraPosition), Nw=normalize(vWN)*(gl_FrontFacing?1.:-1.); vec4 a=street(Nw,.95); float rim=pow(1.-max(dot(-V,Nw),0.),3.); reflectedLight.indirectDiffuse+=(diffuseColor.rgb*(1.+rim)+vec3(.022)*rim)*a.rgb*a.a*uNight; } // shop windows light up whoever walks past
#endif` }); m.defines = { ...m.defines, ...defs }; return m }
    const dep = (av: number) => { const m = new THREE.MeshDepthMaterial({ side: THREE.DoubleSide }); m.defines = { ...defs }; m.onBeforeCompile = s => { Object.assign(s.uniforms, uni(av)); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\n' + VPARS).replace('#include <begin_vertex>', `${sk} vec3 transformed=qrot(iQuat,(sm*vec4(position,1.)).xyz*iPos.w)+iPos.xyz;`) }; m.customProgramCacheKey = () => 'avdep'; return m }
    const batch = (g: THREE.BufferGeometry, cap: number, m: THREE.Material, d: THREE.Material | null): Batch => { const geo = new THREE.InstancedBufferGeometry(); geo.index = g.index; for (const k in g.attributes) geo.setAttribute(k, g.attributes[k]); const mk = (n: string, s: number) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(cap * s), s); a.setUsage(THREE.DynamicDrawUsage); geo.setAttribute(n, a); return a }; const attrs = [mk('iPos', 4), mk('iQuat', 4), mk('iFA', 4), mk('iFB', 3), mk('iTint', 4)]; geo.instanceCount = 0; const mesh = new THREE.Mesh(geo, m); mesh.frustumCulled = false; mesh.receiveShadow = true; mesh.castShadow = !!d; if (d) mesh.customDepthMaterial = d; mesh.visible = false; this.group.add(mesh); const f = attrs.map(a => a.array as Float32Array); return { mesh, geo, pos: f[0], quat: f[1], fa: f[2], fb: f[3], tint: f[4], n: 0, cap, attrs } }
    const uq = this.clips.umb, ug = umbrella()
    H.avatars.forEach((a, ai) => { const g = new THREE.BufferGeometry(), P = new Int16Array(buf, base + a.p[0], a.p[1]); g.setAttribute('position', new THREE.BufferAttribute(Float32Array.from(P, v => v / 1e4), 3)); g.setAttribute('normal', new THREE.BufferAttribute(new Int8Array(buf, base + a.n[0], a.n[1]), 4, true)); g.setAttribute('uv', new THREE.BufferAttribute(new Uint16Array(buf, base + a.u[0], a.u[1]), 2, true)); g.setAttribute('aLy', new THREE.BufferAttribute(new Uint8Array(buf, base + a.l[0], a.l[1]), 4)); g.setAttribute('aBi', new THREE.BufferAttribute(new Uint8Array(buf, base + a.bi[0], a.bi[1]), 4)); g.setAttribute('aBw', new THREE.BufferAttribute(new Uint8Array(buf, base + a.bw[0], a.bw[1]), 4, true))
      const nrm = g.getAttribute('normal'), n3 = new Int8Array(a.nv * 3); for (let i = 0; i < a.nv; i++) for (let k = 0; k < 3; k++) n3[i * 3 + k] = (nrm.array as Int8Array)[i * 4 + k]; g.setAttribute('normal', new THREE.BufferAttribute(n3, 3, true)); const m = mat(ai), d = dep(ai)
      this.b.push(a.i.map((r, l) => { const gl = g.clone(); gl.setIndex(new THREE.BufferAttribute(new Uint16Array(buf, base + r[0], r[1]), 1)); return batch(gl, [24, 64, 128][l], m, l < 2 ? d : null) }))
      // umbrella: rigidly attached to the right hand, upright in the "umb" clip
      const hq = new THREE.Quaternion(), hp = new THREE.Vector3(); this.boneWorld(ai, uq, 0, HAND_R, hp, hq); const T = this.rest[ai][HAND_R].clone().multiply(new THREE.Matrix4().compose(hp, hq, one).invert()).multiply(new THREE.Matrix4().makeTranslation(hp.x, hp.y - .05, hp.z)), gu = ug.clone().applyMatrix4(T), nv = gu.getAttribute('position').count, bi = new Uint8Array(nv * 4), bw = new Uint8Array(nv * 4); for (let i = 0; i < nv; i++) { bi[i * 4] = HAND_R; bw[i * 4] = 255 } gu.setAttribute('aBi', new THREE.BufferAttribute(bi, 4)); gu.setAttribute('aBw', new THREE.BufferAttribute(bw, 4, true)); this.umb.push(batch(gu, 60, mat(ai, true), d))
      { const g = lid(), r = this.rest[ai][HEAD].elements, nv = g.getAttribute('position').count, bi = new Uint8Array(nv * 4), bw = new Uint8Array(nv * 4), m = mat(ai, true); g.translate(r[12], r[13], r[14]); for (let i = 0; i < nv; i++) { bi[i * 4] = HEAD; bw[i * 4] = 255 } g.setAttribute('aBi', new THREE.BufferAttribute(bi, 4)); g.setAttribute('aBw', new THREE.BufferAttribute(bw, 4, true)); m.roughness = .55; this.lid.push(batch(g, 12, m, d)) } })
  }
  /** Bones of the reference figure, and a way to bend an arm so that its wrist comes to a spot. */
  private limbs(buf: ArrayBuffer, base: number) {
    const H = this.hd, NB = H.bones, a = H.avatars.find(k => k.name === 'Male_Adult_12') ?? H.avatars[0], R = new Float32Array(buf, base + a.rest[0], a.rest[1]), V = () => new THREE.Vector3(), rp = (i: number) => V().fromArray(R, i * 7 + 4), rq = (i: number) => new THREE.Quaternion().fromArray(R, i * 7), off = Array.from({ length: NB }, (_, i) => i ? rp(i).sub(rp(H.par[i])).applyQuaternion(rq(H.par[i]).invert()) : V())
    const wq = new Float64Array(NB * 4), wp = new Float64Array(NB * 3), P = (i: number) => V().fromArray(wp, i * 3), Q = (i: number) => new THREE.Quaternion().fromArray(wq, i * 4), turn = (a: THREE.Vector3, b: THREE.Vector3) => new THREE.Quaternion().setFromUnitVectors(a.clone().normalize(), b.clone().normalize())
    return { P, Q, stand: (q: Int16Array, r: Float32Array, f: number) => { for (let i = 0; i <= HAND_R; i++) this.fk(q, r, f, i, off, R[5] / H.refH, wq, wp) }, put: (q: Int16Array, f: number, i: number, w: THREE.Quaternion, p: THREE.Quaternion) => p.clone().invert().multiply(w).normalize().toArray().forEach((v, k) => { q[(f * NB + i) * 4 + k] = Math.round(v * 32767) }),
      /** new directions of the upper and the lower arm; hand: bone of the wrist, pole: where the elbow points */ bend: (hand: number, T: THREE.Vector3, pole: THREE.Vector3): [THREE.Quaternion, THREE.Quaternion] => { const S = P(hand - 2), E = P(hand - 1), W = P(hand), A = E.distanceTo(S), B = W.distanceTo(E), d = T.clone().sub(S), D = Math.min(d.length(), A + B - .01); d.normalize(); const k = (A * A + D * D - B * B) / (2 * A * D); pole.addScaledVector(d, -pole.dot(d)).normalize(); const e = S.clone().addScaledVector(d, A * k).addScaledVector(pole, A * Math.sqrt(1 - k * k)), t1 = turn(E.clone().sub(S), e.clone().sub(S)), t2 = turn(W.clone().sub(E).applyQuaternion(t1), S.clone().addScaledVector(d, D).sub(e)); return [t1.clone().multiply(Q(hand - 2)), t2.multiply(t1).multiply(Q(hand - 1))] } }
  }
  /** The riding pose with both hands on the grips of the motorcycle, which are not at the same height and reach: its handlebar is turned a little. */
  private grips(buf: ArrayBuffer, base: number): { q: Int16Array; r: Float32Array } {
    const H = this.hd, c = H.clips.find(k => k.name === 'ride')!, q = new Int16Array(buf, base + c.q[0], c.q[1]).slice(), r = new Float32Array(buf, base + c.r[0], c.r[1]).slice(), L = this.limbs(buf, base), a = H.avatars.find(k => k.name === 'Male_Adult_12') ?? H.avatars[0], hip = r[1] * new Float32Array(buf, base + a.rest[0], a.rest[1])[5] / H.refH
    for (let f = 0; f < c.n; f++) { L.stand(q, r, f); for (const [hand, x, y, z] of [[HAND_L, .35, 1.09, .06], [HAND_R, -.365, 1.095, .23]]) { const [u, l] = L.bend(hand, new THREE.Vector3(x, y - RIDE_Y + hip, z - RIDE_Z), new THREE.Vector3(Math.sign(x) * .8, -1, -.3)), h = L.Q(hand); L.put(q, f, hand - 2, u, L.Q(hand - 3)); L.put(q, f, hand - 1, l, u); L.put(q, f, hand, new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), .5).multiply(h), l) } } return { q, r }
  }
  /** Drinking from a can: the idle clip with the right arm bent, the hand going up to the mouth. */
  private drink(buf: ArrayBuffer, base: number): { q: Int16Array; r: Float32Array } {
    const H = this.hd, NB = H.bones, c = H.clips.find(k => k.name === 'idle')!, L = this.limbs(buf, base), n = Math.ceil(SIP * c.fps) + 1, sq = new Int16Array(buf, base + c.q[0], c.q[1]), sr = new Float32Array(buf, base + c.r[0], c.r[1]), q = new Int16Array(n * NB * 4), r = new Float32Array(n * 3), V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z)
    for (let f = 0; f < n; f++) {
      const g = f % c.n; q.set(sq.subarray(g * NB * 4, (g + 1) * NB * 4), f * NB * 4); r.set(sr.subarray(g * 3, g * 3 + 3), f * 3); L.stand(q, r, f); const up = sipAt(f / c.fps), S = L.P(HAND_R - 2), head = L.P(HEAD)
      const T = V(S.x + .07, S.y - .2, S.z + .27).lerp(V(head.x - .035, head.y - .065, head.z + .155), up), [u, l] = L.bend(HAND_R, T, V(-.45, -1, -.1)) // the elbow hangs down and a little out
      L.put(q, f, HAND_R - 2, u, L.Q(HAND_R - 3)); L.put(q, f, HAND_R - 1, l, u); L.put(q, f, HEAD, new THREE.Quaternion().setFromAxisAngle(V(1, 0, 0), -.2 * up).multiply(L.Q(HEAD)), L.Q(HEAD - 1))
    }
    H.clips.push({ ...c, name: 'drink', n, loop: false, speed: 0 }); return { q, r }
  }
  private fk(q: Int16Array, r: Float32Array, f: number, i: number, off: THREE.Vector3[], sc: number, wq: Float64Array, wp: Float64Array) {
    const k = (f * this.hd.bones + i) * 4, a = q[k] / 32767, b = q[k + 1] / 32767, c = q[k + 2] / 32767, d = q[k + 3] / 32767
    if (!i) { wq[0] = a; wq[1] = b; wq[2] = c; wq[3] = d; wp[0] = r[f * 3] * sc; wp[1] = r[f * 3 + 1] * sc; wp[2] = r[f * 3 + 2] * sc; return }
    const p = this.hd.par[i] * 4, x = wq[p], y = wq[p + 1], z = wq[p + 2], w = wq[p + 3], o = i * 4, v = off[i], P = this.hd.par[i] * 3
    wq[o] = w * a + x * d + y * c - z * b; wq[o + 1] = w * b - x * c + y * d + z * a; wq[o + 2] = w * c + x * b - y * a + z * d; wq[o + 3] = w * d - x * a - y * b - z * c
    const tx = 2 * (y * v.z - z * v.y), ty = 2 * (z * v.x - x * v.z), tz = 2 * (x * v.y - y * v.x); wp[i * 3] = wp[P] + v.x + w * tx + y * tz - z * ty; wp[i * 3 + 1] = wp[P + 1] + v.y + w * ty + z * tx - x * tz; wp[i * 3 + 2] = wp[P + 2] + v.z + w * tz + x * ty - y * tx
  }
  /** Bone transform in character space. */
  boneWorld(av: number, c: Clip, f: number, bone: number, p: THREE.Vector3, q: THREE.Quaternion) { const wq = new Float64Array(this.hd.bones * 4), wp = new Float64Array(this.hd.bones * 3), sc = this.rest[av][0].elements[13] / this.hd.refH; for (let i = 0; i <= bone; i++) this.fk(this.rot[c.id], this.root[c.id], f, i, this.off[av], sc, wq, wp); p.set(wp[bone * 3], wp[bone * 3 + 1], wp[bone * 3 + 2]); q.set(wq[bone * 4], wq[bone * 4 + 1], wq[bone * 4 + 2], wq[bone * 4 + 3]) }
  /** The middle of the right palm at this moment, in character space. */
  palm(av: number, a: Anim, o: THREE.Vector3) {
    const one = (c: Clip, t: number, o: THREE.Vector3) => { frame(c, t, FR, 0); const p = [0, 1].map(i => { const w = new THREE.Vector3(), e = new THREE.Vector3(), q = new THREE.Quaternion(); this.boneWorld(av, c, FR[i] - c.start, HAND_R, w, q); this.boneWorld(av, c, FR[i] - c.start, HAND_R - 1, e, q); return w.addScaledVector(w.clone().sub(e).normalize(), .085) }); return o.lerpVectors(p[0], p[1], FR[2]) }
    one(a.clip, a.t, o); if (a.k < 1) o.lerp(one(a.prev, a.pt, new THREE.Vector3()), 1 - a.k); return o
  }
  /** Hip height of a clip's first frame, used to seat riders. */
  hipHeight(av: number, c: Clip): number { return this.root[c.id][1] * this.rest[av][0].elements[13] / this.hd.refH }
  /** Hip height at a moment of a clip. */
  hipAt(av: number, c: Clip, t: number): number { const f = Math.min(c.n - 1, Math.max(0, t * c.fps)), a = Math.floor(f), b = Math.min(c.n - 1, a + 1), r = this.root[c.id]; return (r[a * 3 + 1] * (1 - f + a) + r[b * 3 + 1] * (f - a)) * this.rest[av][0].elements[13] / this.hd.refH }
  static async load(q: QualityProfile): Promise<Crowd> { const [b, t] = await Promise.all([fetchBin('data/avatars.bin'), loadArray('tex/avatars.webp', { w: 1024, h: 1024, layers: 23, cols: 5, srgb: true, scale: q.matScale, half: q.half, aniso: 4 })]); return new Crowd(b, t, q) }
  begin(cam: THREE.Camera) { this.cam.copy(cam.position); this.fr.setFromProjectionMatrix(this.pm.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse)); for (const a of this.b) for (const l of a) l.n = 0; for (const u of this.umb) u.n = 0; for (const u of this.lid) u.n = 0 }
  push(av: number, x: number, y: number, z: number, q: THREE.Quaternion, a: Anim, hue: number, val: number, scale = 1, umb?: THREE.Color | null, flash = 0, /** colour of the helmet, if one is worn */ lid?: THREE.Color | null) {
    const d = Math.hypot(x - this.cam.x, y - this.cam.y, z - this.cam.z); this.sp.center.set(x, y + .9, z); this.sp.radius = d < 45 ? 9 : 2; if (d > 260 || !this.fr.intersectsSphere(this.sp)) return
    const k = this.q.lodK; let l = d < 11 * k ? 0 : d < 38 * k ? 1 : 2, B = this.b[av][l]; while (B.n >= B.cap && l < 2) B = this.b[av][++l]; if (B.n >= B.cap) return
    const put = (B: Batch, tx: number, ty: number, tz: number) => { const i = B.n++; B.pos[i * 4] = x; B.pos[i * 4 + 1] = y; B.pos[i * 4 + 2] = z; B.pos[i * 4 + 3] = scale; q.toArray(B.quat, i * 4); frame(a.clip, a.t, B.fa, i * 4); B.fa[i * 4 + 3] = a.k < 1 ? 1 - a.k : 0; if (a.k < 1) frame(a.prev, a.pt, B.fb, i * 3); B.tint[i * 4] = tx; B.tint[i * 4 + 1] = ty; B.tint[i * 4 + 2] = tz; B.tint[i * 4 + 3] = flash }
    put(B, hue, val, 0); if (umb && this.umb[av].n < this.umb[av].cap) put(this.umb[av], umb.r, umb.g, umb.b); if (lid && this.lid[av].n < this.lid[av].cap) put(this.lid[av], lid.r, lid.g, lid.b)
  }
  end() { const fin = (B: Batch) => { B.mesh.visible = B.n > 0; B.geo.instanceCount = B.n; if (B.n) for (const a of B.attrs) { a.clearUpdateRanges(); a.addUpdateRange(0, B.n * a.itemSize); a.needsUpdate = true } }; for (const a of this.b) a.forEach(fin); this.umb.forEach(fin); this.lid.forEach(fin) }
}
/** An open helmet around a head whose bone is at the origin: a shell that leaves the face free, dark inside and along its edge. */
function lid(): THREE.BufferGeometry {
  const p: number[] = [], n: number[] = [], l: number[] = [], ix: number[] = [], N = 20, M = 9, ax = new THREE.Vector3(0, -.62, .78).normalize(), up = new THREE.Vector3(0, .78, .62).normalize(), rt = new THREE.Vector3(1, 0, 0), d = new THREE.Vector3(), O = 1.02
  const ring = (t: number, k: number, dark: number) => { const o = p.length / 3; for (let i = 0; i <= N; i++) { const a = i / N * Math.PI * 2; d.copy(ax).multiplyScalar(Math.cos(t)).addScaledVector(rt, Math.sin(t) * Math.cos(a)).addScaledVector(up, Math.sin(t) * Math.sin(a)); p.push(d.x * .128 * k, .113 + d.y * .139 * k, .002 + d.z * .147 * k); d.set(d.x / .128, d.y / .139, d.z / .147).normalize(); n.push(d.x, d.y, d.z); l.push(0, dark, 0, 0) } return o }
  const join = (a: number, b: number) => { for (let i = 0; i < N; i++) ix.push(a + i, a + i + 1, b + i, a + i + 1, b + i + 1, b + i) }
  let o = ring(O, 1, 0); for (let j = 1; j <= M; j++) { const q = ring(O + (Math.PI - O) * j / M, 1, 0); join(o, q); o = q } // the shell
  const e = ring(O, 1.02, 1), f = ring(O + .07, 1.02, 1), g = ring(O, .86, 1), h = ring(O + .5, .86, 1), c = ring(Math.PI, .86, 1); join(e, f); join(g, e); join(h, g); join(c, h) // the band along the edge, the lining
  const G = new THREE.BufferGeometry(); G.setAttribute('position', new THREE.BufferAttribute(new Float32Array(p), 3)); G.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(n), 3)); G.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(p.length / 3 * 2), 2)); G.setAttribute('aLy', new THREE.BufferAttribute(new Uint8Array(l), 4)); G.setIndex(ix); return G
}
function umbrella(): THREE.BufferGeometry { const p: number[] = [], n: number[] = [], u: number[] = [], l: number[] = [], ix: number[] = [], N = 8, R = .56, top = .95, v = (x: number, y: number, z: number, nx: number, ny: number, nz: number, k: number) => { p.push(x, y, z); n.push(nx, ny, nz); u.push(0, 0); l.push(0, k, 0, 0); return p.length / 3 - 1 }
  for (let i = 0; i < N; i++) for (let j = 0; j < 3; j++) { const a = i / N * 6.283, b = (i + 1) / N * 6.283, f = (t: number, w: number): [number, number, number] => [Math.cos(w) * R * Math.sin(t * 1.25) / Math.sin(1.25), top - (1 - Math.cos(t * 1.25)) * .36, Math.sin(w) * R * Math.sin(t * 1.25) / Math.sin(1.25)], q = [[j / 3, a], [j / 3, b], [(j + 1) / 3, b], [(j + 1) / 3, a]].map(([t, w]) => { const c = f(t, w); return v(c[0], c[1], c[2], c[0] * .9, .6, c[2] * .9, 0) }); ix.push(q[0], q[1], q[2], q[0], q[2], q[3]) }
  for (let i = 0; i < 5; i++) { const a = i / 5 * 6.283, b = (i + 1) / 5 * 6.283, r = .009, q = [v(Math.cos(a) * r, -.05, Math.sin(a) * r, Math.cos(a), 0, Math.sin(a), 1), v(Math.cos(b) * r, -.05, Math.sin(b) * r, Math.cos(b), 0, Math.sin(b), 1), v(Math.cos(b) * r, top + .05, Math.sin(b) * r, Math.cos(b), 0, Math.sin(b), 1), v(Math.cos(a) * r, top + .05, Math.sin(a) * r, Math.cos(a), 0, Math.sin(a), 1)]; ix.push(q[0], q[1], q[2], q[0], q[2], q[3]) }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(p), 3)); g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(n), 3)); g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(u), 2)); g.setAttribute('aLy', new THREE.BufferAttribute(new Uint8Array(l), 4)); g.setIndex(ix); return g }
