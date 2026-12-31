// Mizuakari, the bamboo and candle nights of Kumamoto: cut bamboo, paper lanterns and lights afloat on the Tsuboi river, large works of drilled and bent bamboo on Hanabata Square. Everything is set up by day, lit from six in the evening and put out at ten.
// Places, dates and kinds of lights follow the festival as it was held up to October 2025; the shape and position of each single work is made up.
import * as THREE from 'three'
import { Path, rng } from '../core/mathx'
import type { QualityProfile } from '../core/settings'
import { ranged } from '../gfx/range'
import { U, stdMat } from '../gfx/shared'
import { Geo, L, cross, meshOf, norm, type RGB } from '../gfx/solid'
import { SIGN, SignGeo, type CityMaterials } from './buildings'
import type { Collider } from './collide'
import type { World } from './data'
import { ACROSS } from './parks'
import type { LampSpot } from './lightmap'
type P3 = [number, number, number]
/** Hours between which the candles burn. */
export const OPEN = 18, CLOSE = 22
/** Where the first candle is lit: the stand for offered candles on Hanabata Square. */
export const STAND: [number, number] = [-250.6, 678.6]
const NEVER = 1e6, STAGES = [3, 9, 16, 23], TIERS = 3, ROW = 15
/** Minutes since the lighting began, and since the candles began to be put out. */
const FIRE = { uFire: { value: new THREE.Vector2(-1e3, -1e3) } }
const FIRE_PARS = /* glsl */`uniform vec2 uFire;
float litAt(float t,float s){ return smoothstep(t,t+.12,uFire.x)*(1.-smoothstep(s*7.,s*7.+.1,uFire.y)); }
float flick(float s){ return .86+.09*sin(uTime*(6.+s*5.)+s*41.)+.07*sin(uTime*(13.+s*7.)+s*97.); }
vec3 bob(vec3 p,float s){ return p+vec3(.2*sin(uTime*.23+s*51.),.012*sin(uTime*1.4+s*40.),.2*cos(uTime*.19+s*33.)); }
`
/** One kind of small light, handed to the graphics card in squares of 20 m. */
class Swarm {
  private cells = new Map<string, number[]>()
  constructor(private base: THREE.BufferGeometry, private mat: THREE.Material, private reach: number) { }
  put(x: number, y: number, z: number, yaw: number, r: number, h: number, delay: number, seed: number) { const k = `${Math.floor(x / 20)},${Math.floor(z / 20)}`; let c = this.cells.get(k); if (!c) this.cells.set(k, c = []); c.push(x, y, z, yaw, r, h, delay, seed) }
  into(g: THREE.Group): THREE.InstancedInterleavedBuffer[] {
    const out: THREE.InstancedInterleavedBuffer[] = []
    for (const c of this.cells.values()) {
      const G = new THREE.InstancedBufferGeometry(), b = new THREE.InstancedInterleavedBuffer(new Float32Array(c), 8), n = c.length / 8, box = new THREE.Box3(), v = new THREE.Vector3(); for (const k in this.base.attributes) G.setAttribute(k, this.base.attributes[k]); G.setIndex(this.base.index); G.setAttribute('iA', new THREE.InterleavedBufferAttribute(b, 4, 0)); G.setAttribute('iB', new THREE.InterleavedBufferAttribute(b, 4, 4)); G.instanceCount = n
      for (let i = 0; i < n; i++) box.expandByPoint(v.set(c[i * 8], c[i * 8 + 1], c[i * 8 + 2])); G.boundingSphere = box.getBoundingSphere(new THREE.Sphere()); G.boundingSphere.radius += 1.5; const m = new THREE.Mesh(G, this.mat); m.receiveShadow = true; m.matrixAutoUpdate = false; g.add(ranged(m, this.reach)); out.push(b)
    } return out
  }
}
/** Parts of a small light, told apart in the shader: 0 bamboo outside, 1 inside, 2 water, 3 flame, 4 paper, 5 wood, 6 wax. */
class Part {
  p: number[] = []; n: number[] = []; k: number[] = []; u: number[] = []; i: number[] = []
  quad(q: P3[], n: P3[], uv: number[], k: number) { const o = this.k.length; q.forEach((a, j) => { this.p.push(...a); this.n.push(...n[j]); this.k.push(k); this.u.push(uv[j * 2], uv[j * 2 + 1]) }); this.i.push(o, o + 1, o + 2, o, o + 2, o + 3) }
  ring(seg: number, k: number, y0: number, y1: number, inward = false, flat = false, r = 1) { for (let j = 0; j < seg; j++) { const a = j / seg * 6.28319 + .4, b = (j + 1) / seg * 6.28319 + .4, m = (a + b) / 2, d = inward ? -1 : 1, P = (t: number, y: number): P3 => [Math.sin(t) * r, y, Math.cos(t) * r], N = (t: number): P3 => [Math.sin(flat ? m : t) * d, 0, Math.cos(flat ? m : t) * d], u0 = flat ? j : j / seg, u1 = flat ? j + 1 : (j + 1) / seg; if (inward) this.quad([P(b, y0), P(a, y0), P(a, y1), P(b, y1)], [N(b), N(a), N(a), N(b)], [u1, 0, u0, 0, u0, 1, u1, 1], k); else this.quad([P(a, y0), P(b, y0), P(b, y1), P(a, y1)], [N(a), N(b), N(b), N(a)], [u0, 0, u1, 0, u1, 1, u0, 1], k) } return this }
  disc(seg: number, k: number, y: number, r = 1) { const o = this.k.length, U: P3 = [0, 1, 0]; for (let j = 0; j < seg; j++) { const a = j / seg * 6.28319 + .4; this.p.push(Math.sin(a) * r, y, Math.cos(a) * r); this.n.push(...U); this.k.push(k); this.u.push(0, 0) } for (let j = 1; j < seg - 1; j++) this.i.push(o, o + j, o + j + 1); return this }
  flame() { for (const [x, z] of [[1, 0], [0, 1]]) for (const s of [1, -1]) this.quad([[-x * s, 0, -z * s], [x * s, 0, z * s], [x * s, 1, z * s], [-x * s, 1, -z * s]], [[0, 1, 0], [0, 1, 0], [0, 1, 0], [0, 1, 0]], [-1, 0, 1, 0, 1, 1, -1, 1], 3); return this }
  done() { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(this.u, 2)); g.setAttribute('aK', new THREE.Float32BufferAttribute(this.k, 1)); g.setIndex(this.i); return g }
}
/** Eight small pictures of the kind people paint on the paper lanterns, as ink on white. */
function pictures(): THREE.Texture {
  const S = 128, c = document.createElement('canvas'); c.width = S * 4; c.height = S * 2; const g = c.getContext('2d')!; g.fillStyle = '#fff'; g.fillRect(0, 0, S * 4, S * 2); g.lineCap = 'round'; const R = rng(41)
  const draw: ((f: (x: number, y: number, r: number, c: string) => void) => void)[] = [
    f => { f(64, 44, 25, '#c98a2c'); g.strokeStyle = '#4a5a34'; g.lineWidth = 3; for (let i = 0; i < 9; i++) { g.beginPath(); g.moveTo(14 + i * 12, 122); g.quadraticCurveTo(20 + i * 12, 90, 30 + i * 11, 76 + (i % 3) * 9); g.stroke() } }, // moon over pampas grass
    f => { for (const [x, y, r] of [[42, 40, 17], [84, 66, 21], [40, 94, 15]]) { for (let k = 0; k < 5; k++) { const a = k * 1.2566 - 1.57; f(x + Math.cos(a) * r * .62, y + Math.sin(a) * r * .62, r * .5, '#b8433c') } f(x, y, r * .3, '#d9a63a') } }, // blossoms
    () => { g.strokeStyle = '#2f5f8a'; g.lineWidth = 3.4; for (let j = 0; j < 5; j++) for (let i = 0; i < 5; i++) for (const r of [15, 9]) { g.beginPath(); g.arc(i * 32 + (j & 1) * 16 - 4, 44 + j * 20, r, Math.PI, 0); g.stroke() } }, // waves
    () => { g.fillStyle = '#4b6b36'; for (const [x, a] of [[40, -.05], [74, .06]]) { g.save(); g.translate(x, 128); g.rotate(a); for (let k = 0; k < 4; k++) g.fillRect(-5, -31 - k * 30, 10, 28); g.restore() } for (let k = 0; k < 12; k++) { g.save(); g.translate(30 + R() * 66, 18 + R() * 70); g.rotate(R() * 1.6 - .2); g.beginPath(); g.ellipse(0, 0, 14, 3.6, 0, 0, 7); g.fill(); g.restore() } }, // bamboo
    () => { g.fillStyle = '#3f3b3a'; g.fillRect(40, 84, 48, 26); g.beginPath(); g.moveTo(30, 112); g.lineTo(98, 112); g.lineTo(88, 94); g.lineTo(40, 94); g.fill(); for (const [y, w] of [[84, 38], [62, 29], [42, 20]]) { g.beginPath(); g.moveTo(64 - w, y); g.quadraticCurveTo(64 - w * .5, y - 5, 64 - w * .45, y - 14); g.lineTo(64 + w * .45, y - 14); g.quadraticCurveTo(64 + w * .5, y - 5, 64 + w, y); g.fill(); g.fillRect(64 - w * .55, y, w * 1.1, 12) } }, // the castle
    f => { for (const [x, y, d] of [[46, 44, 1], [82, 84, -1]]) { g.fillStyle = '#c2402c'; g.beginPath(); g.ellipse(x, y, 20, 10, d * .3, 0, 7); g.fill(); g.beginPath(); g.moveTo(x - d * 15, y - 4); g.lineTo(x - d * 34, y - 15); g.lineTo(x - d * 34, y + 9); g.fill(); f(x + d * 13, y - 1, 2.4, '#fff') } }, // goldfish
    f => { g.strokeStyle = '#5a4632'; g.lineWidth = 3; for (let i = 0; i < 4; i++) { g.beginPath(); g.moveTo(26 + i * 25, 20); for (let y = 24; y < 108; y += 9) g.lineTo(26 + i * 25 + (R() - .5) * 9, y); g.stroke() } f(100, 104, 12, '#b2352c') }, // a few written lines and a seal
    f => { for (let k = 0; k < 11; k++) { const x = 16 + R() * 96, y = 18 + R() * 92; for (let q = 0; q < 5; q++) { const a = q * 1.2566; f(x + Math.cos(a) * 6.4, y + Math.sin(a) * 6.4, 4, ['#c96a2a', '#a83a26', '#c79a34'][k % 3]) } } }, // autumn leaves
  ]
  draw.forEach((d, i) => { g.save(); g.beginPath(); g.rect((i & 3) * S, (i >> 2) * S, S, S); g.clip(); g.translate((i & 3) * S, (i >> 2) * S); d((x, y, r, q) => { g.fillStyle = q; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill() }); g.restore() })
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.flipY = false; t.anisotropy = 4; return t
}
const smallMaterial = () => stdMat({ roughness: .55 }, {
  key: 'candle', wet: .4, uniforms: { ...FIRE, uInk: { value: pictures() } },
  vPars: FIRE_PARS + 'attribute vec4 iA,iB; attribute float aK; varying vec4 vQ; varying vec2 vU; varying float vK,vS,vLit;',
  vNormal: '{ float c=cos(iA.w),s=sin(iA.w); objectNormal=vec3(objectNormal.x*c+objectNormal.z*s,objectNormal.y,objectNormal.z*c-objectNormal.x*s); }',
  // the cut of a tube is slanted, except on some; those afloat have a negative radius, straight cuts a negative height
  vBegin: `{ float r=abs(iB.x), h=abs(iB.y), cut=iB.y<0.?0.:1.25; vec3 q=position; float in0=max(h-.17,.03);
 if(aK<.5){ q.xz*=r; q.y=position.y*(h+cut*position.x*r); } else if(aK<1.5){ q.xz*=r*.86; q.y=mix(in0,h+cut*position.x*r*.86,position.y); } else if(aK<2.5){ q.xz*=r*.86; q.y=in0+.012; }
 else if(aK<3.5){ q=vec3(q.x*.0085,(iB.x>0.?in0+.03:.06)+q.y*.045,q.z*.0085); if(r<.02) q.y+=h-in0-.028; } else if(aK<4.5){ q.xz*=r; q.y=.035+q.y*h; } else if(aK<5.5) q.xz*=r; else { q.xz*=r; q.y*=h; }
 vQ=vec4(q,h); vK=aK; vU=uv; vS=iB.w; float c=cos(iA.w), s=sin(iA.w); q=vec3(q.x*c+q.z*s,q.y,q.z*c-q.x*s)+iA.xyz; if(iB.x<0.) q=bob(q,iB.w); transformed=q; vQ.w=iB.y<0.?-h:h; }`,
  vEnd: ' vLit=litAt(iB.z,iB.w)*flick(iB.w);', fPars: 'varying vec4 vQ; varying vec2 vU; varying float vK,vS,vLit; uniform sampler2D uInk;',
  color: `int K=int(vK+.5); float h=abs(vQ.w), gl=0.; vec3 gc=vec3(1.,.36,.065), body=vec3(.27,.36,.12); { float v2=fract(vS*7.3); body=mix(body,vec3(.42,.4,.2),v2*.55)*(.75+.5*fract(vS*13.7)); }
 if(K==0){ float nd=abs(vQ.y-h*(.28+.2*vS)); body*=mix(.55,1.,smoothstep(.002,.007,nd)); body=mix(body*1.35,body,smoothstep(.006,.02,nd)); body*=.86+.2*vn(vec2(vU.x*60.,vQ.y*3.+vS*9.)); gl=.05*exp(-abs(vQ.y-h+.1)*14.);
  if(vS>.66){ vec2 g2=vec2(vU.x*8.,vQ.y*26.); g2.x+=.5*mod(floor(g2.y),2.); vec2 f2=fract(g2)-.5; float hole=1.-smoothstep(.2,.3,length(f2*vec2(1.,1.15))); hole*=step(h-.19,vQ.y)*step(vQ.y,h-.03); gl+=hole*1.5; body*=1.-hole*.8; } } // some have a band of holes
 else if(K==1){ body=vec3(.62,.52,.3); gl=.25+1.35*exp(-abs(vQ.y-h+.11)*17.); } else if(K==2){ body=vec3(.25,.2,.1); gl=.7; } else if(K==3){ body=vec3(.9); float w=mix(.95,.0,smoothstep(.25,1.,vU.y))*smoothstep(-.12,.3,vU.y); if(vLit<.05||abs(vU.x)>w) discard; gl=9.; gc=vec3(1.,.6,.24); }
 else if(K==4){ float fc=floor(vU.x+.001), id=mod(floor(vS*61.)+fc*3.,8.); vec2 iu=(vec2(mod(id,4.),floor(id/4.))+vec2(fract(vU.x)*.94+.03,(1.-vU.y)*.94+.03))*vec2(.25,.5); vec3 ink=vec3(1.); if(vQ.w>0.) ink=texture2D(uInk,iu).rgb; body=vec3(.8,.77,.7)*ink; vec2 e=abs(vec2(fract(vU.x),vU.y)-.5); gl=(1.5*exp(-(vU.y-.12)*(vU.y-.12)*5.)*(1.-1.1*e.x*e.x)+.12)*.8; gc=vec3(1.,.43,.115)*mix(vec3(1.),ink,.85); }
 else if(K==5) body=vec3(.3,.2,.11); else body=vec3(.86,.84,.78);
 if(K==6) gl=.35*exp(-(h-vQ.y)*40.); diffuseColor.rgb=body; vec3 fireC=gc*gl*vLit;`,
  rough: 'if(K==2) roughnessFactor=.12;', emissive: 'totalEmissiveRadiance+=fireC*2.1;',
})
/** Bent and drilled canes of the large works. Vertex colour: how old the cane is, when it is lit, which pattern is drilled. */
const caneMaterial = () => stdMat({ vertexColors: true, roughness: .5 }, {
  key: 'cane', wet: .4, uniforms: FIRE, vPars: FIRE_PARS + 'attribute float aL; varying float vL; varying vec2 vU; varying float vLit;', vBegin: 'vL=aL; vU=uv; vLit=litAt(color.g*30.,color.r)*flick(color.r);',
  fPars: 'varying float vL,vLit; varying vec2 vU;',
  color: `int L=int(vL+.5); vec3 k=diffuseColor.rgb; float gl=0.; vec3 gc=vec3(1.,.37,.07), col=mix(vec3(.25,.36,.1),vec3(.45,.41,.2),k.r*.7)*(.8+.4*fract(k.r*17.));
 if(L==0||L==2){ float nl=.27+.12*fract(k.r*5.3), q=(fract(vU.y/nl+k.r*3.)-.5)*nl; float ed=nl*.5-abs(q); col*=mix(.5,1.,smoothstep(.002,.007,ed)); col=mix(col*1.4+.03,col,smoothstep(.005,.022,ed)); col*=.84+.24*vn(vec2(vU.x*50.,vU.y*2.+k.r*30.)); }
 if(L==0){ int p=int(k.b*8.+.5); vec2 g=vec2(vU.x*8.,vU.y/.046); g.x+=.5*mod(floor(g.y),2.); vec2 c=(floor(g)+.5), f=fract(g)-.5; float u=fract(c.x/8.), v=c.y*.046, w; // holes of different size along a drawing
  if(p==0) w=.5+.5*sin(6.2832*(u+v*1.25)); else if(p==1){ vec2 o=vec2((u-.5)*.36,mod(v,.52)-.26); float a=atan(o.y,o.x); w=smoothstep(.05,-.02,abs(length(o)-.1*(1.+.4*cos(a*5.)))-.012)+smoothstep(.035,.02,length(o)); } else if(p==2) w=.5+.5*sin(v*24.+1.5*sin(6.2832*u*2.)); else if(p==3) w=smoothstep(.2,.75,vn(vec2(u*6.,v*5.+k.r*20.))); else if(p==4) w=smoothstep(.35,.0,abs(fract(v*1.6+abs(u-.5)*1.2)-.5)); else w=.5+.5*sin(6.2832*(u*2.-v*2.1))*sin(6.2832*(u*2.+v*2.1));
  float R=.1+.27*clamp(w,0.,1.), fw=max(fwidth(g.x),fwidth(g.y)), hole=1.-smoothstep(R-fw,R+fw,length(f)); hole=mix(hole,3.14*R*R,smoothstep(.5,1.1,fw)); hole*=smoothstep(.12,.16,vU.y); gl=hole*2.3+.02; col*=1.-hole*.85; }
 else if(L==1){ col=mix(col,vec3(.5,.44,.24),.6); gl=.03; } else if(L==3){ col=vec3(.8,.76,.66); gl=1.3; gc=vec3(1.,.44,.12); } else if(L==5) col=vec3(.09,.07,.05);
 diffuseColor.rgb=col; vec3 fireC=gc*gl*vLit;`, emissive: 'totalEmissiveRadiance+=fireC*2.1;',
})
/** The shine around each flame, seen from far across the river. */
function glowPoints(a: number[], b: number[]): THREE.Points {
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(a, 3)); g.setAttribute('aB', new THREE.Float32BufferAttribute(b, 4)); const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, uniforms: { ...FIRE, uTime: U.uTime, uH: { value: 900 } },
    // size (negative: afloat), when lit, a number of its own, strength
    vertexShader: `attribute vec4 aB; uniform float uTime,uH; varying vec3 vC; ${FIRE_PARS}void main(){ float l=litAt(aB.y,aB.z)*flick(aB.z); vec3 p=aB.x<0.?bob(position,aB.z):position; vec4 q=viewMatrix*vec4(p,1.); float d=max(-q.z,.05); q.xyz*=1.-min(.3/d,.5); gl_Position=projectionMatrix*q; float px=abs(aB.x)*projectionMatrix[1][1]*uH*.5/d; gl_PointSize=clamp(px,2.4,260.); float far=min(px/2.4,1.); vC=vec3(1.,.38,.08)*l*aB.w*mix(1.,far*1.3,step(px,2.4))*mix(1.,2.2,smoothstep(26.,5.,px))*smoothstep(700.,300.,d); if(l<.01) gl_Position=vec4(2.,2.,2.,1.); }`,
    fragmentShader: 'varying vec3 vC; void main(){ float d=length(gl_PointCoord-.5)*2.; if(d>1.) discard; float a=(1.-d)*(1.-d); gl_FragColor=vec4(vC*(a*.55+a*a*a*a*1.6),0.); }' })
  const p = new THREE.Points(g, m); p.frustumCulled = false; p.renderOrder = 6; p.matrixAutoUpdate = false; p.name = 'glow'; return p
}
export interface Mizuakari {
  group: THREE.Group; /** light on the ground, one set for each stage of the lighting */ lamps: Record<string, LampSpot[]>
  /** Follows the clock. Returns the stage reached: 0 dark. */ update(hour: number, on: boolean, px: number): number
  /** What can be done at the stand for offered candles. */ stand(x: number, z: number, use: boolean): 'light' | 'lit' | 'wait' | 'full' | null
}
export function buildMizuakari(w: World, col: Collider, mats: CityMaterials, q: QualityProfile): Mizuakari {
  const group = new THREE.Group(), R = rng(2004), dens = q.lite ? .3 : q.lodK < .7 ? .5 : q.lodK < 1 ? .8 : 1, H = (x: number, z: number) => w.groundAt(x, z), way = new Path(ACROSS), /** kept free for walking */ inWay = (x: number, z: number, m: number) => z > 640 && x > -265 && way.nearest(x, z).d < m, mat = smallMaterial(), g = new Geo(), wood = new Geo(), sg = new SignGeo(); group.name = 'mizuakari'
  const far = q.lite ? 130 : 95, seg = q.lodK < .7 ? 6 : 9, tubes = new Swarm(new Part().ring(seg, 0, 0, 1).ring(seg, 1, 0, 1, true).disc(seg, 2, 0).flame().done(), mat, far), boats = new Swarm(new Part().ring(4, 4, 0, 1, false, true).ring(4, 4, 0, 1, true, true).ring(4, 5, -.02, .035, false, true, 1.35).disc(4, 5, .035, 1.35).flame().done(), mat, far * 1.3), tri = new Swarm(new Part().ring(3, 4, 0, 1, false, true).ring(3, 4, 0, 1, true, true).ring(3, 5, 0, .036, false, true, 1.04).flame().done(), mat, far), wax = new Swarm(new Part().ring(6, 6, 0, 1).disc(6, 6, 1).flame().done(), mat, 60)
  const gp: number[] = [], gb: number[] = [], spots: { l: LampSpot; t: number; k: string }[] = [], clear = (x: number, z: number, r = .16) => w.here(x, z, 3) && w.waterAt(x, z) === null && w.carriage(x, z) < -.4 && !inWay(x, z, .75 + r) && col.free(x, z, r, H(x, z), 1.6)
  /** The lawn, the paving and the wooden deck of the square lie a little above the surveyed ground. */
  const lift = (x: number, z: number) => z < 648 || z > 710 || x < -259 || x > -199 ? 0 : x > -219 && x < -205 && z > 671 ? .088 : .06
  const glow = (x: number, y: number, z: number, size: number, t: number, seed: number, k: number) => { gp.push(x, y, z); gb.push(size, t, seed, k) }, lamp = (k: 'A' | 'B', x: number, z: number, r: number, i: number, t: number) => { spots.push({ l: { x, z, r, c: [1, .55, .2], i }, t, k }) }
  /** On the square the light spreads from the stand, along the river it goes with the water. */
  const when = (x: number, z: number) => (z > 450 ? Math.min(23, 1 + Math.hypot(x - STAND[0], z - STAND[1]) / 9) : Math.min(23, 2 + Math.max(0, Math.hypot(x + 215, z - 340)) / 10.5)) + R() * 1.6
  const tube = (x: number, z: number, h: number, r = .036 + R() * .022, t = when(x, z)): boolean => { if (!clear(x, z, .1)) return false; const s = R(), y = H(x, z) + lift(x, z); tubes.put(x, y - .02, z, R() * 6.28, r, R() < .28 ? -h : h, t, s); glow(x, y + h - .03, z, .34, t, s, .34); return true }
  const drift = (k: 'A' | 'B', x: number, z: number, n: number, rad = .75, tall = .6) => { let ok = 0; for (let i = 0; i < n * dens + R(); i++) { const a = R() * 6.28, d = Math.sqrt((i + .5) / (n * dens + 1)) * rad; if (tube(x + Math.cos(a) * d, z + Math.sin(a) * d, .2 + R() * .14 + tall * (1 - d / rad) * R())) ok++ } if (ok) lamp(k, x, z, 5.2, .5, when(x, z)) }
  const paper = (x: number, z: number, yaw: number, t = when(x, z)) => { if (!clear(x, z, .12)) return; const s = R(), y = H(x, z) + lift(x, z); tri.put(x, y, z, yaw, .16, .3, t, s); glow(x, y + .14, z, .62, t, s, .2) }
  // ---------------------------------------------------------------- large works
  const cane = (pts: P3[], r: number, o: { pat?: number; layer?: number; t: number; seg?: number; cap?: boolean }) => {
    const n = o.seg ?? (r > .035 ? 9 : 4), s = R(), c: RGB = [s, Math.min(1, o.t / 30), (o.pat ?? 0) / 8], lay = o.layer ?? 1, F: { p: P3; a: P3; b: P3; v: number }[] = []; let v = 0
    pts.forEach((p, i) => { const e = norm([pts[Math.min(i + 1, pts.length - 1)][0] - pts[Math.max(0, i - 1)][0], pts[Math.min(i + 1, pts.length - 1)][1] - pts[Math.max(0, i - 1)][1], pts[Math.min(i + 1, pts.length - 1)][2] - pts[Math.max(0, i - 1)][2]]), up: P3 = Math.abs(e[1]) > .99 ? [1, 0, 0] : [0, 1, 0], b = i ? norm(cross(e, F[i - 1].a)) : norm(cross(e, norm(cross(e, up)))); F.push({ p, a: norm(cross(b, e)), b, v: i ? v += Math.hypot(p[0] - pts[i - 1][0], p[1] - pts[i - 1][1], p[2] - pts[i - 1][2]) : 0 }) })
    const N = (f: typeof F[0], k: number): P3 => { const a = k / n * 6.28319, x = Math.cos(a), y = Math.sin(a); return [f.a[0] * x + f.b[0] * y, f.a[1] * x + f.b[1] * y, f.a[2] * x + f.b[2] * y] }, P = (f: typeof F[0], m: P3): P3 => [f.p[0] + m[0] * r, f.p[1] + m[1] * r, f.p[2] + m[2] * r]
    for (let i = 0; i + 1 < F.length; i++) for (let k = 0; k < n; k++) { const A = F[i], B = F[i + 1], a0 = N(A, k), a1 = N(A, k + 1), b0 = N(B, k), b1 = N(B, k + 1); g.quadN([P(A, a0), P(A, a1), P(B, b1), P(B, b0)], [a0, a1, b1, b0], [k / n, A.v, (k + 1) / n, A.v, (k + 1) / n, B.v, k / n, B.v], c, lay) }
    if (o.cap) { const E = F[F.length - 1]; for (let k = 1; k + 1 < n; k++) g.tri(P(E, N(E, 0)), P(E, N(E, k)), P(E, N(E, k + 1)), c, 3) } return s
  }
  /** A standing cane, drilled, with a light inside. */
  const pole = (x: number, z: number, h: number, r: number, pat: number, t = when(x, z), lean = 0, dir = 0): boolean => { if (!clear(x, z, .12)) return false; const y = H(x, z), X = x + Math.sin(dir) * lean, Z = z + Math.cos(dir) * lean, s = cane([[x, y - .1, z], [X, y + h, Z]], r, { pat, layer: 0, t, cap: true }); for (let k = .6; k < h; k += .9) glow(x + (X - x) * k / h, y + k, z + (Z - z) * k / h, .85, t, s, .085); col.addPost({ x, z, r: r + .03, y0: y - 1, y1: y + h }); return true }
  /** A ball of bent strips with a lamp in it. */
  const ball = (x: number, y: number, z: number, rad: number, n: number, t = when(x, z)) => {
    const m = rad > .5 ? 22 : 12; for (let i = 0; i < n; i++) { const a = R() * 6.28, e = Math.acos(1 - 2 * (i + .5) / n), ax: P3 = [Math.sin(e) * Math.cos(a), Math.cos(e), Math.sin(e) * Math.sin(a)], u = norm(cross(ax, Math.abs(ax[1]) > .9 ? [1, 0, 0] : [0, 1, 0])), v = cross(ax, u); cane(Array.from({ length: m + 1 }, (_, k): P3 => { const q = k / m * 6.28319, c = Math.cos(q) * rad, d = Math.sin(q) * rad; return [x + u[0] * c + v[0] * d, y + u[1] * c + v[1] * d, z + u[2] * c + v[2] * d] }), Math.max(.007, rad * .014), { t, seg: 4 }) }
    const c = Math.max(.05, rad * .13), s = cane([[x, y - c, z], [x, y - c * .4, z], [x, y + c * .4, z], [x, y + c, z]], c * .7, { layer: 3, t, seg: 7, cap: true }); glow(x, y, z, rad * 3, t, s, .2); glow(x, y, z, c * 5, t, s, .7)
  }
  /** A cane bent from one foot to the other. */
  const arch = (a: number[], b: number[], h: number, r: number, t: number, layer = 2, pat = 0): P3[] => { const ya = H(a[0], a[1]), yb = H(b[0], b[1]), p = Array.from({ length: 21 }, (_, i): P3 => { const u = i / 20, e = -Math.cos(u * Math.PI); return [(a[0] + b[0]) / 2 + (b[0] - a[0]) / 2 * e, ya + (yb - ya) * u - .1 + h * Math.sin(u * Math.PI) ** .9, (a[1] + b[1]) / 2 + (b[1] - a[1]) / 2 * e] }); cane(p, r, { t, layer, pat, seg: r > .03 ? 8 : 4 }); return p }
  const watch = (x: number, z: number, tx: number, tz: number) => { if (clear(x, z, .35) && !w.posts.some(p => Math.hypot(p.x - x, p.z - z) < .75)) w.posts.push({ x, z, yaw: Math.atan2(tx - x, tz - z) + (R() - .5) * .5, fest: true }) }
  /** where the shine of each offered candle is kept */ const wicks: number[] = []

  // ================================================================ Hanabata Square
  if (w.here(-240, 680, 30)) {
    // the whirl on the lawn: two arms of cut bamboo around a tower of drilled canes
    { const C = [-241, 682.6], y = H(C[0], C[1]); for (let i = 0; i < 13; i++) { const a = i / 13 * 6.28, r = .95 + .12 * (i % 2); pole(C[0] + Math.cos(a) * r, C[1] + Math.sin(a) * r, 2.2 + i * .155, .05, i % 6, 2 + i * .16, .5, Math.atan2(-Math.cos(a + .9), -Math.sin(a + .9))) } ball(C[0], y + 2.1, C[1], .62, 9, 3); ball(C[0] + .1, y + .75, C[1], .42, 7, 2.6)
      const n = Math.round(330 * dens); for (const arm of [0, 1, 2]) for (let i = 0; i < n; i++) { const u = i / n, a = arm * 2.0944 + u * 6.6, r = 1.75 + u * 4.75, wd = .16 + .3 * u, X = C[0] + Math.cos(a) * r + (R() - .5) * wd * 2, Z = C[1] + Math.sin(a) * r + (R() - .5) * wd * 2; tube(X, Z, .16 + (1 - u) * .42 + R() * .1, .034 + R() * .018, 2.5 + u * 5) }
      for (let k = 0; k < 16; k++) { const a = k * .3927, r = 2.4 + (k % 2) * 2.4; lamp('B', C[0] + Math.cos(a) * r, C[1] + Math.sin(a) * r, 5.5, .42, 3 + (k % 2) * 3) } for (let k = 0; k < 20; k++) { const a = k * .314 + R() * .2, r = 7.4 + R() * 1.3; watch(C[0] + Math.cos(a) * r, C[1] + Math.sin(a) * r, C[0], C[1]) } }
    // the dome on the wooden deck: ribs, two sets of spirals, room to walk in
    { const C = [-212.2, 682], rad = 3.5, y = H(C[0], C[1]) + .06, t = when(C[0], C[1]), S = (a: number, e: number): P3 => [C[0] + Math.cos(a) * Math.cos(e) * rad, y + Math.sin(e) * rad, C[1] + Math.sin(a) * Math.cos(e) * rad], door = (a: number) => Math.abs(Math.sin((a - 2.75) / 2)) < .24 || Math.abs(Math.sin((a + .39) / 2)) < .24
      for (let i = 0; i < 18; i++) { const a = i / 18 * 6.28319, d = door(a); cane(Array.from({ length: 10 }, (_, k) => S(a, (d ? .72 : 0) + ((1.5 - (d ? .72 : 0)) * k / 9))), .024, { t: t + i * .1, layer: 2, seg: 6 }); if (!d) { const f = S(a, 0); col.addPost({ x: f[0], z: f[2], r: .06, y0: y - 1, y1: y + 2 }) } }
      for (const s of [1, -1]) for (let i = 0; i < 16; i++) { const p: P3[] = []; for (let k = 0; k <= 26; k++) { const e = k / 26 * 1.42, a = i / 16 * 6.28319 + s * e * 1.9; if (e < .72 && door(a)) { p.length = 0; continue } p.push(S(a, e)) } if (p.length > 2) cane(p, .009, { t: t + 1, seg: 4 }) }
      for (const e of [.72, 1.05, 1.3]) cane(Array.from({ length: 33 }, (_, k) => S(k / 32 * 6.28319, e)), .014, { t, seg: 5, layer: 2 })
      for (let i = 0; i < 26; i++) { const e = .35 + R() * 1.05, a = R() * 6.28; if (e < .75 && door(a)) continue; const p = S(a, e), k = .97, X = C[0] + (p[0] - C[0]) * k, Z = C[1] + (p[2] - C[1]) * k, s = cane([[X, p[1] - .2, Z], [X, p[1] - .02, Z]], .04, { layer: 3, t: t + R() * 2, seg: 6, cap: true }); glow(X, p[1] - .1, Z, .7, t + 1, s, .3) }
      ball(C[0], y + 2.75, C[1], .4, 8, t); for (let i = 0; i < 46 * dens; i++) { const a = R() * 6.28, r = 2.5 + R() * .7; if (!door(a)) tube(C[0] + Math.cos(a) * r, C[1] + Math.sin(a) * r, .15 + R() * .3) } lamp('B', C[0], C[1], 8, 1.1, t); lamp('B', C[0] + 3, C[1], 6, .5, t); lamp('B', C[0] - 3, C[1], 6, .5, t); for (let k = 0; k < 9; k++) { const a = 1.2 + k * .55; watch(C[0] + Math.cos(a) * 5.2, C[1] + Math.sin(a) * 5.2, C[0], C[1]) } }
    // balls of woven strips along the deck, and a row of canes behind them
    { for (const [x, z, r] of [[-213.6, 691.6, 1.15], [-211.2, 694.6, .8], [-214, 697.6, .95], [-211.6, 701, 1.25], [-214.4, 703.4, .6]]) { const t = when(x, z); if (!clear(x, z, .5)) continue; ball(x, H(x, z) + r + .04, z, r, r > 1 ? 15 : 11, t); col.addPost({ x, z, r: r * .75, y0: H(x, z) - 1, y1: H(x, z) + 2 }); lamp('B', x, z, 5 + r * 1.5, .75, t); drift('B', x + .4, z + r + .5, 7, .7, .25) } for (let i = 0; i < 15; i++) { const u = i / 14; pole(-207.6 - u * 1.6, 688.8 + u * 15.6, 1.6 + .9 * Math.sin(u * 9.4) ** 2 + .3 * u, .05, (i >> 1) % 6) } for (let i = 0; i < 6; i++) watch(-217.6 + R() * .8, 690 + i * 2.5, -212, 690 + i * 2.5) }
    // paper lanterns painted by the city's children, in waves across the north of the lawn
    { const n = Math.round(46 * Math.sqrt(dens)), rows = Math.max(2, Math.round(4 * Math.sqrt(dens))); for (let j = 0; j < rows; j++) for (let i = 0; i < n; i++) { const u = i / n; paper(-249.5 + u * 33, 663.4 + j * .75 + Math.sin(u * 12.6 + j * .5) * .55 + u * 3.2, .52 + (R() - .5) * .5) } for (let i = 0; i < 11; i++) lamp('B', -248 + i * 3.1, 664.6 + i * .3, 5.2, .5, when(-248 + i * 3.1, 664)); for (let i = 0; i < 9; i++) watch(-247 + i * 3.7, 668.7 + i * .35 + R() * .5, -247 + i * 3.7, 664) }
    // the stand where visitors light a candle of their own
    { const [x, z] = STAND, y = H(x, z), yaw = -1.41, c = Math.cos(yaw), s = Math.sin(yaw), W: RGB = [.66, .5, .34]; for (let k = 0; k < TIERS; k++) wood.box(x - s * (k * .26 - .26), y, z - c * (k * .26 - .26), 1.35, .62 + k * .17, .13, yaw, W, L.wood); col.addSeg({ ax: x - c * 1.4, az: z + s * 1.4, bx: x + c * 1.4, bz: z - s * 1.4, y0: y - 1, y1: y + 1.1 }); for (const u of [-1.55, 1.55]) pole(x + c * u, z - s * u, 2.1, .045, 1, .3)
      for (let k = 0; k < TIERS; k++) for (let i = 0; i < ROW; i++) { const u = (i - (ROW - 1) / 2) * .17, X = x + c * u - s * (k * .26 - .26), Z = z - s * u - c * (k * .26 - .26), t = (i * 7 + k * 5) % 11 < 6 ? .1 + R() * 2.4 : NEVER, r = R(), h = .1 + R() * .05; wax.put(X, y + .62 + k * .17, Z, 0, .0135, h, t, r); wicks.push(gb.length + 1); glow(X, y + .64 + k * .17 + h, Z, .3, t, r, .5) } lamp('B', x + s, z + c, 5.5, .8, .5); drift('B', x + c * 2.2, z - s * 2.2, 9); drift('B', x - c * 2.2, z + s * 2.2, 9); watch(x + s * 1.3 + c * .9, z + c * 1.3 - s * .9, x, z); watch(x + s * 1.2 - c * .8, z + c * 1.2 + s * .8, x, z) }
    // around the edge of the square
    for (let i = 0; i < 26; i++) drift('B', -257.6 + i * .06 - (i > 13 ? 1 : 0), 652 + i * 1.95, 7, .6, .4)
  }
  // ================================================================ the promenade in front of the civic hall: an avenue of drilled canes under arches of bent bamboo
  { const e = w.j.edges.findIndex(o => /シンボルプロムナード/.test(w.str(o.n)) && o.p.length > 40), p = e >= 0 ? w.paths[e] : null; if (p) {
    const at = (s: number, u: number): [number, number] => { const o = p.smoothAt(s, 3); return [o[0] + o[3] * u, o[1] - o[2] * u] }; let k = 0
    for (let s = 24; s < p.length - 12; s += 9, k++) { // arches, each of three canes, hung with small balls
      const a = at(s, -5.1), b = at(s, 5.1), t = when(...a); if (s < p.length - 62 && clear(...a, .3) && clear(...b, .3)) { for (const o of [-.45, 0, .45]) arch(at(s + o, -5.1), at(s + o * .3, 5.1), 4.2 - Math.abs(o) * .5, .032, t); const m = arch(at(s, -4.7), at(s, 4.7), 3.75, .012, t, 1); for (const i of [7, 10, 13]) { const q = m[i]; cane([[q[0], q[1] - .42 - (i === 10 ? .15 : 0), q[2]], q], .005, { layer: 5, t, seg: 3 }); ball(q[0], q[1] - .62 - (i === 10 ? .15 : 0), q[2], .2, 6, t) } lamp('B', ...at(s, 0), 8, .55, t); for (const f of [a, b]) col.addPost({ x: f[0], z: f[1], r: .45, y0: H(...f) - 1, y1: H(...f) + 3 }) }
      for (const sd of [-1, 1]) { const n = q.lite ? 5 : 9; for (let i = 0; i < n; i++) { const d = s + 1.4 + i * 6.4 / (n - 1), f = at(d, sd * (5.3 + .25 * Math.sin(i * 1.3 + k))); pole(f[0], f[1], 1.15 + 1.25 * Math.sin((i / (n - 1)) * Math.PI) + .35 * ((i * 7 + k) % 3) / 2, .046 + R() * .012, (k + (sd > 0 ? 3 : 0)) % 6) } drift('B', ...at(s + 2.6, sd * 4.6), 8, .7, .2); drift('B', ...at(s + 6.4, sd * 4.65), 8, .7, .2); if (k % 2 === (sd > 0 ? 1 : 0)) watch(...at(s + 3.4 + R(), sd * 3.1), ...at(s + 4, sd * 5.4)) }
    }
    for (const [s, d] of [[15, -1], [p.length - 60, 1]]) { const [x, z] = at(s, 4.4), o = p.smoothAt(s, 3); if (!clear(x, z, .4)) continue; const y = H(x, z), nx = o[2] * d, nz = o[3] * d; for (const u of [-1.35, 1.35]) wood.cyl(x + nz * u, y, z - nx * u, .05, .05, 2.6, 8, [.36, .43, .17], L.paint); sg.rect(x + nx * .06, y + 1.75, z + nz * .06, 2.6, 1.3, nx, nz, SIGN.board[6], .55); wood.box(x, y + 1.08, z, 1.32, 1.34, .04, Math.atan2(nx, nz), [.2, .15, .1], L.wood); col.addSeg({ ax: x + nz * 1.4, az: z - nx * 1.4, bx: x - nz * 1.4, bz: z + nx * 1.4, y0: y - 1, y1: y + 2.5 }); drift('B', x + nx * .7, z + nz * .7, 9, .8, .2) } } }
  // ================================================================ the Tsuboi river below the long wall
  { const A = [-14, 262], B = [-226, 342], len = Math.hypot(B[0] - A[0], B[1] - A[1]), ux = (B[0] - A[0]) / len, uz = (B[1] - A[1]) / len, nx = -uz, nz = ux // n points towards the river
    let fan = 6; for (let d = 0; d < len; d += 1.5) { const X = A[0] + ux * d, Z = A[1] + uz * d; if (!w.here(X, Z, 5)) continue; let a = -1, b = -1; for (let o = 0; o < 75; o += .5) { const wet = w.waterAt(X + nx * o, Z + nz * o) !== null; if (wet && a < 0) a = o; if (!wet && a >= 0) { b = o; break } } if (a < 0 || b < 0) continue
      // afloat: three winding lines and some that have come loose
      const W = b - a - 2.4; for (let i = 0; i < 26 * dens; i++) { const line = i % 4, o = line < 3 ? .5 + (line - 1) * .3 + .13 * Math.sin(d * .06 + line * 2.1) + (R() - .5) * .05 : R(), dd = d + R() * 1.5, x = A[0] + ux * dd + nx * (a + 1.2 + o * W), z = A[1] + uz * dd + nz * (a + 1.2 + o * W), y = w.waterAt(x, z); if (y === null) continue; const s = R(), t = when(x, z); boats.put(x, y, z, R() * 3, -(.062 + R() * .025), R() < .3 ? .15 : -.15, t, s); glow(x, y + .1, z, -.5, t, s, .3) } if (Math.floor(d / 1.5) % 2 === 0) lamp('A', X + nx * (a + b) / 2, Z + nz * (a + b) / 2, 5, .4, when(X, Z))
      // on both banks, where they are flat enough to set anything down
      for (const [e, dir] of [[a, -1], [b, 1]]) { let n = 0; for (let o = 1.1; o < 13 && n < 3; o += .4) { const x = X + nx * (e + dir * o), z = Z + nz * (e + dir * o); if (w.normalAt(x, z).y < .955 || !clear(x, z)) continue; drift('A', x, z, n ? 5 : 7, .7, .45); n++; o += 2.6; if (n === 1 && Math.floor(d / 1.5) % 7 === (dir > 0 ? 3 : 0)) watch(x + nx * dir * 1.7, z + nz * dir * 1.7, X + nx * (a + b) / 2, Z + nz * (a + b) / 2) } }
      // out in the water: canes in a fan, a paper light at each tip
      if (d >= fan && b - a > 7) { fan = d + 27; const c = a + (b - a) * .5, x = X + nx * c, z = Z + nz * c, y = w.waterAt(x, z); if (y !== null) { const t = when(x, z); for (let i = 0; i < 9; i++) { const f = (i - 4) / 4, h = 3.9 - Math.abs(f) * 1.1, r = f * 3, pts = Array.from({ length: 9 }, (_, k): P3 => { const v = k / 8, o = r * v ** 1.8; return [x + ux * (f * .5 + o), y - .5 + (h + .5) * Math.sin(v * 1.45) / Math.sin(1.45), z + uz * (f * .5 + o)] }); cane(pts, .034, { t, layer: 0, pat: i % 6 }); const q = pts[8]; ball(q[0], q[1] - .2, q[2], .2, 6, t) } for (let k = 0; k < 3; k++) glow(x, y + .5 + k * .9, z, 1.6, t, .5, .1); lamp('A', x, z, 8, .8, t) } } } }
  // ================================================================ Kiyomasa's statue and the slope up to the castle
  { const K = [-207, 344]; if (w.here(K[0], K[1], 20)) { for (const rad of [4.4, 5.6, 6.8]) for (let i = 0; i < 26; i++) { const a = i / 26 * 6.28 + rad; drift('A', K[0] + Math.cos(a) * rad, K[1] + Math.sin(a) * rad, 5, .55, .3) } for (let i = 0; i < 8; i++) { const a = i * .7854 + .3; watch(K[0] + Math.cos(a) * 8.6, K[1] + Math.sin(a) * 8.6, K[0], K[1]) } }
    const near = (p: { nearest(x: number, z: number): { d: number } }) => p.nearest(-257, 213).d, i = w.paths.reduce((b, p, k) => p.length > 120 && near(p) < near(w.paths[b]) ? k : b, 0), e = w.j.edges[i], p = w.paths[i]; if (near(p) < 9) for (let d = 3, n = 0; d < p.length - 3; d += 2.6, n++) for (const sd of [1, -1]) { const o = p.smoothAt(d, 3), off = sd > 0 ? e.cl + e.sw + .5 : -(e.cr + e.sw + .5); drift('A', o[0] + o[3] * off, o[1] - o[2] * off, 6, .55, .4) } }

  // ---------------------------------------------------------------- hand it all over
  tubes.into(group); boats.into(group); tri.into(group); const [stand] = wax.into(group), points = glowPoints(gp, gb), PB = points.geometry.getAttribute('aB') as THREE.BufferAttribute, first = stand ? Array.from({ length: TIERS * ROW }, (_, k) => stand.array[k * 8 + 6]) : [], mine: number[] = []; if (gp.length) group.add(points)
  { const o = meshOf(g.build(), caneMaterial()), a = meshOf(wood.build(), mats.solid), b = meshOf(sg.build(), mats.sign, false); for (const m of [o, a, b]) if (m) group.add(m) }
  const lamps: Record<string, LampSpot[]> = {}; for (const k of ['A', 'B']) STAGES.forEach((t, i) => { const l = spots.filter(s => s.k === k && s.t <= t + (i === 3 ? 9 : 0)).map(s => s.l); if (l.length) lamps[`candle${i + 1}${k}`] = l })
  const write = (k: number, t: number) => { stand.array[k * 8 + 6] = t; stand.needsUpdate = true; PB.array[wicks[k]] = t; PB.needsUpdate = true }
  return {
    group, lamps,
    update(hour, on, px) { group.visible = on; const f = FIRE.uFire.value; f.set(on ? (hour - OPEN) * 60 : -1e3, (hour - CLOSE) * 60); (points.material as THREE.ShaderMaterial).uniforms.uH.value = px; if ((f.x < 0 || f.y > 9) && mine.length) { for (const k of mine) write(k, first[k]); mine.length = 0 } if (!on || f.x < 0 || f.y > 4) return 0; let s = 0; while (s < 4 && f.x >= STAGES[s]) s++; return s },
    stand(x, z, use) {
      if (!group.visible || !stand || Math.hypot(x - STAND[0], z - STAND[1]) > 3) return null; const f = FIRE.uFire.value; if (f.x < 0 && f.x > -60) return 'wait'; if (f.x < 0 || f.y > 0) return null; const k = first.findIndex((t, i) => t === NEVER && !mine.includes(i)); if (k < 0) return 'full'; if (!use) return 'light'; mine.push(k); write(k, f.x); return 'lit'
    },
  }
}
