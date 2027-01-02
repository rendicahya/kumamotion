// What riders of two-wheelers need besides their pose: hands closed round the grips, and a full-face helmet.
import * as THREE from 'three'
type V3 = THREE.Vector3
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), rad = THREE.MathUtils.degToRad
/** The finger joints of an avatar in its rest pose (thumb to little finger, three each, left hand first) and which of them move which vertex. */
export interface Fingers { joints: { p: V3; q: THREE.Quaternion }[]; v: Uint16Array; b: Uint8Array; w: Uint8Array }
/** A grip: its middle, and the way along it towards the middle of the bar. */
export interface Grip { at: V3; to: V3; /** radius */ r: number; /** how far the back of the hand slopes forward, degrees */ tip: number }
const g = (a: number[], b: number[], k: number, r: number, tip: number): Grip => { const A = V(...a as [number, number, number]), B = V(...b as [number, number, number]); return { at: A.clone().lerp(B, k), to: B.sub(A).normalize(), r, tip } }
/** Left and right, as the two models have them: outer end, inner end. */
export const GRIPS: Record<'ride' | 'cycle', [Grip, Grip]> = {
  ride: [g([.352, 1.019, .262], [.207, 1.045, .302], .45, .018, 24), g([-.402, 1.031, .295], [-.252, 1.053, .321], .5, .018, 24)],
  cycle: [g([.337, 1.111, .172], [.257, 1.082, .271], .5, .016, 20), g([-.333, 1.116, .176], [-.252, 1.085, .272], .5, .016, 20)]
}
/** One hand: f runs from the wrist to the knuckles, l towards the thumb, n out of the palm; c is the middle of what it holds. */
export interface Hold { l: V3; f: V3; n: V3; c: V3; wrist: V3 }
/** Closes the hand `s` (0 left, 1 right) round a bar of radius r: writes how far each vertex and its normal move. */
export function close(s: number, F: Fingers, wrist: V3, r: number, P: ArrayLike<number>, N: ArrayLike<number>, dp: Float32Array, dn: Float32Array): Hold {
  const J = (f: number, k: number) => F.joints[s * 15 + f * 3 + k].p, K = V(); for (let f = 1; f < 5; f++) K.addScaledVector(J(f, 0), .25)
  const f = K.clone().sub(wrist).normalize(), l = J(1, 0).clone().sub(J(4, 0)); l.addScaledVector(f, -l.dot(f)).normalize(); const n = f.clone().cross(l), tips = V(); for (let k = 1; k < 5; k++) tips.add(J(k, 2)).sub(J(k, 0)); if (tips.dot(n) < 0) n.negate()
  const c = K.clone().addScaledVector(n, r + .013).addScaledVector(f, .004), ax = f.clone().cross(n), pos = F.joints.map(j => j.p.clone()), rot = F.joints.map(() => new THREE.Quaternion())
  for (let k = 1; k < 5; k++) { // each finger joint after joint comes to lie against the bar
    const o = s * 15 + k * 3, rc = r + [0, .0095, .0095, .009, .008][k]; for (let j = 0; j < 3; j++) { const p = pos[o + j], a = J(k, Math.min(j, 1)), b = J(k, Math.min(j, 1) + 1), d = b.clone().sub(a), now = Math.atan2(d.dot(n), d.dot(f)) + (j === 2 ? .28 : 0), q = c.clone().sub(p), x = q.dot(f), y = q.dot(n), D = Math.hypot(x, y)
      let t = Math.atan2(y, x) - Math.asin(Math.min(1, rc / D)); if (j && t < -1) t += Math.PI * 2; rot[o + j].setFromAxisAngle(ax, t - now); if (j < 2) pos[o + j + 1] = J(k, j + 1).clone().sub(J(k, j)).applyQuaternion(rot[o + j]).add(p) } }
  { // the thumb goes round the other side and lies under the bar
    const o = s * 15, at = (a: number, b: number, d: number) => c.clone().addScaledVector(f, a).addScaledVector(n, b).addScaledVector(l, d), T = [at(-r - .016, .004, .052), at(-r * .55 - .004, r + .009, .06), at(r * .7, r + .008, .05)]
    for (let j = 0; j < 3; j++) { const d = j < 2 ? J(0, j + 1).clone().sub(J(0, j)) : J(0, 2).clone().sub(J(0, 1)); rot[o + j].setFromUnitVectors(d.normalize(), T[j].clone().sub(pos[o + j]).normalize()); if (j < 2) pos[o + j + 1] = J(0, j + 1).clone().sub(J(0, j)).applyQuaternion(rot[o + j]).add(pos[o + j]) } }
  const a = V(), b = V(), x = V(), y = V(), lo = s * 15; let i = 0
  for (let k = 0; k < F.v.length; k++) { i += F.v[k]; if (!F.b.subarray(k * 3, k * 3 + 3).some(j => j >= lo && j < lo + 15)) continue; a.set(P[i * 3], P[i * 3 + 1], P[i * 3 + 2]); b.set(N[i * 3], N[i * 3 + 1], N[i * 3 + 2]); x.set(0, 0, 0); y.set(0, 0, 0)
    for (let e = 0; e < 3; e++) { const j = F.b[k * 3 + e], w = e < 2 ? F.w[k * 2 + e] : 255 - F.w[k * 2] - F.w[k * 2 + 1]; if (w <= 0) continue; if (j === 255) { x.addScaledVector(a, w / 255); y.addScaledVector(b, w / 255); continue } x.addScaledVector(a.clone().sub(F.joints[j].p).applyQuaternion(rot[j]).add(pos[j]), w / 255); y.addScaledVector(b.clone().applyQuaternion(rot[j]), w / 255) }
    x.sub(a).toArray(dp, i * 3); y.normalize().sub(b).toArray(dn, i * 3) }
  return { l, f, n, c, wrist: wrist.clone() }
}
/** How the hand has to be turned to lie on a grip, and where the wrist then is from its middle. */
export function lay(h: Hold, G: Grip): { turn: THREE.Quaternion; wrist: V3 } {
  const f = V(0, -Math.sin(rad(G.tip)), Math.cos(rad(G.tip))); f.addScaledVector(G.to, -f.dot(G.to)).normalize(); const up = Math.sign(h.l.clone().cross(h.f).dot(h.n)), m = (a: V3, b: V3) => new THREE.Matrix4().makeBasis(a, b, a.clone().cross(b).multiplyScalar(up)), R = m(G.to, f).multiply(m(h.l, h.f).transpose())
  return { turn: new THREE.Quaternion().setFromRotationMatrix(R), wrist: h.wrist.clone().sub(h.c).applyMatrix4(R) }
}

