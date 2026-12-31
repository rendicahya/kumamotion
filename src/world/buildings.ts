// City buildings: every PLATEAU footprint prism becomes walls (facade array), shopfronts, parapets, roofs, balconies, rooftop plant and signs.
import { ranged } from '../gfx/range'
import * as THREE from 'three'
import facades from '../data/facades.json'
import signs from '../data/signs.json'
import { loadArray, loadTex } from '../core/assets'
import { hash, pointInPoly, rng, toI8 } from '../core/mathx'
import { Norm8, bytes, col8, f32, u32 } from '../core/grow'
import { stdMat } from '../gfx/shared'
import { noRelief } from './terrain'
import { Geo, L, meshOf, type RGB } from '../gfx/solid'
import type { QualityProfile } from '../core/settings'
import type { Collider } from './collide'
import type { Building, Prism, World } from './data'
import type { LampSpot } from './lightmap'
import { INSIDE, loadInside } from './inside'
const CH = 128
const order: string[] = Array.isArray(facades) ? facades as unknown as string[] : (facades as { order: string[] }).order
export const F = (n: string) => Math.max(0, order.indexOf(n))
export type Rect = [number, number, number, number]
export const SIGN = signs as unknown as { w: number; h: number; shops: number; shopF: number[]; blade: Rect[]; fascia: Rect[]; board: Rect[]; sq: Rect[]; banner: Rect[]; goods: Rect[]; price: Rect[]; market: Rect[]; sub: Rect[]; hall: Rect[]; name: Record<string, Rect> }
export class Quads { // generic textured quads: position, normal, uv, tint, layer/seed/use/flag, metres per uv
  p = f32(); n = new Norm8(); u = f32(); c = col8(); a = f32(); m = f32(); i = u32()
  quad(ax: number, az: number, bx: number, bz: number, y0: number, y1: number, nx: number, nz: number, uv: Rect, c: RGB, a: [number, number, number, number], m: [number, number]) {
    const o = this.p.length / 3; this.p.push(ax, y0, az, bx, y0, bz, bx, y1, bz, ax, y1, az)
    for (let k = 0; k < 4; k++) { this.n.push(nx, 0, nz); this.c.push(c[0], c[1], c[2]); this.a.push(...a); this.m.push(...m) }
    this.u.push(uv[0], uv[1], uv[2], uv[1], uv[2], uv[3], uv[0], uv[3]); this.i.push(o, o + 1, o + 2, o, o + 2, o + 3)
  }
  build(): THREE.BufferGeometry | null {
    if (!this.i.length) return null; const g = new THREE.BufferGeometry(), n = this.p.length / 3
    const I = this.i.done(); g.setAttribute('position', new THREE.BufferAttribute(this.p.done(), 3)); g.setAttribute('normal', new THREE.BufferAttribute(this.n.done(), 3, true)); g.setAttribute('uv', new THREE.BufferAttribute(this.u.done(), 2))
    g.setAttribute('color', new THREE.BufferAttribute(bytes(this.c), 3, true)); g.setAttribute('aF', new THREE.BufferAttribute(this.a.done(), 4)); g.setAttribute('aM', new THREE.BufferAttribute(this.m.done(), 2))
    g.setIndex(new THREE.BufferAttribute(n > 65535 ? I : Uint16Array.from(I), 1)); g.computeBoundingSphere(); g.computeBoundingBox(); return g
  }
}
export class SignGeo { // atlas quads, authored as free-standing oriented rectangles
  /** size of the sheet the lettering is cut from */ constructor(readonly W = SIGN.w, readonly H = SIGN.h) {}
  p: number[] = []; n: number[] = []; u: number[] = []; g: number[] = []; i: number[] = []
  /** centre x,y,z; size w,h; facing normal (nx,nz); glow 0..1 */
  rect(x: number, y: number, z: number, w: number, h: number, nx: number, nz: number, r: Rect, glow: number, back = false) {
    const tx = nz, tz = -nx, o = this.p.length / 3, W = this.W, H = this.H, e = .75, u0 = (r[0] + e) / W, u1 = (r[0] + r[2] - e) / W, v0 = (r[1] + e) / H, v1 = (r[1] + r[3] - e) / H
    this.p.push(x - tx * w / 2, y - h / 2, z - tz * w / 2, x + tx * w / 2, y - h / 2, z + tz * w / 2, x + tx * w / 2, y + h / 2, z + tz * w / 2, x - tx * w / 2, y + h / 2, z - tz * w / 2)
    for (let k = 0; k < 4; k++) { this.n.push(nx, 0, nz); this.g.push(glow) } this.u.push(u0, v1, u1, v1, u1, v0, u0, v0); this.i.push(o, o + 1, o + 2, o, o + 2, o + 3); if (back) this.rect(x, y, z, w, h, -nx, -nz, r, glow)
  }
  /** Free quad: a→b along the bottom edge seen from the front, c above b, d above a. */
  quad(a: readonly number[], b: readonly number[], c: readonly number[], d: readonly number[], r: Rect, glow = 0) { const o = this.p.length / 3, W = this.W, H = this.H, e = .75, u0 = (r[0] + e) / W, u1 = (r[0] + r[2] - e) / W, v0 = (r[1] + e) / H, v1 = (r[1] + r[3] - e) / H, x = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], y = [d[0] - a[0], d[1] - a[1], d[2] - a[2]], n = [x[1] * y[2] - x[2] * y[1], x[2] * y[0] - x[0] * y[2], x[0] * y[1] - x[1] * y[0]], l = Math.hypot(...n) || 1; for (const q of [a, b, c, d]) { this.p.push(q[0], q[1], q[2]); this.n.push(n[0] / l, n[1] / l, n[2] / l); this.g.push(glow) } this.u.push(u0, v1, u1, v1, u1, v0, u0, v0); this.i.push(o, o + 1, o + 2, o, o + 2, o + 3) }
  build(): THREE.BufferGeometry | null {
    if (!this.i.length) return null; const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(this.p), 3)); g.setAttribute('normal', new THREE.BufferAttribute(toI8(this.n), 3, true)); g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(this.u), 2)); g.setAttribute('aG', new THREE.BufferAttribute(new Float32Array(this.g), 1)); g.setIndex(this.i); g.computeBoundingSphere(); return g
  }
}
export interface CityMaterials { facade: THREE.MeshStandardMaterial; shop: THREE.MeshStandardMaterial; sign: THREE.MeshStandardMaterial; solid: THREE.MeshStandardMaterial }
export const LIT = { uLit: { value: .3 } } // fraction of occupied rooms with lights on
/** Lettering that glows after dark, on any sheet of plates. */
export const signMaterial = (map: THREE.Texture): THREE.MeshStandardMaterial => stdMat({ map, roughness: .45 }, { key: 'sign', vPars: 'attribute float aG; varying float vG;', vBegin: 'vG=aG;', fPars: 'varying float vG;', emissive: 'totalEmissiveRadiance+=diffuseColor.rgb*vG*uNight*1.25;', wet: .2 })
export async function loadCityMaterials(solid: THREE.MeshStandardMaterial, q: QualityProfile): Promise<CityMaterials> {
  const o = { w: 512, h: 512, layers: order.length }, sh = { layers: SIGN.shops, cols: 2 }
  const [ins, fa, fn, fm, sa, sm, st] = await Promise.all([q.rich ? loadInside() : {}, loadArray('tex/fac_a.webp', { ...o, srgb: true }), q.lite ? noRelief() : loadArray('tex/fac_n.webp', o), loadArray('tex/fac_m.webp', o), loadArray('tex/shop_a.webp', { w: 1024, h: 512, ...sh, srgb: true, scale: q.matScale, half: q.half }), loadArray('tex/shop_m.webp', { w: 512, h: 256, ...sh }), loadTex(q.lite ? 'lite/signs.webp' : 'tex/signs.webp', { srgb: true, aniso: 16 })])
  const room = /* glsl */`
vec3 roomCol(vec2 cell,vec2 f,vec3 d,float seed,float use,out float lit){ // interior mapping: box room behind the pane
 float h=h21(cell+seed*17.3),h2=h21(cell*1.7+seed*3.1); float pl=use<.5?uLit:use<1.5?uLit*.85+.05:uLit*.55; lit=step(h,pl*uNight+.02);
 d.xy/=max(abs(d.xy),vec2(1e-3))*1.; vec3 r=d; return vec3(0); }`
  void room
  const facade = stdMat({ vertexColors: true, roughness: 1 }, {
    key: 'facade', uniforms: { fA: { value: fa }, fN: { value: fn }, fM: { value: fm }, ...LIT },
    vPars: 'attribute vec4 aF; attribute vec2 aM; flat varying vec4 vF; varying vec2 vM; varying vec2 vU;', vBegin: 'vF=aF; vM=aM; vU=uv;',
    fPars: 'flat varying vec4 vF; varying vec2 vM; varying vec2 vU; uniform sampler2DArray fA,fN,fM; uniform float uLit; vec3 fTn; float fR,fG; vec3 fE; vec3 fT;',
    color: /* glsl */`
vec3 N0=normalize(vWN); fT=normalize(cross(vec3(0.,1.,0.),N0)); vec3 V=normalize(vWP-cameraPosition); float ly=floor(vF.x+.5); float cdF=distance(vWP,cameraPosition);
vec2 uv=vec2(vU.x,-vU.y); vec4 mk=texture(fM,vec3(uv,ly)); // R mask, G ao
#ifndef LITE
float vdn=max(-dot(V,N0),.12); { float dp=(1.-texture(fM,vec3(uv,ly)).g)*.12*(1.-smoothstep(20.,60.,cdF)); uv+=vec2(dot(V,fT),-V.y)/vdn*dp/max(vM,vec2(.1)); mk=texture(fM,vec3(uv,ly)); }
vec3 q=texture(fN,vec3(uv,ly)).rgb;
#else
vec3 q=vec3(.5,.5,.8);
#endif
vec3 a=texture(fA,vec3(uv,ly)).rgb; float glass=smoothstep(.72,.9,mk.r), wall=1.-smoothstep(.2,.4,mk.r);
vec3 tint=pow(diffuseColor.rgb,vec3(2.2)); vec3 col=a*mix(vec3(1.),tint,wall); col*=.84+.24*fbm2(vWP.xz*.23+vec2(vWP.y*.11,vF.y*9.)); col*=1.-.22*smoothstep(3.,.0,hAG)*vn(vWP.xz*1.3+vWP.y);
fTn=vec3(q.xy*2.-1.,1.); fR=q.z; fE=vec3(0.); fG=glass;
#ifndef LITE
if(wall>.01){ float al=dot(vWP,fT), old=.35+.9*fract(vF.y*13.7); if(ly==3.||ly==5.||ly==6.||ly==10.) old*=.45; float ed=abs(vF.w)>.01?exp(-max(vF.w-vWP.y,0.)*.42):0., ws=vWP.y*.16+al*.03;
 float run=vn(vec2(al*1.3,ws))*.5+vn(vec2(al*5.7+3.,ws*1.7))*.5, dirt=smoothstep(.42,.86,run+ed*.34)*(.24+.76*ed);
 if(cdF<130.){ float s1=texture(fM,vec3(uv-vec2(0.,.22/vM.y),ly)).r, s2=texture(fM,vec3(uv-vec2(0.,.62/vM.y),ly)).r; dirt+=max(smoothstep(.3,.5,s1),.6*smoothstep(.3,.5,s2))*smoothstep(.45,.8,vn(vec2(al*9.,floor(vWP.y*.3)*7.)))*.7*(1.-smoothstep(90.,130.,cdF)); }
 dirt=min(dirt,1.); col=mix(col,col*vec3(.5,.48,.43),dirt*wall*.62*old);
 float ft=smoothstep(1.5,.0,hAG+.9*vn(vec2(al*2.1,1.))-.35); col=mix(col,col*vec3(.55,.55,.44),ft*wall*.6);
 if((ly==7.||ly==11.||ly==12.)&&cdF<45.){ vec2 kp=vec2(al,vWP.y)+.3*vec2(vn(vWP.yx*3.1),vn(vec2(al,vWP.y)*3.3+7.)); float kf=(fract(vF.y*9.1)<.6?kp.x:kp.y)*.16+vF.y*31.+(vn(kp*vec2(.55,.33)+vF.y*31.)*.6+vn(kp*1.3+3.)*.22)*.24; float ck=1.-smoothstep(.0015,.005+fwidth(kf),abs(fract(kf)-.5)); col*=1.-.42*ck*wall*step(.45,old)*smoothstep(.45,.7,vn(kp*.21+vF.y*17.))*(1.-smoothstep(25.,45.,cdF)); }
 fR=min(1.,fR+.12*dirt*wall); }
#endif
if(glass>.01){ vec2 cu=vec2(uv.x,-uv.y)*2.; vec2 cell=floor(cu),f=fract(cu); vec2 sz=vM*.5; float seed=vF.y; float h=h21(cell+seed*17.3),h2=h21(cell*1.7+seed*31.1);
 vec3 rd=vec3(dot(V,fT)/sz.x,V.y/sz.y,max(-dot(V,N0),.05)/(3.2+3.*h2)); vec3 tt=vec3((rd.x>0.?1.-f.x:f.x)/max(abs(rd.x),1e-4),(rd.y>0.?1.-f.y:f.y)/max(abs(rd.y),1e-4),1./rd.z); float tm=min(tt.x,min(tt.y,tt.z)); vec3 hp=vec3(f,0.)+rd*tm;
 vec3 wc=mix(vec3(.62,.58,.5),vec3(.5,.55,.6),h2)*(.7+.5*h); vec3 rc; if(tm==tt.y) rc=rd.y>0.?vec3(.75):vec3(.28,.22,.17); else if(tm==tt.z){ rc=wc; float fu=step(hp.y,.32+.25*h21(vec2(floor(hp.x*4.),h*50.))); rc=mix(rc,vec3(.2,.17,.14)*(.5+h21(vec2(floor(hp.x*4.),h2*90.))*1.4),fu); } else rc=wc*.82;
 float use=vF.z; float pl=use<.5?uLit:use<1.5?min(1.,uLit*1.1+.04):use<2.5?uLit*.6:uLit*.35; float lit=step(h,pl)*uNight; vec3 lc=use<.5?mix(vec3(1.,.72,.42),vec3(.95,.93,.85),step(.62,h2)):mix(vec3(.86,.95,1.),vec3(1.,.9,.74),step(.7,h2));
 if(tm==tt.y&&rd.y>0.&&use>.5) rc+=lit*5.*step(abs(fract(hp.x*2.)-.5),.12)*step(abs(fract(hp.z*2.5)-.5),.36);
 float hc=h21(cell*2.3+seed*7.), hk=h21(cell*1.3+seed*19.), fold=1., cur=0., lace=0.; vec2 fc=f+rd.xy*(.13/max(-dot(V,N0),.2)); bool bl2=use>.5&&(use<1.5||use>2.5);
 if(bl2){ float dr=hk<.38?0.:hk<.76?.3+.35*hc:1.; cur=step(.86-dr*.85,fc.y)*step(.01,dr); fold=hc<.5?mix(.8+.35*step(.35,fract(fc.y*46.)),1.,smoothstep(14.,45.,cdF)):.97+.05*fc.y; } // roller blinds and slats
 else { float g=hk<.34?0.:hk<.62?.1+.2*hc:.37; cur=step(g,abs(fc.x-.5)); fold=.82+.18*sin(fc.x*88.+4.*sin(fc.x*21.+hk*9.)); lace=(1.-cur)*step(.45,h21(cell*4.1+seed*3.)); } // curtains drawn, half drawn or gathered at the sides; net curtains
 vec3 cc=mix(vec3(.72,.7,.64),vec3(.6,.55,.49)*(.62+.5*h)*mix(vec3(1.),vec3(1.06,.98,.9),h2),step(.7,h2))*fold; if(bl2) cc=mix(vec3(.66,.66,.63),vec3(.5,.53,.55),step(.6,h2))*fold; else if(hc<.22) cc*=mix(vec3(.75,.8,.72),vec3(.95,.72,.6),step(.11,hc));
 vec3 inside=mix(rc*(.35+.9*exp(-hp.z*1.4)),vec3(.74,.73,.7)*(.9+.1*sin(fc.x*120.)),lace*.55); inside=mix(inside,cc,cur); fE=inside*(lit*lc*mix(.95,.42,cur)*(.38+.62*h21(cell*3.1+seed*5.))+uSkyAmb*.10+uSunCol*.012)*glass; col=mix(col,vec3(.02,.025,.028),glass); fR=mix(fR,.05,glass); fTn.xy=mix(fTn.xy,(vec2(h,h2)-.5)*.035,glass); }
diffuseColor.rgb=col;`,
    rough: 'roughnessFactor=fR;',
    normal: '{ float k=(1.-smoothstep(60.,160.,cdF)); vec3 wn=normalize(vWN+(fT*fTn.x+vec3(0.,1.,0.)*fTn.y)*k*1.1); normal=normalize((viewMatrix*vec4(wn,0.)).xyz); metalnessFactor=0.; }',
    emissive: 'totalEmissiveRadiance+=fE;',
    ao: /* glsl */`reflectedLight.indirectDiffuse*=mix(1.,mk.g,.8); if(fG>.01){ vec3 rv=reflect(V,normalize(vWN+(fT*fTn.x+vec3(0.,1.,0.)*fTn.y))); float bl=smoothstep(.5,.0,rv.y-.12+.25*vn(vec2(atan(rv.z,rv.x)*9.,vF.y*20.))); float fr=.09+.91*pow(1.-max(dot(-V,normalize(vWN)),0.),4.); vec3 sk=min(reflectedLight.indirectSpecular/max(.04,.045),vec3(3.))*mix(1.,.28,bl);
#ifdef PROBE
 { vec4 e=street(rv,.03); sk=mix(sk,e.rgb,e.a*.92); }
#endif
 reflectedLight.indirectSpecular=mix(reflectedLight.indirectSpecular,sk*fr,fG); reflectedLight.directSpecular*=1.+2.*fG; }`,
    wet: .5,
  })
  const shop = stdMat({ vertexColors: true, roughness: .6 }, {
    key: 'shop', uniforms: { sA_: { value: sa }, sM_: { value: sm }, ...LIT, ...ins }, vPars: 'attribute vec4 aF; attribute vec2 aM; flat varying vec4 vF; varying vec2 vU; varying vec2 vM;', vBegin: 'vF=aF; vU=uv; vM=aM;',
    fPars: 'flat varying vec4 vF; varying vec2 vU; varying vec2 vM; uniform sampler2DArray sA_,sM_; vec3 sE; float sG,sOp=0.;' + INSIDE,
    color: /* glsl */`vec3 N0=normalize(vWN); vec3 fT=normalize(cross(vec3(0.,1.,0.),N0)); vec3 V=normalize(vWP-cameraPosition); float ly=floor(vF.x+.5); vec2 uv=vec2(vU.x,1.-vU.y); vec3 m=texture(sM_,vec3(uv,ly)).rgb; sG=smoothstep(.6,.9,m.r); vec2 o=vec2(dot(V,fT)/vM.x,-V.y/vM.y)/max(-dot(V,N0),.25)*.9; vec2 u2=clamp(uv+o,vec2(.01,.24),vec2(.99,.97)); vec3 m2=texture(sM_,vec3(u2,ly)).rgb; vec3 a=texture(sA_,vec3(uv,ly)).rgb; if(m2.r>.6) a=mix(a,texture(sA_,vec3(u2,ly)).rgb,sG*.75); vec3 tint=pow(diffuseColor.rgb,vec3(2.2)); a*=mix(tint,vec3(1.),max(sG,step(.05,m.g))); float open=vF.z; sE=a*m.g*mix(.38,1.5,uNight)*mix(1.,open,.8); diffuseColor.rgb=a*mix(1.,.45,sG);
#ifdef PROBE
 { float cd=distance(vWP,cameraPosition), fp=length(fwidth(V))*.6, k=sG*(1.-smoothstep(75.,95.,cd)); if(k>.01){ int id=int(ly); vec3 rd=vec3(dot(V,fT),V.y,max(-dot(V,N0),.04)); vec3 c=room(id,vU*vM,vM,rd,fract(vF.y*7.3+ly*.13),fp,cd); sOp=sKb[id].w; sE=mix(sE,c*(mix(.3,1.05,uNight)*mix(.35,1.,open)+uSkyAmb*.12*envS.a),k); diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.012),k); } }
#endif
`,
    rough: 'roughnessFactor=mix(.72,.07,sG);', normal: 'metalnessFactor=0.;', emissive: 'totalEmissiveRadiance+=sE;', ao: `{ vec3 rv=reflect(V,normalize(vWN)); reflectedLight.indirectSpecular*=mix(1.,2.2,sG)*smoothstep(-.2,.6,rv.y+.25);
#ifdef PROBE
 vec4 e=street(rv,.02); reflectedLight.indirectSpecular=mix(reflectedLight.indirectSpecular,e.rgb*(.05+.95*pow(1.-max(dot(-V,normalize(vWN)),0.),4.)),e.a*sG); reflectedLight.indirectSpecular*=1.-sOp*sG; reflectedLight.directSpecular*=1.-sOp*sG;
#endif
 }`, wet: .3,
  })
  const sign = signMaterial(st)
  return { facade, shop, sign, solid }
}
const PAL: Record<string, RGB[]> = {
  light: [[.95, .94, .91], [.9, .88, .83], [.93, .9, .85], [.86, .87, .87], [.98, .97, .95], [.88, .85, .79]],
  warm: [[.93, .85, .74], [.88, .78, .68], [.95, .9, .8], [.82, .74, .66], [.9, .82, .77]],
  grey: [[.82, .83, .84], [.75, .77, .79], [.88, .89, .9], [.7, .71, .72]],
  /** what street photos show between the white blocks: brown and dark grey tile, beige, dusty pink */
  deep: [[.55, .45, .38], [.44, .36, .31], [.42, .43, .45], [.7, .6, .5], [.78, .66, .6], [.58, .59, .6], [.74, .68, .56], [.36, .35, .35]],
  brick: [[1, 1, 1], [.62, .52, .46], [.5, .42, .38], [.74, .56, .48], [.92, .86, .8], [.84, .72, .66], [1.0, .93, .86]],
}
const pick = <T,>(a: T[], r: number) => a[Math.min(a.length - 1, Math.floor(r * a.length))]
interface Style { front: string; side: string; tint: RGB; use: number; shop: boolean; fh: number }
/** Facades checked against street photos: centre of the building, reach, front, side, colour. */
const SEEN: [number, number, number, string, string, RGB][] = [
  [-270.4, 410.1, 34, 'alcblank', 'alcblank', [.62, .52, .44]], // civic hall: folded walls of brown tile
  [-192.7, 417.7, 8, 'curtainblue', 'curtainblue', [.72, .73, .68]], // International Center: a curve of greenish glass between grey stone
  [-192.3, 444, 8, 'punched', 'punched', [.52, .37, .34]], // the dark red block behind it
  [1396.5, -2421, 12, 'siding', 'siding', [.8, .86, .79]], // Kita-Kumamoto station: pale green weatherboards
  [291, 262, 17, 'ribbon', 'ribbon', [.84, .66, .63]], // pink stone on the corner of Kamitori
  [1920.1, -992.1, 2, 'ribbon', 'ribbon', [.82, .76, .65]], // Kurokami campus from here on: the tan south wing of the library
  [1888.6, -991.8, 2, 'ribbon', 'ribbon', [.88, .85, .78]], [1867.9, -977.2, 2, 'oldconcrete', 'oldconcrete', [.86, .83, .76]],
  [1975.7, -799.4, 2, 'ribbon', 'ribbon', [.7, .52, .47]], // engineering tower: brownish pink between white windows
  [2063.1, -881.5, 2, 'punched', 'punched', [.76, .7, .61]], [2069.5, -811.1, 2, 'punched', 'punched', [.82, .78, .7]], // science, old beige blocks
  [1942.6, -902.5, 2, 'punched', 'punched', [.86, .79, .66]], // head office of 1925
  [2004.6, -728, 2, 'curtainblue', 'curtainblue', [.8, .8, .78]], // FORICO
]
const seenStyle = (st: Style, x: number, z: number): Style => { const q = SEEN.find(q => Math.hypot(q[0] - x, q[1] - z) < q[2]); return q ? { ...st, front: q[3], side: q[4], tint: q[5] } : st }
function styleOf(b: Building, h: number, area: number, r: () => number, name: string): Style {
  const u = b.u, res = u === 1 || u === 2, mix = u === 3 || u === 4 || u === 12, com = u === 5 || u === 15, off = u === 6 || u === 0 || u === 16, hot = u === 7, gov = u === 8 || u === 9
  const wood = b.s === 1 || (b.s === 5 && h < 10)
  if (/鶴屋/.test(name)) return { front: 'department', side: 'department', tint: [.98, .97, .94], use: 3, shop: true, fh: 4.4 }
  if (/市役所|市庁舎/.test(name)) return { front: 'cityhall', side: 'cityhall', tint: [1, 1, 1], use: 1, shop: false, fh: 3.7 }
  if (h > 8 && /警察|裁判所|病院|県庁|庁舎|合同|大学|学校|放送|郵便局|会館|センター/.test(name)) { const f = r() < .6 ? 'ribbon' : 'punched'; return { front: f, side: f, tint: pick(PAL.light, r()), use: 1, shop: false, fh: 3.7 } } // public buildings have windows all round
  if (wood && h < 12) return { front: r() < .32 ? 'machiya' : 'siding', side: 'siding', tint: pick([...PAL.light, ...PAL.warm, [.66, .56, .46], [.55, .57, .58], [.45, .38, .32], [.62, .6, .55]] as RGB[], r()), use: 0, shop: mix || com, fh: 2.9 }
  if (hot) return { front: r() < .6 ? 'hotel' : 'punched', side: 'sideWin', tint: pick([...PAL.warm, ...PAL.light], r()), use: 2, shop: true, fh: 3.1 }
  if (u === 2 || u === 4 || (res && h > 11)) { const br = r() < .38; return { front: br ? 'bricktile' : 'mansion', side: br ? 'bricktile' : 'mansion', tint: pick(br ? PAL.brick : [...PAL.light, ...PAL.warm, ...PAL.deep], r()), use: 0, shop: u === 4, fh: 2.95 } }
  if (res) return { front: r() < .5 ? 'siding' : 'oldconcrete', side: 'siding', tint: pick([...PAL.light, ...PAL.warm], r()), use: 0, shop: false, fh: 2.9 }
  if (gov) return { front: r() < .5 ? 'ribbon' : 'punched', side: 'sideWin', tint: pick(PAL.light, r()), use: 1, shop: false, fh: 3.6 }
  if (com && area > 900) return { front: pick(['department', 'metalpanel', 'fins', 'curtainblue'], r()), side: 'metalpanel', tint: pick([...PAL.light, ...PAL.grey, ...PAL.deep], r()), use: 3, shop: true, fh: 4.2 }
  const f = h > 26 ? pick(['ribbon', 'punched', 'curtainblue', 'darkglass', 'fins', 'ribbon', 'hotel'], r()) : pick(['oldconcrete', 'ribbon', 'punched', 'oldconcrete', 'metalpanel', 'darkglass', 'bricktile', 'ribbon', 'punched', 'curtainblue'], r())
  return { front: f, side: r() < .55 ? 'sideWin' : 'alcblank', tint: pick(f === 'bricktile' ? PAL.brick : [...PAL.light, ...PAL.grey, ...PAL.warm, ...PAL.deep, ...PAL.deep], r()), use: off ? 1 : 3, shop: com || mix || (off && r() < .55), fh: 3.45 }
}
const area2 = (l: number[], st = 4) => { let s = 0; const n = l.length / st; for (let i = 0; i < n; i++) { const j = (i + 1) % n; s += l[i * st] * l[j * st + 1] - l[j * st] * l[i * st + 1] } return s / 2 }
export interface CityOut { group: THREE.Group; lamps: LampSpot[]; roof: Float32Array; roofN: number; entrances: { x: number; z: number; nx: number; nz: number }[]; fronts: Front[] }
/** Street side of a dwelling that has no shop in it. */
export interface Front { ax: number; az: number; bx: number; bz: number; nx: number; nz: number; top: number }
export const LANDMARK = /熊本城|天守|櫓|本丸御殿|長塀|監物/
/** Buildings replaced by hand-modelled landmarks: predicate on name and centroid. */
export async function buildCity(w: World, col: Collider, m: CityMaterials, skip: (name: string, x: number, z: number, b: Building) => boolean, yieldUi: (f: number) => Promise<void>): Promise<CityOut> {
  const chunks = new Map<string, { f: Quads; s: Quads; g: Geo; r: Geo; k: SignGeo }>(), lamps: LampSpot[] = [], entrances: CityOut['entrances'] = [], fronts: Front[] = []
  const chunk = (x: number, z: number) => { const k = Math.floor(x / CH) + ',' + Math.floor(z / CH); let c = chunks.get(k); if (!c) chunks.set(k, c = { f: new Quads(), s: new Quads(), g: new Geo(), r: new Geo(), k: new SignGeo() }); return c }
  const { x0: X0, z0: Z0, x1: X1, z1: Z1 } = w.j, rk = 1 / 1.46, RN = Math.ceil((X1 - X0) * rk), RZ = Math.ceil((Z1 - Z0) * rk), roof = new Float32Array(RN * RZ).fill(-999)
  const raster = (l: number[], t: number) => { let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9; for (let i = 0; i < l.length; i += 4) { x0 = Math.min(x0, l[i]); x1 = Math.max(x1, l[i]); z0 = Math.min(z0, l[i + 1]); z1 = Math.max(z1, l[i + 1]) } for (let j = Math.max(0, Math.floor((z0 - Z0) * rk)); j <= Math.min(RZ - 1, (z1 - Z0) * rk); j++) for (let i = Math.max(0, Math.floor((x0 - X0) * rk)); i <= Math.min(RN - 1, (x1 - X0) * rk); i++) if (pointInPoly((i + .5) / rk + X0, (j + .5) / rk + Z0, l, 4)) { const k = j * RN + i; if (t > roof[k]) roof[k] = t } }
  // which shop goes where: market shops around Kokai, a mix elsewhere, and the least used nearby so that no name repeats down a street
  const DOWN = [0, 1, 2, 3, 4, 5, 10, 11, 12, 13, 15, 16, 17, 18, 24, 26, 27, 28, 29, 31, 33, 35], TOWN = [0, 1, 2, 3, 5, 8, 11, 15, 20, 22, 23, 24, 25, 26, 27, 28, 29, 30, 31, 32, 33, 34, 35], KOKAI = [20, 21, 22, 23, 24, 25, 26, 27, 28, 29, 31, 32, 33, 34, 35, 3, 15, 1], used: { x: number; z: number; k: number }[] = [], RS = rng(77)
  const lane: number[][] = []; w.j.edges.forEach((e, i) => { if (w.str(e.n) === '子飼商店街') for (let s = 0; s <= w.paths[i].length; s += 2) lane.push(w.paths[i].at(s)) })
  const onLane = (x: number, z: number, nx: number, nz: number) => x > 900 && lane.some(o => { const dx = o[0] - x, dz = o[1] - z, d = Math.hypot(dx, dz); return d < 6.5 && (dx * nx + dz * nz) > d * .5 })
  const shopFor = (x: number, z: number, arcade: boolean, shut = false) => { const set = shut ? [6, 6, 7, 34, 19] : x > 1020 && x < 1290 && z > -790 && z < -540 ? KOKAI : arcade ? DOWN : TOWN; let best = set[0], bs = -1; for (let q = 0; q < 9; q++) { const k = set[Math.floor(RS() * set.length)]; let d = 400; for (let i = used.length - 1; i >= 0; i--) if (used[i].k === k) { const e = Math.hypot(used[i].x - x, used[i].z - z); if (e < d) d = e } const v = d + RS() * 30; if (v > bs) { bs = v; best = k } } used.push({ x, z, k: best }); return best }
  const B = w.j.buildings; let t0 = performance.now()
  for (let bi = 0; bi < B.length; bi++) {
    if (performance.now() - t0 > 40) { await yieldUi(bi / B.length); t0 = performance.now() }
    const b = B[bi], id = b.i ?? bi, name = w.str(b.n), r = rng(id * 7919 + 11)
    const ps = b.p.map(p => ({ ...p, l: p.l.map(l => l.map((v, i) => i % 4 < 2 ? v / 100 : v)) })) // cm → m for x,z
    const mainP = ps.reduce((a, p) => Math.abs(area2(a.l[0])) > Math.abs(area2(p.l[0])) ? a : p), ml = mainP.l[0]
    let cx = 0, cz = 0; for (let i = 0; i < ml.length; i += 4) { cx += ml[i]; cz += ml[i + 1] } cx /= ml.length / 4; cz /= ml.length / 4
    if (skip(name, cx, cz, b)) continue
    const A = Math.abs(area2(ml)), H = Math.max(...ps.map(p => p.t)) - mainP.g, st = seenStyle(styleOf(b, H, A, r, name), cx, cz), seed = (id % 997) / 997, C = chunk(cx, cz), blades: { x: number; z: number; nx: number; nz: number; y: number; h: number }[] = []
    for (const p of ps) {
      raster(p.l[0], p.t); const pa = Math.abs(area2(p.l[0])), h = p.t - p.g, house = (b.s === 1 || b.s === 5 || (b.u === 1 && h < 9)) && h < 11.5 && p.l.length === 1 && pa < 320 && pa > 14
      const rect = house ? minRect(p.l[0]) : null, gable = rect && pa / (rect.w * rect.d) > .7, top = gable ? p.t - Math.min(rect.w, rect.d) * .12 : p.t, par = !gable && h > 5 && pa > 25 ? (h > 9 ? 1.0 : .45) : 0
      for (const l of p.l) walls(l, p, top, par)
      if (gable && rect) pitched(rect, top, p, r)
      else { flatRoof(p, top - par, C.r); if (par) parapet(p, top, par, st.tint, C.r); if (h > 6 && pa > 45) plant(p, top - par, pa, h, r) }
    }
    function walls(l: number[], p: Prism, top: number, _par: number) {
      const n = l.length / 4; let longest = 0, li = -1; for (let i = 0; i < n; i++) { const j = (i + 1) % n, d = Math.hypot(l[j * 4] - l[i * 4], l[j * 4 + 1] - l[i * 4 + 1]); if (l[i * 4 + 2] && l[i * 4 + 2] !== 5 && d > longest) { longest = d; li = i } }
      for (let i = 0; i < n; i++) {
        const j = (i + 1) % n, ax = l[i * 4], az = l[i * 4 + 1], bx = l[j * 4], bz = l[j * 4 + 1], f = l[i * 4 + 2], ys = l[i * 4 + 3] / 100, len = Math.hypot(bx - ax, bz - az); if (len < .08) continue
        if (!ys) col.addSeg({ ax, az, bx, bz, y0: p.g - 2, y1: top })
        if (!f) continue
        const dx = (bx - ax) / len, dz = (bz - az) / len, nx = dz, nz = -dx, base = ys || p.g - .6, market = len > 2.4 && !ys && onLane((ax + bx) / 2, (az + bz) / 2, nx, nz), front = (f >= 2 && f <= 4) || market, street = front && !ys
        // seen from outside, left → right runs b → a
        const x0 = bx, z0 = bz, x1 = ax, z1 = az; let y = base
        const shopH = Math.min(4, Math.max(3.1, (top - p.g) / Math.max(1, Math.round((top - p.g) / st.fh)) + .35))
        if (street && top - p.g > 2.6 && len > 2.4 && (st.shop || f === 4 || market)) {
          const np = Math.max(1, Math.round(len / 7.4)), ph = Math.min(shopH, top - p.g)
          for (let k = 0; k < np; k++) { const u0 = k / np, u1 = (k + 1) / np, q = r(), closed = r() < (f === 4 ? .06 : market ? x0 > 1030 && x0 < 1175 ? .22 : .48 : f === 3 ? .12 : .3); const X0 = x0 + (x1 - x0) * u0, Z0 = z0 + (z1 - z0) * u0, X1 = x0 + (x1 - x0) * u1, Z1 = z0 + (z1 - z0) * u1
            const layer = /鶴屋/.test(name) ? 18 : closed ? shopFor(X0, Z0, false, true) : len / np < 3.6 ? pick([8, 9, 19, 6, 1], q) : f === 2 && !market && q < .16 ? pick([14, 8, 9], q * 6) : shopFor(X0, Z0, f === 4)
            const gy = p.g, fh = SIGN.shopF[layer] / 512, v = 1 - fh, a4: [number, number, number, number] = [layer, seed, closed ? 0 : 1, 0]
            if (fh && len / np > 2.5) { // the name board stands proud of the wall and throws a shadow on the window
              const o = .16 + (layer % 3) * .07, e = .04 / (len / np), m2 = (t: number, q: number): [number, number] => [X0 + (X1 - X0) * t + nx * q, Z0 + (Z1 - Z0) * t + nz * q], [ax2, az2] = m2(e, o), [bx2, bz2] = m2(1 - e, o), yb = gy + ph * v, yt = gy + ph, [cx2, cz2] = m2(e, 0), [dx2, dz2] = m2(1 - e, 0), dk: RGB = [.3, .3, .31]
              C.s.quad(X0, Z0, X1, Z1, gy, yb, nx, nz, [0, 0, 1, v], st.tint, a4, [len / np, ph]); C.s.quad(ax2, az2, bx2, bz2, yb, yt, nx, nz, [0, v, 1, 1], st.tint, a4, [len / np, ph])
              C.g.quad([cx2, yb, cz2], [dx2, yb, dz2], [bx2, yb, bz2], [ax2, yb, az2], dk, L.metal); C.g.quad([ax2, yt, az2], [bx2, yt, bz2], [dx2, yt, dz2], [cx2, yt, cz2], dk, L.metal); C.g.quad([cx2, yb, cz2], [ax2, yb, az2], [ax2, yt, az2], [cx2, yt, cz2], dk, L.metal); C.g.quad([bx2, yb, bz2], [dx2, yb, dz2], [dx2, yt, dz2], [bx2, yt, bz2], dk, L.metal)
            } else C.s.quad(X0, Z0, X1, Z1, gy, gy + ph, nx, nz, [0, 0, 1, 1], st.tint, a4, [len / np, ph])
            if (gy > base) C.g.quad([X0, base, Z0], [X1, base, Z1], [X1, gy, Z1], [X0, gy, Z0], [.45, .44, .42], L.concrete)
            const mx = (X0 + X1) / 2 + nx, mz = (Z0 + Z1) / 2 + nz; if (!closed) { lamps.push({ x: mx + nx * 1.5, z: mz + nz * 1.5, r: 8, c: [1, .86, .66], i: f === 4 ? .32 : .5 }); entrances.push({ x: mx + nx * .4, z: mz + nz * .4, nx, nz }) }
            if (!closed && r() < .3 && f !== 4) awning(C.g, X0, Z0, X1, Z1, nx, nz, gy + ph * .77, r) }
          y = p.g + ph; if (top - y > 2.2 && r() < .75) blades.push({ x: r() < .5 ? ax + dx * .25 : bx - dx * .25, z: 0, nx, nz, y, h: top - y }); const last = blades[blades.length - 1]; if (last && last.z === 0) { const atA = Math.abs(last.x - (ax + dx * .25)) < 1e-6; last.z = atA ? az + dz * .25 : bz - dz * .25 }
          if (top - y > 3 && len > 5 && f !== 4 && r() < .4) { const R = pick(SIGN.fascia, r()), W = Math.min(len * .8, 6.5), hh = W * .1875; C.k.rect((ax + bx) / 2 + nx * .14, y + .5 + hh / 2, (az + bz) / 2 + nz * .14, W, hh, nx, nz, R, .8); C.g.box((ax + bx) / 2 + nx * .06, y + .5, (az + bz) / 2 + nz * .06, W / 2 + .05, hh, .06, Math.atan2(nx, nz), [.3, .3, .32], L.metal) }
        } else if (street && (b.u === 2 || b.u === 6 || b.u === 8) && i === li && top - p.g > 8 && len > 6) { // residential / office lobby
          const W = Math.min(8, len * .6), c0 = (len - W) / 2, X = (d: number) => x0 + (x1 - x0) * d / len, Z = (d: number) => z0 + (z1 - z0) * d / len, ph = Math.min(3.6, top - p.g); C.s.quad(X(c0), Z(c0), X(c0 + W), Z(c0 + W), p.g, p.g + ph, nx, nz, [0, 0, 1, 1], st.tint, [b.u === 2 ? 9 : 8, seed, 1, 0], [W, ph]); lamps.push({ x: X(len / 2) + nx * 2, z: Z(len / 2) + nz * 2, r: 7, c: [1, .88, .7], i: .4 })
          for (const [p0, p1] of [[0, c0], [c0 + W, len]]) C.g.quad([X(p0), base, Z(p0)], [X(p1), base, Z(p1)], [X(p1), p.g + ph, Z(p1)], [X(p0), p.g + ph, Z(p0)], st.tint, L.granite); if (p.g > base) C.g.quad([X(c0), base, Z(c0)], [X(c0 + W), base, Z(c0 + W)], [X(c0 + W), p.g, Z(c0 + W)], [X(c0), p.g, Z(c0)], [.45, .44, .42], L.concrete); y = p.g + ph
        } else if (street && top - p.g > 5 && len > 4 && len < 11 && f === 2 && r() < .22) { const ph = 3; C.s.quad(x0, z0, x1, z1, p.g, p.g + ph, nx, nz, [0, 0, 1, 1], st.tint, [19, seed, 1, 0], [len, ph]); if (p.g > base) C.g.quad([x0, base, z0], [x1, base, z1], [x1, p.g, z1], [x0, p.g, z0], [.45, .44, .42], L.concrete); y = p.g + ph }
        if (f >= 1 && f <= 3 && !ys && y < p.g + .5 && len > 2.6 && top - p.g < 12.5 && (b.u < 2 || b.s === 1 || b.s === 5 || b.u === 2)) fronts.push({ ax, az, bx, bz, nx, nz, top })
        if (top - y < .1) continue
        const wide = f === 1 && len > 9 && len > longest * .6 && top - p.g > 7.5 // the long back of a block has windows too, only the short ends stay blank
        const sty0 = (f === 1 && !wide) || f === 5 ? st.side : st.front, sty = market && !/siding|machiya|oldconcrete|mansion|bricktile|punched/.test(sty0) ? 'oldconcrete' : sty0, bay = sty === 'mansion' || sty === 'bricktile' ? 3.4 : sty === 'department' ? 4.5 : 3.1, nb = Math.max(1, Math.round(len / bay)), nf = Math.max(1, Math.round((top - y - .3) / st.fh)), u1 = nb / 2, v1 = nf / 2
        const lay = len < 1.4 ? F('alcblank') : F(sty); C.f.quad(x0, z0, x1, z1, y, top, nx, nz, [0, 0, len < 1.4 ? len / 7 : u1, v1], st.tint, [lay, seed + i * .013, st.use, top], [len / (len < 1.4 ? len / 7 : u1), (top - y) / v1])
        if ((sty === 'mansion' || sty === 'bricktile') && i === li && len > 6 && nf > 1 && b.u !== 1) balcony(x0, z0, x1, z1, nx, nz, y, (top - y) / nf, nf, nb, st.tint)
        else if (f === 1 && len > 4 && nf > 1 && r() < .4) for (let k = 0; k < Math.min(nf, 6); k++) if (r() < .6) { const t = .15 + r() * .7; acUnit(C.g, x0 + (x1 - x0) * t + nx * .2, y + k * (top - y) / nf + .5, z0 + (z1 - z0) * t + nz * .2, Math.atan2(nx, nz)) }
      }
    }
    function balcony(x0: number, z0: number, x1: number, z1: number, nx: number, nz: number, y: number, fh: number, nf: number, nb: number, tint: RGB) {
      const len = Math.hypot(x1 - x0, z1 - z0), a = Math.atan2(nx, nz), mx = (x0 + x1) / 2, mz = (z0 + z1) / 2, glass = r() < .35, D = 1.15
      for (let k = 0; k < nf; k++) { const Y = y + k * fh; C.g.box(mx + nx * D / 2, Y - .14, mz + nz * D / 2, len / 2 - .1, .16, D / 2, a, [tint[0] * .93, tint[1] * .93, tint[2] * .93], L.wall, { bottom: true }); C.g.box(mx + nx * (D - .06), Y + .02, mz + nz * (D - .06), len / 2 - .1, 1.05, .05, a, glass ? [.55, .66, .68] : [tint[0] * .97, tint[1] * .97, tint[2] * .97], glass ? L.glass : L.wall)
        for (let q = 0; q <= nb; q += 2) { const t = q / nb, X = x0 + (x1 - x0) * t, Z = z0 + (z1 - z0) * t; C.g.box(X + nx * D / 2, Y, Z + nz * D / 2, .05, fh - .14, D / 2, a, [tint[0] * .95, tint[1] * .95, tint[2] * .95], L.wall) }
        for (let q = 0; q < nb; q++) { const g = r(); const t = (q + .3 + r() * .4) / nb, X = x0 + (x1 - x0) * t + nx * .75, Z = z0 + (z1 - z0) * t + nz * .75; if (g < .3) { const hue = r(); C.g.box(X, Y + .75, Z, .35 + r() * .4, .75, .02, a, hue < .5 ? [.92, .92, .9] : hue < .7 ? [.45, .55, .75] : hue < .85 ? [.8, .5, .5] : [.75, .75, .5], L.paint) } else if (g < .5) acUnit(C.g, X, Y + .05, Z, a) } }
    }
    function plant(p: Prism, y: number, pa: number, h: number, r: () => number) {
      const l = p.l[0], inside = (x: number, z: number, m: number) => { for (let i = 0; i < 8; i++) if (!pointInPoly(x + Math.cos(i * .785) * m, z + Math.sin(i * .785) * m, l, 4)) return false; return true }; let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9; for (let i = 0; i < l.length; i += 4) { x0 = Math.min(x0, l[i]); x1 = Math.max(x1, l[i]); z0 = Math.min(z0, l[i + 1]); z1 = Math.max(z1, l[i + 1]) }
      let bl = 0, ang = 0; for (let i = 0; i < l.length; i += 4) { const j = (i + 4) % l.length, d = Math.hypot(l[j] - l[i], l[j + 1] - l[i + 1]); if (d > bl) { bl = d; ang = Math.atan2(l[j] - l[i], l[j + 1] - l[i + 1]) } }
      const spot = (m: number): [number, number] | null => { for (let k = 0; k < 14; k++) { const x = x0 + r() * (x1 - x0), z = z0 + r() * (z1 - z0); if (inside(x, z, m)) return [x, z] } return null }
      if (h > 10 && ps.length < 3) { const s = spot(2.6); if (s) { C.r.box(s[0], y, s[1], 1.6 + r(), 2.7, 1.5 + r() * .8, ang, [.82, .81, .78], L.wall, { top: [.55, .55, .54] }); if (r() < .55) { C.r.cyl(s[0], y + 2.9, s[1], .85, .85, 1.5, 12, [.86, .84, .74], L.paint); C.r.cyl(s[0], y + 4.4, s[1], .85, .2, .3, 12, [.86, .84, .74], L.paint) } if (r() < .5) { C.r.rod([s[0] + 1, y + 2.7, s[1]], [s[0] + 1, y + 6.5, s[1]], .03, [.7, .7, .7], L.metal, 4); for (let q = 0; q < 4; q++) C.r.rod([s[0] + .5, y + 5.2 + q * .3, s[1]], [s[0] + 1.5, y + 5.2 + q * .3, s[1]], .015, [.7, .7, .7], L.metal, 3) } } }
      else if (h > 8 && r() < .5) { const s = spot(1.4); if (s) { for (const [a, c] of [[-.7, -.7], [.7, -.7], [.7, .7], [-.7, .7]]) C.r.rod([s[0] + a, y, s[1] + c], [s[0] + a, y + 1.2, s[1] + c], .05, [.5, .5, .5], L.metal, 4); C.r.box(s[0], y + 1.2, s[1], .9, 1.6, .9, ang, [.88, .86, .76], L.paint) } }
      const n = Math.min(9, Math.floor(pa / 70) + 1); for (let k = 0; k < n; k++) { const s = spot(1.1); if (!s) continue; const big = r() < .45; if (big) { C.r.box(s[0], y + .15, s[1], .6 + r() * .5, 1.6, .42, ang, [.8, .8, .77], L.paint, { top: [.35, .35, .36] }) } else acUnit(C.r, s[0], y + .1, s[1], ang) }
    }
    function pitched(q: Rect3, y: number, p: Prism, r: () => number) {
      const tc: RGB = p.c[2] > p.c[0] + 6 ? [.42, .46, .54] : p.c[0] > p.c[2] + 26 ? [.55, .36, .28] : pick([[.36, .37, .4], [.42, .43, .45], [.3, .31, .33], [.47, .44, .42]] as RGB[], r()), o = .45, W = q.w / 2 + o, D = q.d / 2 + o, along = q.w >= q.d, hl = along ? W : D, hw = along ? D : W, rise = Math.max(.7, hw * .48), hip = r() < .45 ? Math.min(hl * .9, hw * .95) : 0
      const c = Math.cos(q.r), s = Math.sin(q.r), P = (a: number, b: number, Y: number): [number, number, number] => { const lx = along ? a : -b, lz = along ? b : a; return [q.x + lx * c + lz * s, Y, q.z - lx * s + lz * c] }, e = y - .1, t = y + rise, gT = st.tint
      const A = P(-hl, hw, e), Bq = P(hl, hw, e), Cq = P(hl, -hw, e), Dq = P(-hl, -hw, e), R0 = P(-hl + hip, 0, t), R1 = P(hl - hip, 0, t), sl = Math.hypot(hw, rise), G = C.r
      G.quad(A, Bq, R1, R0, tc, L.tile, [0, 0, 2 * hl, sl]); G.quad(Cq, Dq, R0, R1, tc, L.tile, [0, 0, 2 * hl, sl])
      if (hip) { G.tri(Bq, Cq, R1, tc, L.tile); G.tri(Dq, A, R0, tc, L.tile) } else { const g1 = P(hl - o, hw - o, y - .1), g2 = P(hl - o, -hw + o, y - .1), gt = P(hl - o, 0, t - .1), h1 = P(-hl + o, hw - o, y - .1), h2 = P(-hl + o, -hw + o, y - .1), ht = P(-hl + o, 0, t - .1); C.g.tri(g1, g2, gt, gT, L.plaster); C.g.tri(h2, h1, ht, gT, L.plaster) }
      G.quad(Dq, Cq, Bq, A, [.55, .5, .45], L.wood); G.rod(R0, R1, .13, [tc[0] * .85, tc[1] * .85, tc[2] * .85], L.plain, 5); for (const [u, v] of [[A, Bq], [Cq, Dq]] as const) G.rod([u[0], u[1] - .02, u[2]], [v[0], v[1] - .02, v[2]], .06, [.35, .33, .32], L.plain, 4)
    }
    // projecting blade signs — the signature of Japanese shopping streets
    for (const s of blades) { const h = Math.min(s.h - .4, 2.6 + r() * 3.2), wd = .75 + r() * .35, y = s.y + .35 + h / 2, R = pick(SIGN.blade, r()), x = s.x + s.nx * (wd / 2 + .3), z = s.z + s.nz * (wd / 2 + .3); if (h < 1.6) continue; C.g.box(x, y - h / 2, z, .11, h, wd / 2, Math.atan2(s.nx, s.nz), [.82, .82, .82], L.paint, { bottom: true }); C.k.rect(x + s.nz * .12, y, z - s.nx * .12, wd - .05, h - .05, s.nz, -s.nx, R, 1); C.k.rect(x - s.nz * .12, y, z + s.nx * .12, wd - .05, h - .05, -s.nz, s.nx, R, 1); if (h > 2.4) lamps.push({ x, z, r: 6, c: [1, .92, .85], i: .12 }); for (const q of [-.35, .35]) C.g.rod([s.x, y + q * h, s.z], [x, y + q * h, z], .03, [.4, .4, .4], L.metal, 4) }
    if ((b.u === 5 || b.u === 6 || b.u === 7) && H > 13 && r() < .3) { const e = frontEdge(ml); if (e && e.len > 7) { const W = Math.min(e.len * .8, 9), hh = W / 2, y = mainP.t + .8 + hh / 2, x = e.x - e.nx * .6, z = e.z - e.nz * .6, R = pick(SIGN.board, r()); C.k.rect(x + e.nx * .16, y, z + e.nz * .16, W, hh, e.nx, e.nz, R, .85); C.r.box(x, y - hh / 2, z, W / 2 + .1, hh, .13, Math.atan2(e.nx, e.nz), [.6, .6, .6], L.metal, { bottom: true }); for (const q of [-.4, 0, .4]) { const X = x + e.nz * W * q, Z = z - e.nx * W * q; C.r.rod([X, mainP.t - 1, Z], [X, y + hh / 2, Z], .07, [.45, .45, .46], L.metal, 4); C.r.rod([X - e.nx * 2, mainP.t - 1, Z - e.nz * 2], [X, y + hh * .2, Z], .06, [.45, .45, .46], L.metal, 4) } } }
  }
  const group = new THREE.Group(); group.name = 'city'
  for (const c of chunks.values()) { for (const [g, mt, cast, rg] of [[c.f.build(), m.facade, true, 0], [c.s.build(), m.shop, false, 600], [c.g.build(), m.solid, true, 400], [c.r.build(), m.solid, true, 0], [c.k.build(), m.sign, false, 650]] as const) { const o = meshOf(g, mt, cast); if (o) group.add(rg ? ranged(o, rg) : o) } }
  return { group, lamps, roof, roofN: RN, entrances, fronts }
}
interface Rect3 { x: number; z: number; w: number; d: number; r: number }
export function minRect(l: number[]): Rect3 {
  let best: Rect3 | null = null, ba = 1e18; const n = l.length / 4
  for (let i = 0; i < n; i++) { const j = (i + 1) % n, dx = l[j * 4] - l[i * 4], dz = l[j * 4 + 1] - l[i * 4 + 1], L0 = Math.hypot(dx, dz); if (L0 < .5) continue; const c = dx / L0, s = dz / L0; let a0 = 1e9, a1 = -1e9, b0 = 1e9, b1 = -1e9; for (let k = 0; k < n; k++) { const a = l[k * 4] * c + l[k * 4 + 1] * s, b = -l[k * 4] * s + l[k * 4 + 1] * c; a0 = Math.min(a0, a); a1 = Math.max(a1, a); b0 = Math.min(b0, b); b1 = Math.max(b1, b) } const A = (a1 - a0) * (b1 - b0); if (A < ba) { ba = A; const a = (a0 + a1) / 2, b = (b0 + b1) / 2; best = { x: a * c - b * s, z: a * s + b * c, w: a1 - a0, d: b1 - b0, r: Math.atan2(-s, c) } } }
  return best ?? { x: l[0], z: l[1], w: 1, d: 1, r: 0 }
}
function frontEdge(l: number[]) { let best = null as null | { x: number; z: number; nx: number; nz: number; len: number; f: number }; const n = l.length / 4; for (let i = 0; i < n; i++) { const j = (i + 1) % n, f = l[i * 4 + 2], dx = l[j * 4] - l[i * 4], dz = l[j * 4 + 1] - l[i * 4 + 1], len = Math.hypot(dx, dz); if (f < 2 || f > 3) continue; if (!best || f * 100 + len > best.f * 100 + best.len) best = { x: (l[i * 4] + l[j * 4]) / 2, z: (l[i * 4 + 1] + l[j * 4 + 1]) / 2, nx: dz / len, nz: -dx / len, len, f } } return best }
function flatRoof(p: Prism, y: number, G: Geo) {
  const v2 = (l: number[]) => { const o: THREE.Vector2[] = []; for (let i = 0; i < l.length; i += 4) o.push(new THREE.Vector2(l[i], l[i + 1])); return o }
  const c = v2(p.l[0]), h = p.l.slice(1).map(v2), all = [c, ...h].flat(), col: RGB = [p.c[0] / 255, p.c[1] / 255, p.c[2] / 255]; let t: number[][]; try { t = THREE.ShapeUtils.triangulateShape(c, h) } catch { return }
  const o = G.verts; for (const v of all) { G.p.push(v.x, y, v.y); G.n.push(0, 1, 0); G.u.push(v.x, v.y); G.c.push(...col); G.l.push(L.ortho) }
  for (const [a, b, d] of t) { const A = all[a], B = all[b], D = all[d], s = (B.x - A.x) * (D.y - A.y) - (D.x - A.x) * (B.y - A.y); if (s > 0) G.i.push(o + a, o + d, o + b); else G.i.push(o + a, o + b, o + d) }
}
function parapet(p: Prism, top: number, h: number, tint: RGB, G: Geo) {
  const T = .18, c: RGB = [tint[0] * .82, tint[1] * .82, tint[2] * .8]
  for (const l of p.l) { const n = l.length / 4, off: [number, number][] = []; for (let i = 0; i < n; i++) { const a = (i + n - 1) % n, b = (i + 1) % n, e1 = nrm(l[i * 4] - l[a * 4], l[i * 4 + 1] - l[a * 4 + 1]), e2 = nrm(l[b * 4] - l[i * 4], l[b * 4 + 1] - l[i * 4 + 1]), mx = -e1[1] - e2[1], mz = e1[0] + e2[0], k = T / Math.max(.35, (1 + e1[0] * e2[0] + e1[1] * e2[1])); off.push([l[i * 4] + mx * k, l[i * 4 + 1] + mz * k]) }
    for (let i = 0; i < n; i++) { const j = (i + 1) % n; if (!l[i * 4 + 2]) continue; const a = [l[i * 4], l[i * 4 + 1]], b = [l[j * 4], l[j * 4 + 1]], oa = off[i], ob = off[j]; G.quad([oa[0], top - h, oa[1]], [ob[0], top - h, ob[1]], [ob[0], top, ob[1]], [oa[0], top, oa[1]], c, L.wall); G.quad([a[0], top, a[1]], [oa[0], top, oa[1]], [ob[0], top, ob[1]], [b[0], top, b[1]], [.72, .72, .7], L.metal) } }
}
const nrm = (x: number, z: number): [number, number] => { const l = Math.hypot(x, z) || 1; return [x / l, z / l] }
function acUnit(G: Geo, x: number, y: number, z: number, a: number) { G.box(x, y, z, .4, .58, .15, a, [.86, .86, .83], L.paint); const nx = Math.sin(a), nz = Math.cos(a); const cx = x + nx * .155 - nz * .08, cz = z + nz * .155 + nx * .08; G.quad([cx - nz * .23, y + .06, cz + nx * .23], [cx + nz * .23, y + .06, cz - nx * .23], [cx + nz * .23, y + .52, cz - nx * .23], [cx - nz * .23, y + .52, cz + nx * .23], [.22, .23, .24], L.plain) }
function awning(G: Geo, X0: number, Z0: number, X1: number, Z1: number, nx: number, nz: number, y: number, r: () => number) {
  const d = .9 + r() * .5, cs: RGB[] = [[.62, .13, .12], [.13, .35, .24], [.15, .22, .42], [.75, .62, .38], [.5, .3, .18]], c = pick(cs, r()), n = 9, st = r() < .5
  for (let k = 0; k < n; k++) { const f = (t: number, o: number, Y: number): [number, number, number] => [X0 + (X1 - X0) * t + nx * o, Y, Z0 + (Z1 - Z0) * t + nz * o], a = .05 + .9 * k / n, b = .05 + .9 * (k + 1) / n, cc: RGB = st && k & 1 ? [.92, .9, .86] : c; G.quad(f(a, d, y - .35), f(b, d, y - .35), f(b, .02, y + .1), f(a, .02, y + .1), cc, L.plain); G.quad(f(b, d, y - .36), f(a, d, y - .36), f(a, .02, y + .09), f(b, .02, y + .09), [cc[0] * .6, cc[1] * .6, cc[2] * .6], L.plain); G.quad(f(a, d, y - .55), f(b, d, y - .55), f(b, d, y - .35), f(a, d, y - .35), cc, L.plain) }
}
export const seedOf = hash
