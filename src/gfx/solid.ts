// Geometry accumulator + the "solid" uber material (vertex colour × texture-array layer) used for everything man-made that is not a facade.
import { Norm8, bytes, col8, f32, u8, u32 } from '../core/grow'
import * as THREE from 'three'
import type { GroundTextures } from '../world/terrain'
import { LEAF, LEAF_PARS } from './leaves'
import { stdMat } from './shared'
export const L = { plain: 0, asphalt: 1, pave: 2, granite: 3, grass: 4, gravel: 5, concrete: 6, stone: 7, dry: 8, tile: 9, plaster: 10, wood: 11, wall: 12, metal: 13, ortho: 14, glow: 15, paint: 16, glass: 17, brick: 18, block: 19, hedge: 20, room: 21, /** pale concrete and speckled granite that come out as bright as the colour asked for */ cast: 22, salt: 23 } as const
export type RGB = [number, number, number]
type P3 = readonly [number, number, number]
export class Geo {
  p = f32(); n = new Norm8(); u = f32(); c = col8(); l = u8(); i = u32()
  get verts() { return this.p.length / 3 }
  private v(x: number, y: number, z: number, nx: number, ny: number, nz: number, u: number, v: number, c: RGB, l: number) {
    const P = this.p, N = this.n, U = this.u, C = this.c, L = this.l; if (P.length + 3 > P.a.length) P.room(3); if (N.length + 3 > N.a.length) N.room(3); if (U.length + 2 > U.a.length) U.room(2); if (C.length + 3 > C.a.length) C.room(3); if (L.length + 1 > L.a.length) L.room(1)
    let k = P.length; P.a[k] = x; P.a[k + 1] = y; P.a[k + 2] = z; P.length = k + 3; k = N.length; N.a[k] = Math.round(nx * 127); N.a[k + 1] = Math.round(ny * 127); N.a[k + 2] = Math.round(nz * 127); N.length = k + 3
    k = U.length; U.a[k] = u; U.a[k + 1] = v; U.length = k + 2; k = C.length; C.a[k] = c[0] * 255; C.a[k + 1] = c[1] * 255; C.a[k + 2] = c[2] * 255; C.length = k + 3; L.a[L.length++] = l
  }
  private six(o: number) { const I = this.i; if (I.length + 6 > I.a.length) I.room(6); const k = I.length, a = I.a; a[k] = o; a[k + 1] = o + 1; a[k + 2] = o + 2; a[k + 3] = o; a[k + 4] = o + 2; a[k + 5] = o + 3; I.length = k + 6 }
  /** a→b→c→d counter-clockwise seen from outside; uv in metres along ab / ad. */
  quad(a: P3, b: P3, c: P3, d: P3, col: RGB, layer = 0, uv?: [number, number, number, number]) {
    const x = b[0] - a[0], y = b[1] - a[1], z = b[2] - a[2], X = d[0] - a[0], Y = d[1] - a[1], Z = d[2] - a[2]; let nx = y * Z - z * Y, ny = z * X - x * Z, nz = x * Y - y * X; const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l
    const o = this.verts, u0 = uv ? uv[0] : 0, v0 = uv ? uv[1] : 0, u1 = uv ? uv[2] : Math.hypot(x, y, z), v1 = uv ? uv[3] : Math.hypot(X, Y, Z)
    this.v(a[0], a[1], a[2], nx, ny, nz, u0, v0, col, layer); this.v(b[0], b[1], b[2], nx, ny, nz, u1, v0, col, layer); this.v(c[0], c[1], c[2], nx, ny, nz, u1, v1, col, layer); this.v(d[0], d[1], d[2], nx, ny, nz, u0, v1, col, layer); this.six(o)
  }
  /** quad with per-corner normals (smooth curved surfaces) */
  quadN(q: [P3, P3, P3, P3], ns: [P3, P3, P3, P3], uv: number[], col: RGB, layer = 0) { const o = this.verts; for (let k = 0; k < 4; k++) { const p = q[k], n = ns[k]; this.v(p[0], p[1], p[2], n[0], n[1], n[2], uv[k * 2], uv[k * 2 + 1], col, layer) } this.six(o) }
  tri(a: P3, b: P3, c: P3, col: RGB, layer = 0) {
    const x = b[0] - a[0], y = b[1] - a[1], z = b[2] - a[2], X = c[0] - a[0], Y = c[1] - a[1], Z = c[2] - a[2]; let nx = y * Z - z * Y, ny = z * X - x * Z, nz = x * Y - y * X; const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l
    const o = this.verts, U = Math.hypot(x, y, z), k = U || 1, t = X * (x / k) + Y * (y / k) + Z * (z / k), h = Math.sqrt(Math.max(0, X ** 2 + Y ** 2 + Z ** 2 - t * t)); this.v(a[0], a[1], a[2], nx, ny, nz, 0, 0, col, layer); this.v(b[0], b[1], b[2], nx, ny, nz, U, 0, col, layer); this.v(c[0], c[1], c[2], nx, ny, nz, t, h, col, layer)
    const I = this.i; if (I.length + 3 > I.a.length) I.room(3); I.a[I.length++] = o; I.a[I.length++] = o + 1; I.a[I.length++] = o + 2
  }
  /** Oriented box: centre x,z, base y, half extents along local x/z, yaw r. faces: which to draw (default all but bottom). */
  box(x: number, y: number, z: number, hx: number, h: number, hz: number, r: number, col: RGB, layer = 0, o: { top?: RGB; topLayer?: number; bottom?: boolean } = {}) {
    const c = Math.cos(r), s = Math.sin(r), t = y + h, q = (a: number, b: number, Y: number): P3 => [x + a * c + b * s, Y, z - a * s + b * c]
    const A = q(-hx, hz, y), B = q(hx, hz, y), C = q(hx, -hz, y), D = q(-hx, -hz, y), a: P3 = [A[0], t, A[2]], b: P3 = [B[0], t, B[2]], e: P3 = [C[0], t, C[2]], d: P3 = [D[0], t, D[2]]
    this.quad(A, B, b, a, col, layer); this.quad(C, D, d, e, col, layer); this.quad(B, C, e, b, col, layer); this.quad(D, A, a, d, col, layer); this.quad(a, b, e, d, o.top ?? col, o.topLayer ?? layer); if (o.bottom) this.quad(D, C, B, A, col, layer)
  }
  cyl(x: number, y: number, z: number, r0: number, r1: number, h: number, seg: number, col: RGB, layer = 0, cap = true) {
    const per = Math.PI * 2 * r0, top: P3 = [x, y + h, z]; let sa = Math.sin(0), ca = Math.cos(0)
    for (let k = 0; k < seg; k++) { const b = (k + 1) / seg * Math.PI * 2, sb = Math.sin(b), cb = Math.cos(b), o = this.verts, u = k / seg * per, U = (k + 1) / seg * per; this.v(x + sa * r0, y, z + ca * r0, sa, 0, ca, u, 0, col, layer); this.v(x + sb * r0, y, z + cb * r0, sb, 0, cb, U, 0, col, layer); this.v(x + sb * r1, y + h, z + cb * r1, sb, 0, cb, U, h, col, layer); this.v(x + sa * r1, y + h, z + ca * r1, sa, 0, ca, u, h, col, layer); this.six(o); if (cap && r1 > .01) this.tri(top, [x + sa * r1, y + h, z + ca * r1], [x + sb * r1, y + h, z + cb * r1], col, layer); sa = sb; ca = cb }
  }
  /** Tube between two points. */
  rod(a: P3, b: P3, r: number, col: RGB, layer = 0, seg = 6) {
    const d = norm([b[0] - a[0], b[1] - a[1], b[2] - a[2]]), up: P3 = Math.abs(d[1]) > .9 ? [1, 0, 0] : [0, 1, 0], s = norm(cross(d, up)), t = cross(s, d), len = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]), f = (q: number): P3 => { const w = q / seg * Math.PI * 2, c = Math.cos(w), n = Math.sin(w); return [s[0] * c + t[0] * n, s[1] * c + t[1] * n, s[2] * c + t[2] * n] }; let A = f(0)
    for (let k = 0; k < seg; k++) { const B = f(k + 1), o = this.verts; this.v(a[0] + B[0] * r, a[1] + B[1] * r, a[2] + B[2] * r, B[0], B[1], B[2], 0, 0, col, layer); this.v(a[0] + A[0] * r, a[1] + A[1] * r, a[2] + A[2] * r, A[0], A[1], A[2], 1, 0, col, layer); this.v(b[0] + A[0] * r, b[1] + A[1] * r, b[2] + A[2] * r, A[0], A[1], A[2], 1, len, col, layer); this.v(b[0] + B[0] * r, b[1] + B[1] * r, b[2] + B[2] * r, B[0], B[1], B[2], 0, len, col, layer); this.six(o); A = B }
  }
  build(): THREE.BufferGeometry | null {
    if (!this.i.length) return null
    const g = new THREE.BufferGeometry(), n = this.verts, I = this.i.done()
    g.setAttribute('position', new THREE.BufferAttribute(this.p.done(), 3)); g.setAttribute('normal', new THREE.BufferAttribute(this.n.done(), 3, true)); g.setAttribute('uv', new THREE.BufferAttribute(this.u.done(), 2))
    g.setAttribute('color', new THREE.BufferAttribute(bytes(this.c), 3, true)); g.setAttribute('aL', new THREE.BufferAttribute(this.l.done(), 1))
    g.setIndex(new THREE.BufferAttribute(n > 65535 ? I : Uint16Array.from(I), 1)); g.computeBoundingSphere(); g.computeBoundingBox()
    this.p = f32(); this.n = new Norm8(); this.u = f32(); this.c = col8(); this.l = u8(); this.i = u32(); return g
  }
}
export const cross = (a: ArrayLike<number>, b: ArrayLike<number>): [number, number, number] => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
export const norm = (a: ArrayLike<number>): [number, number, number] => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l] }
let solid: THREE.MeshStandardMaterial | null = null, decal: THREE.MeshStandardMaterial | null = null
/** Vertex colours are authored in sRGB and linearised in the shader. */
export function solidMaterial(g: GroundTextures): THREE.MeshStandardMaterial {
  return solid ??= make(g)
}
/** Same look, pulled towards the camera: lawns, paths and paving laid over the terrain. */
export function decalMaterial(g: GroundTextures): THREE.MeshStandardMaterial { return decal ??= make(g, { polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 }) }
function make(g: GroundTextures, extra: THREE.MeshStandardMaterialParameters = {}): THREE.MeshStandardMaterial {
  return stdMat({ vertexColors: true, roughness: 1, ...extra }, {
    key: 'solid', uniforms: { ...LEAF, mA: { value: g.matA }, mN: { value: g.matN }, tO: { value: g.ortho } },
    vPars: 'attribute float aL; varying float vL; varying vec2 vU;', vBegin: 'vL=aL; vU=uv;',
    fPars: LEAF_PARS + 'varying float vL; varying vec2 vU; uniform sampler2DArray mA,mN; uniform sampler2D tO; vec3 sN; float sR,sM,sG;\n#ifdef LITE\n#define REL(p) vec4(.5,.5,.85,0.)\n#else\n#define REL(p) texture(mN,p)\n#endif\n',
    color: /* glsl */`
int L=int(vL+.5); vec3 vc=pow(diffuseColor.rgb,vec3(2.2)); sN=vec3(0.,0.,1.); sR=.7; sM=0.; sG=0.; bool bL=L>21; if(bL) L=L==22?6:3; vec3 col=vc; float cdS=distance(vWP,cameraPosition);
if((L>=1&&L<=12)||L==14){ float ly=L==14?5.:float(L-1); float sc=L==9?.62:L==7?.3:L==11?.5:.36; vec2 uv=vU*sc; uv.y=-uv.y; vec3 t=texture(mA,vec3(uv,ly)).rgb; vec4 q=REL(vec3(uv,ly)); float mean=bL?(L==6?.086:.071):L==9?.13:L==7?.16:L==11?.07:L==10?.62:L==6||L==14?.3:L==12?.3:.25;
 col=vc*clamp(t/mean,.25,2.2); sN=vec3(q.xy*2.-1.,1.); sN.y=-sN.y; sR=q.z; if(L==14){ vec3 o=texture2D(tO,(vWP.xz-uMap.xy)*uMap.zw).rgb; o=mix(vec3(.21,.21,.205),o,smoothstep(.03,.17,dot(o,vec3(.3,.6,.1)))); col=o*1.25*clamp(t/mean,.5,1.5); sR=.9; } }
if(L==13){ sR=.38; sM=.75; } if(L==15){ sG=1.; } if(L==16){ sR=.32; } if(L==17){ sR=.06; sM=.4; } if(L==21){ sR=.06; sM=.4; sG=.42*uNight; col=vec3(.03,.034,.036); } // 21: a window that is lit after dark
if(L==18){ // English bond: a course of stretchers, a course of headers
 vec2 q=vU/vec2(.225,.072); float row=floor(q.y),hd=mod(row,2.); q.x=q.x*(1.+hd)+hd*.25; vec2 id=vec2(floor(q.x),row),f=fract(q),fw=max(fwidth(vU)/vec2(.225,.072)*vec2(1.+hd,1.),vec2(1e-4)); vec2 m=vec2(.022*(1.+hd),.075); vec2 e=smoothstep(m-fw,m+fw,f)*(1.-smoothstep(1.-m-fw,1.-m+fw,f)); float br=e.x*e.y,far=smoothstep(.25,.9,max(fw.x,fw.y)); br=mix(br,.84,far); float t=mix(h21(id*.731+3.1),.5,far); vec3 bc=vc*mix(vec3(.62,.58,.6),vec3(1.22,1.16,1.1),t)*(.8+.4*vn(vWP.xz*40.+vWP.y*55.)); col=mix(vec3(.42,.39,.35),bc,br); sR=.86; }
if(L==19){ // hollow concrete blocks, streaked by rain from the top
 vec2 S=vec2(.4,.2),q=vU/S; float row=floor(q.y); q.x+=mod(row,2.)*.5; vec2 id=vec2(floor(q.x),row),f=fract(q),fw=max(fwidth(vU)/S,vec2(1e-4)),m=vec2(.014,.03); vec2 e=smoothstep(m-fw,m+fw,f)*(1.-smoothstep(1.-m-fw,1.-m+fw,f)); float br=mix(e.x*e.y,.92,smoothstep(.2,.8,max(fw.x,fw.y))); col=vc*mix(.62,1.,br)*(.9+.16*h21(id*.37+1.7))*(.82+.36*vn(vU*71.)); float st=vn(vec2(vU.x*4.,vWP.y*.7)); col*=1.-.3*smoothstep(.5,.9,st); col=mix(col,col*vec3(.72,.8,.6),smoothstep(.35,.0,hAG)*.6); sR=.93; }
if(L==20){ // clipped evergreen hedge
 vec2 uv=vU*vec2(1.1,1.3); vec3 t1=texture(mA,vec3(uv,3.)).rgb,t2=texture(mA,vec3(uv.yx*2.3+.37,3.)).rgb; vec4 q=REL(vec3(uv,3.)); float g=dot(t1,vec3(.33))*.6+dot(t2,vec3(.33))*.4,c2=vn(vWP.xz*3.1+vWP.y*2.3); col=mix(vc,vec3(dot(vc,vec3(.33))),.15)*clamp(pow(g/.13,2.4),.1,2.4)*(.3+.75*c2)*(.62+.3*vn(vWP.xz*9.+vWP.y*8.))*vec3(.92,.86,.8); sN=vec3((q.xy*2.-1.)*1.6,1.); sR=.85; wetK*=.12; }
if(L!=15&&L!=17&&L!=21) col*=.86+.22*fbm2(vWP.xz*.5+vWP.y*.7);
#ifndef LITE
if((L==6||L==10||L==12)&&abs(vWN.y)<.5&&envS.a>.05){ // out in the weather: rain marks, a dark foot, some green in the damp
 float al=dot(vWP.xz,normalize(vec2(-vWN.z,vWN.x)+1e-4)), rn=vn(vec2(al*1.9,vWP.y*.23))*.45+vn(vec2(al*8.3,vWP.y*.4+5.))*.55, op=smoothstep(.05,.3,envS.a), d=smoothstep(.5,.85,rn)*.4*op, ft=smoothstep(.9,.0,hAG+.6*vn(vec2(al*2.7,3.))-.2)*step(-.5,hAG)*op; col=mix(col,col*vec3(.52,.5,.45),d); col=mix(col,col*vec3(.52,.56,.42),ft*.65); }
#endif
{ float px=max(length(dFdx(vWP.xz)),length(dFdy(vWP.xz))); if(uLeafS>0.&&L<=12&&vWN.y>.9&&abs(hAG)<.7&&hR.g<1.){ vec4 lf=leaves(vWP.xz,(vWP.xz-uMap.xy)*uMap.zw,.85,px); col=mix(col,lf.rgb,lf.a); sR=mix(sR,.8,lf.a); } }
diffuseColor.rgb=col;`,
    rough: 'roughnessFactor=sR;',
    normal: `metalnessFactor=sM;
#ifndef LITE
 { float k=.8*(1.-smoothstep(15.,70.,cdS)); if(k>.01&&(L>0&&L<13||L==20)){ vec3 dp1=dFdx(vWP),dp2=dFdy(vWP); vec2 d1=dFdx(vU),d2=dFdy(vU); vec3 N=normalize(vWN); vec3 T=dp1*d2.y-dp2*d1.y; T=T-N*dot(N,T); float tl=length(T); if(tl>1e-9){ T/=tl; vec3 B=cross(N,T); vec3 wn=normalize(N+(T*sN.x+B*sN.y)*k); normal=normalize((viewMatrix*vec4(wn,0.)).xyz)*(gl_FrontFacing?1.:-1.); } } }
#endif
`,
    ao: /* glsl */`
#ifdef PROBE
 if(L==17||L==21||L==13){ vec3 V=normalize(vWP-cameraPosition), Nw=normalize(vWN)*(gl_FrontFacing?1.:-1.); float nv=max(dot(-V,Nw),0.); if(L==13){ vec4 e=street(reflect(V,Nw),.42); reflectedLight.indirectSpecular=mix(reflectedLight.indirectSpecular,e.rgb*diffuseColor.rgb*.75,e.a*.8); } else { vec4 e=street(reflect(V,Nw),.04); reflectedLight.indirectSpecular=mix(reflectedLight.indirectSpecular,e.rgb*(.06+.94*pow(1.-nv,4.)),e.a); } }
#endif`,
    emissive: 'totalEmissiveRadiance+=sG*vc*mix(.55,2.2,uNight); { float fl=smoothstep(62.,24.,distance(vWP.xz,vec2(-117.,-45.)))*smoothstep(44.,47.,vWP.y)*uNight; totalEmissiveRadiance+=diffuseColor.rgb*vec3(1.,.86,.62)*fl*(.75-.35*vWN.y); }',
  })
}
export function meshOf(g: THREE.BufferGeometry | null, m: THREE.Material, cast = true): THREE.Mesh | null { if (!g) return null; const o = new THREE.Mesh(g, m); o.castShadow = cast; o.receiveShadow = true; o.matrixAutoUpdate = false; return o }