// ---------- helmet
/** the widest level of the shell above the bone of the head; where round the shell its visor ends, in radians from the front */ const EQ = .118, N = 40, M = 11
/** A point of the shell: a round from the front (0) to the left, u from the lower edge (-1) over the widest level (0) to the top (1). */
function shell(a: number, u: number, k: number, o: V3): V3 {
  const c = Math.cos(a), s = Math.sin(a), bk = Math.max(0, -c), d = -u, low = EQ + .024 - .016 * bk * bk - .032 * s * s // depth of the lower edge: lowest at the chin
  let x = .1285, z = c > 0 ? .158 : .15, y: number; if (u >= 0) { const t = u * Math.PI / 2, e = Math.cos(t); x *= e; z *= e; y = EQ + .152 * Math.sin(t) } else { const t = d * d; y = EQ - low * d; x *= 1 - .17 * t * d; z *= c > 0 ? 1 + .12 * Math.sin(d * Math.PI / 2) * (1 - .55 * t * t) : 1 - .2 * t }
  const e = Math.abs(s) ** 2.25 + Math.abs(c) ** 2.25, q = k / e ** (1 / 2.25); return o.set(x * s * q, EQ + (y - EQ) * (u >= 0 ? k : 1), z * c * q + .004)
}
/** A full-face helmet round a head whose bone is at the origin. uv: round the shell in radians, height in metres; aLy.x: 0 shell, 1 edge, 2 lining. */
export function helmet(size = 1): THREE.BufferGeometry {
  const p: number[] = [], n: number[] = [], uv: number[] = [], ly: number[] = [], ix: number[] = [], P = V(), A = V(), B = V(), us: number[] = []; for (let j = 0; j <= M; j++) us.push(-1 + j / M); for (let j = 1; j <= M; j++) us.push(j / M)
  const ring = (u: number, k: number, part: number, flip = 1, dy = 0) => { const o = p.length / 3; for (let i = 0; i <= N; i++) { const a = (i / N * 2 - 1) * Math.PI, w = Math.min(u, .995); shell(a, w, k, P); shell(a + .02, w, k, A).sub(shell(a - .02, w, k, B)); const t = A.clone(); shell(a, Math.min(1, w + .01), k, A).sub(shell(a, Math.max(-1, w - .01), k, B)); const m = A.cross(t).negate().normalize(); if (u >= .999) m.set(0, 1, 0); shell(a, u, k, P); p.push(P.x * size, (P.y + dy - EQ) * size + EQ, P.z * size); n.push(m.x * flip, m.y * flip, m.z * flip); uv.push(a, P.y + dy); ly.push(part, 0, 0, 0) } return o }
  const join = (a: number, b: number, back = false) => { for (let i = 0; i < N; i++) { const q = back ? [a + i, b + i, a + i + 1, a + i + 1, b + i, b + i + 1] : [a + i, a + i + 1, b + i, a + i + 1, b + i + 1, b + i]; ix.push(...q) } }
  let o = ring(us[0], 1, 0); for (let j = 1; j < us.length; j++) { const q = ring(us[j], 1, 0); join(o, q); o = q }
  const e = [ring(-1, 1.006, 1, 1, .008), ring(-1, 1.018, 1, 1, .001), ring(-1, 1, 1, 1, -.005), ring(-1, .93, 1, -1, -.004)]; for (let j = 0; j < 3; j++) join(e[j + 1], e[j]) // rolled rubber edge
  let f = ring(-1, .93, 2, -1, -.004); for (const u of [-.8, -.5, -.1, .4, .8, 1]) { const q = ring(u, .87, 2, -1); join(f, q, true); f = q } // the padded inside
  const G = new THREE.BufferGeometry(); G.setAttribute('position', new THREE.BufferAttribute(new Float32Array(p), 3)); G.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(n), 3)); G.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(uv), 2)); G.setAttribute('aLy', new THREE.BufferAttribute(new Uint8Array(ly), 4)); G.setIndex(ix); return G
}
/** How much larger than the standard one a helmet has to be for this head: P holds points relative to the bone. */
export function headSize(P: V3[]): number { let k = 1; const o = V(); for (const p of P) { if (p.y < .07) continue; const y = Math.min(.999, Math.max(0, (p.y - EQ) / .152)), a = Math.atan2(p.x / .1285, p.z / (p.z > 0 ? .158 : .15)); shell(a, Math.asin(y) / (Math.PI / 2), 1, o); const r = Math.hypot(p.x, p.z), R = Math.hypot(o.x, o.z); if (y < .9) k = Math.max(k, (r + .004) / R); else k = Math.max(k, (p.y + .006 - EQ) / .152) } return Math.min(k, 1.13) }
/** Colours and gloss of the helmet: visor with its rim, pivots, seams and vents are drawn on the shell. vLy.xy: see `helmet`. */
export const HELMET = {
  pars: 'float lidV=0.,lidR=.24;\nfloat box2(vec2 p,vec2 b,float r){ vec2 q=abs(p)-b+r; return min(max(q.x,q.y),0.)+length(max(q,0.))-r; }\n',
  color: /* glsl */`{ vec3 c=vTn.rgb; float part=floor(vLy.z+.5); snowK=part<.5?1.:0.; snowP=vTn.xy*50.+vWP.y*3.;
 if(part>1.5){ c=vec3(.016); lidR=.95; } else if(part>.5){ c=vec3(.012); lidR=.6; } else {
  float a=abs(vLy.x), s=a*.138, y=vLy.y, px=max(fwidth(y),fwidth(s))*.75+1e-5; // metres along the shell and up
  float t=clamp(s/.19,0.,1.), hh=mix(.05,.021,t*t*t), yc=mix(.117,.126,t*t), v=box2(vec2(s,y-yc),vec2(.196,hh),.02);
  float rim=smoothstep(px,-px,v-.0045), in_=smoothstep(px,-px,v), disc=length(vec2(s-.188,y-.126))-.019, dk=smoothstep(px,-px,disc), scr=smoothstep(px,-px,disc+.0125);
  float seam=smoothstep(px,-px,abs(v-.0125)-.0009)*step(y,yc+.01); // the chin bar
  float vent=max(smoothstep(px,-px,box2(vec2(s,y-.022),vec2(.03,.0065),.006)),smoothstep(px,-px,box2(vec2(s-.036,y-.196),vec2(.013,.0042),.004)));
  float band=smoothstep(px,-px,abs(y-.045-.03*smoothstep(.05,.3,s))-.0045)*smoothstep(.075-px,.075+px,s); // a thin line round the cheeks
  c=mix(c,mix(vec3(.5),vec3(.03),step(.25,dot(c,vec3(.33)))),band*.85); c=mix(c,c*.25,seam); c=mix(c,vec3(.01),max(vent,rim)); lidR=mix(lidR,.55,max(vent,rim));
  c=mix(c,mix(vec3(.011,.013,.016),vec3(.03,.035,.042),smoothstep(-.03,.045,y-yc)),in_); lidV=in_*(1.-dk); lidR=mix(lidR,.07,in_); c=mix(c,vec3(.035),dk); lidR=mix(lidR,.45,dk); c=mix(c,vec3(.3),scr); }
 diffuseColor.rgb=c; }`,
  rough: 'roughnessFactor=lidR;'
}
