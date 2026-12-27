// The carpet of petals or leaves under the trees: how much lies where is worked out from the trees, the pieces themselves are drawn by the ground and water shaders.
import * as THREE from 'three'
import { def, season } from '../core/season'
import type { World } from '../world/data'
const none = new THREE.DataTexture(new Uint8Array(2), 1, 1, THREE.RGFormat); none.needsUpdate = true
export const LEAF = { uLeaf: { value: none as THREE.Texture }, uLeafA: { value: new THREE.Color() }, uLeafB: { value: new THREE.Color() }, uLeafC: { value: new THREE.Color() }, /** size of one piece in metres, 0 = nothing lies about */ uLeafS: { value: 0 } }
/** leaves(position, map coordinates, share, metres per pixel) gives colour and cover. */
export const LEAF_PARS = /* glsl */`
uniform sampler2D uLeaf; uniform vec3 uLeafA,uLeafB,uLeafC; uniform float uLeafS;
#ifdef LITE
#define LEAFN 1
#else
#define LEAFN 3
#endif
vec4 leaves(vec2 p,vec2 uv,float amt,float px){
 vec2 d=texture2D(uLeaf,uv).rg*amt; float s=d.x+d.y; if(uLeafS<=0.||s<.012) return vec4(0.);
 float den=clamp(s*mix(.25,1.6,vn(p*.7)*.55+vn(p*2.9+4.)*.45),0.,1.), ty=d.x/s; vec3 av=mix(mix(uLeafB,uLeafC,.5),uLeafA,ty), c=av; float a=0., far=smoothstep(.25,.8,px/uLeafS);
 if(far<.99) for(int i=0;i<LEAFN;i++){ float fi=float(i), sn=sin(fi*1.1+.3), cs=cos(fi*1.1+.3); vec2 q=mat2(cs,sn,-sn,cs)*p/uLeafS+fi*7.3, id=mod(floor(q),289.)+fi*31., f=fract(q)-.5; if(h21(id)>den) continue;
  float h=h21(id.yx+3.7), an=h*6.283; f-=(vec2(h21(id+9.1),h21(id.yx+21.3))-.5)*.3; vec2 r=vec2(f.x*cos(an)+f.y*sin(an),f.y*cos(an)-f.x*sin(an)); float m=smoothstep(1.,.8,length(r*vec2(2.2,3.3)));
  if(m>0.){ vec3 k=h21(id+31.7)<ty?uLeafA:mix(uLeafB,uLeafC,h21(id+47.9)); c=mix(c,k*(.62+.62*h)*(.8+.2*smoothstep(0.,.05,abs(r.y))),m); a=max(a,m); } }
 return vec4(mix(c,av*.94,far),mix(a,1.-pow(1.-den*.42,3.),far)); }
`
let W = 0, H = 0, cell = 2, data: Uint8Array | null = null, box = [0, 0]
/** Lays out the season's leaves; call again after the season has changed. */
export function strewLeaves(w: World, lite: boolean): void {
  const D = def(), C = D.carpet, { x0, z0, x1, z1 } = w.j; LEAF.uLeaf.value.dispose(); LEAF.uLeaf.value = none; data = null; LEAF.uLeafS.value = C ? C.s : 0; if (!C) return
  LEAF.uLeafA.value.setRGB(...C.a); LEAF.uLeafB.value.setRGB(...C.b); LEAF.uLeafC.value.setRGB(...C.c); cell = lite ? 4 : 2; W = Math.round((x1 - x0) / cell); H = Math.round((z1 - z0) / cell); box = [x0, z0]; const o = data = new Uint8Array(W * H * 2), cx = (x1 - x0) / W, cz = (z1 - z0) / H
  for (const t of w.j.trees) { const s = D.shed[t[2]]; if (!s || t[2] === 6 || (season.now === 'spring' && t[2] !== 3) || t[3] < .3) continue
    // around the trunk it lies thick; what falls on water drifts further
    const r = [6, 4.6, 5.6, 5, 3, 3, 4][t[2]] * t[3], ch = t[2] === 1 ? 0 : 1, X = (t[0] + .5 - x0) / cx - .5, Z = (t[1] + .3 - z0) / cz - .5, R = r * 3.2 / cx
    for (let j = Math.max(0, Math.ceil(Z - R)); j <= Math.min(H - 1, Z + R); j++) for (let i = Math.max(0, Math.ceil(X - R)); i <= Math.min(W - 1, X + R); i++) { const d = Math.hypot(i - X, j - Z) * cx / r; if (d >= 3.2) continue; let v = d < 1.75 ? (1 - (d / 1.75) ** 2) ** 1.4 * s[1] : 0; if (w.waterAt(x0 + (i + .5) * cx, z0 + (j + .5) * cz) !== null) v = Math.max(v, (1 - (d / 3.2) ** 2) * .34 * s[1]); if (v <= .004) continue; const k = (j * W + i) * 2 + ch, was = o[k] / 255; o[k] = (1 - (1 - was) * (1 - v * .92)) * 255 } }
  const T = new THREE.DataTexture(o, W, H, THREE.RGFormat); T.minFilter = T.magFilter = THREE.LinearFilter; T.unpackAlignment = 1; T.needsUpdate = true; LEAF.uLeaf.value = T
}
/** Share of the ground covered at a point, 0..1: for the rustle underfoot. */
export function leavesAt(x: number, z: number): number { if (!data) return 0; const i = Math.floor((x - box[0]) / cell), j = Math.floor((z - box[1]) / cell); if (i < 0 || j < 0 || i >= W || j >= H) return 0; const k = (j * W + i) * 2; return Math.min(1, (data[k] + data[k + 1]) / 255) }