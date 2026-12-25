// Geometry accumulator + the "solid" uber material (vertex colour × texture-array layer) used for everything man-made that is not a facade.
import { toI8, toU8 } from '../core/mathx'
import * as THREE from 'three'
import type { GroundTextures } from '../world/terrain'
import { stdMat } from './shared'
export const L = { plain: 0, asphalt: 1, pave: 2, granite: 3, grass: 4, gravel: 5, concrete: 6, stone: 7, dry: 8, tile: 9, plaster: 10, wood: 11, wall: 12, metal: 13, ortho: 14, glow: 15, paint: 16, glass: 17, brick: 18, block: 19, hedge: 20 } as const
export type RGB = [number, number, number]
type P3 = readonly [number, number, number]
export class Geo {
  p: number[] = []; n: number[] = []; u: number[] = []; c: number[] = []; l: number[] = []; i: number[] = []
  get verts() { return this.p.length / 3 }
  private v(p: P3, n: P3, u: number, v: number, c: RGB, l: number) { this.p.push(p[0], p[1], p[2]); this.n.push(n[0], n[1], n[2]); this.u.push(u, v); this.c.push(c[0], c[1], c[2]); this.l.push(l) }
  /** a→b→c→d counter-clockwise seen from outside; uv in metres along ab / ad. */
  quad(a: P3, b: P3, c: P3, d: P3, col: RGB, layer = 0, uv?: [number, number, number, number]) {
    const ab = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], ad = [d[0] - a[0], d[1] - a[1], d[2] - a[2]], n = norm(cross(ab, ad)), o = this.verts, U = Math.hypot(...ab), V = Math.hypot(...ad), [u0, v0, u1, v1] = uv ?? [0, 0, U, V]
    this.v(a, n, u0, v0, col, layer); this.v(b, n, u1, v0, col, layer); this.v(c, n, u1, v1, col, layer); this.v(d, n, u0, v1, col, layer); this.i.push(o, o + 1, o + 2, o, o + 2, o + 3)
  }
  /** quad with per-corner normals (smooth curved surfaces) */
  quadN(q: [P3, P3, P3, P3], ns: [P3, P3, P3, P3], uv: number[], col: RGB, layer = 0) { const o = this.verts; for (let k = 0; k < 4; k++) this.v(q[k], ns[k], uv[k * 2], uv[k * 2 + 1], col, layer); this.i.push(o, o + 1, o + 2, o, o + 2, o + 3) }
  tri(a: P3, b: P3, c: P3, col: RGB, layer = 0) { const ab = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], ac = [c[0] - a[0], c[1] - a[1], c[2] - a[2]], n = norm(cross(ab, ac)), o = this.verts, U = Math.hypot(...ab), e = ab.map(v => v / (U || 1)), t = ac[0] * e[0] + ac[1] * e[1] + ac[2] * e[2], h = Math.sqrt(Math.max(0, ac[0] ** 2 + ac[1] ** 2 + ac[2] ** 2 - t * t)); this.v(a, n, 0, 0, col, layer); this.v(b, n, U, 0, col, layer); this.v(c, n, t, h, col, layer); this.i.push(o, o + 1, o + 2) }
  /** Oriented box: centre x,z, base y, half extents along local x/z, yaw r. faces: which to draw (default all but bottom). */
  box(x: number, y: number, z: number, hx: number, h: number, hz: number, r: number, col: RGB, layer = 0, o: { top?: RGB; topLayer?: number; bottom?: boolean } = {}) {
    const c = Math.cos(r), s = Math.sin(r), q = (a: number, b: number, Y: number): P3 => [x + a * c + b * s, Y, z - a * s + b * c], t = y + h
    this.quad(q(-hx, hz, y), q(hx, hz, y), q(hx, hz, t), q(-hx, hz, t), col, layer); this.quad(q(hx, -hz, y), q(-hx, -hz, y), q(-hx, -hz, t), q(hx, -hz, t), col, layer)
    this.quad(q(hx, hz, y), q(hx, -hz, y), q(hx, -hz, t), q(hx, hz, t), col, layer); this.quad(q(-hx, -hz, y), q(-hx, hz, y), q(-hx, hz, t), q(-hx, -hz, t), col, layer)
    this.quad(q(-hx, hz, t), q(hx, hz, t), q(hx, -hz, t), q(-hx, -hz, t), o.top ?? col, o.topLayer ?? layer); if (o.bottom) this.quad(q(-hx, -hz, y), q(hx, -hz, y), q(hx, hz, y), q(-hx, hz, y), col, layer)
  }
  cyl(x: number, y: number, z: number, r0: number, r1: number, h: number, seg: number, col: RGB, layer = 0, cap = true) {
    for (let k = 0; k < seg; k++) { const a = k / seg * Math.PI * 2, b = (k + 1) / seg * Math.PI * 2, A: P3 = [Math.sin(a), 0, Math.cos(a)], B: P3 = [Math.sin(b), 0, Math.cos(b)], per = Math.PI * 2 * r0; this.quadN([[x + A[0] * r0, y, z + A[2] * r0], [x + B[0] * r0, y, z + B[2] * r0], [x + B[0] * r1, y + h, z + B[2] * r1], [x + A[0] * r1, y + h, z + A[2] * r1]], [A, B, B, A], [k / seg * per, 0, (k + 1) / seg * per, 0, (k + 1) / seg * per, h, k / seg * per, h], col, layer); if (cap && r1 > .01) this.tri([x, y + h, z], [x + A[0] * r1, y + h, z + A[2] * r1], [x + B[0] * r1, y + h, z + B[2] * r1], col, layer) }
  }
  /** Tube between two points. */
  rod(a: P3, b: P3, r: number, col: RGB, layer = 0, seg = 6) {
    const d = norm([b[0] - a[0], b[1] - a[1], b[2] - a[2]]), up: P3 = Math.abs(d[1]) > .9 ? [1, 0, 0] : [0, 1, 0], s = norm(cross(d, up)), t = cross(s, d), len = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2])
    for (let k = 0; k < seg; k++) { const f = (q: number): P3 => { const w = q / seg * Math.PI * 2; return [s[0] * Math.cos(w) + t[0] * Math.sin(w), s[1] * Math.cos(w) + t[1] * Math.sin(w), s[2] * Math.cos(w) + t[2] * Math.sin(w)] }, A = f(k), B = f(k + 1); this.quadN([[a[0] + B[0] * r, a[1] + B[1] * r, a[2] + B[2] * r], [a[0] + A[0] * r, a[1] + A[1] * r, a[2] + A[2] * r], [b[0] + A[0] * r, b[1] + A[1] * r, b[2] + A[2] * r], [b[0] + B[0] * r, b[1] + B[1] * r, b[2] + B[2] * r]], [B, A, A, B], [0, 0, 1, 0, 1, len, 0, len], col, layer) }
  }
  build(): THREE.BufferGeometry | null {
    if (!this.i.length) return null
    const g = new THREE.BufferGeometry(), n = this.verts
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(this.p), 3)); g.setAttribute('normal', new THREE.BufferAttribute(toI8(this.n), 3, true)); g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(this.u), 2))
    g.setAttribute('color', new THREE.BufferAttribute(toU8(this.c), 3, true)); g.setAttribute('aL', new THREE.BufferAttribute(new Uint8Array(this.l), 1))
    g.setIndex(new THREE.BufferAttribute(n > 65535 ? new Uint32Array(this.i) : new Uint16Array(this.i), 1)); g.computeBoundingSphere(); g.computeBoundingBox()
    this.p = []; this.n = []; this.u = []; this.c = []; this.l = []; this.i = []; return g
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
    key: 'solid', uniforms: { mA: { value: g.matA }, mN: { value: g.matN }, tO: { value: g.ortho } },
    vPars: 'attribute float aL; varying float vL; varying vec2 vU;', vBegin: 'vL=aL; vU=uv;',
    fPars: 'varying float vL; varying vec2 vU; uniform sampler2DArray mA,mN; uniform sampler2D tO; vec3 sN; float sR,sM,sG;',
    color: /* glsl */`
int L=int(vL+.5); vec3 vc=pow(diffuseColor.rgb,vec3(2.2)); sN=vec3(0.,0.,1.); sR=.7; sM=0.; sG=0.; vec3 col=vc; float cdS=distance(vWP,cameraPosition);
if((L>=1&&L<=12)||L==14){ float ly=L==14?5.:float(L-1); float sc=L==9?.62:L==7?.3:L==11?.5:.36; vec2 uv=vU*sc; uv.y=-uv.y; vec3 t=texture(mA,vec3(uv,ly)).rgb; vec4 q=texture(mN,vec3(uv,ly)); float mean=L==9?.13:L==7?.16:L==11?.07:L==10?.62:L==6||L==14?.3:L==12?.3:.25;
 col=vc*clamp(t/mean,.25,2.2); sN=vec3(q.xy*2.-1.,1.); sN.y=-sN.y; sR=q.z; if(L==14){ vec3 o=texture2D(tO,(vWP.xz-uMap.xy)*uMap.zw).rgb; o=mix(vec3(.21,.21,.205),o,smoothstep(.03,.17,dot(o,vec3(.3,.6,.1)))); col=o*1.25*clamp(t/mean,.5,1.5); sR=.9; } }
if(L==13){ sR=.38; sM=.75; } if(L==15){ sG=1.; } if(L==16){ sR=.32; } if(L==17){ sR=.06; sM=.4; }
if(L==18){ // English bond: a course of stretchers, a course of headers
 vec2 q=vU/vec2(.225,.072); float row=floor(q.y),hd=mod(row,2.); q.x=q.x*(1.+hd)+hd*.25; vec2 id=vec2(floor(q.x),row),f=fract(q),fw=max(fwidth(vU)/vec2(.225,.072)*vec2(1.+hd,1.),vec2(1e-4)); vec2 m=vec2(.022*(1.+hd),.075); vec2 e=smoothstep(m-fw,m+fw,f)*(1.-smoothstep(1.-m-fw,1.-m+fw,f)); float br=e.x*e.y,far=smoothstep(.25,.9,max(fw.x,fw.y)); br=mix(br,.84,far); float t=mix(h21(id*.731+3.1),.5,far); vec3 bc=vc*mix(vec3(.62,.58,.6),vec3(1.22,1.16,1.1),t)*(.8+.4*vn(vWP.xz*40.+vWP.y*55.)); col=mix(vec3(.42,.39,.35),bc,br); sR=.86; }
if(L==19){ // hollow concrete blocks, streaked by rain from the top
 vec2 S=vec2(.4,.2),q=vU/S; float row=floor(q.y); q.x+=mod(row,2.)*.5; vec2 id=vec2(floor(q.x),row),f=fract(q),fw=max(fwidth(vU)/S,vec2(1e-4)),m=vec2(.014,.03); vec2 e=smoothstep(m-fw,m+fw,f)*(1.-smoothstep(1.-m-fw,1.-m+fw,f)); float br=mix(e.x*e.y,.92,smoothstep(.2,.8,max(fw.x,fw.y))); col=vc*mix(.62,1.,br)*(.9+.16*h21(id*.37+1.7))*(.82+.36*vn(vU*71.)); float st=vn(vec2(vU.x*4.,vWP.y*.7)); col*=1.-.3*smoothstep(.5,.9,st); col=mix(col,col*vec3(.72,.8,.6),smoothstep(.35,.0,hAG)*.6); sR=.93; }
if(L==20){ // clipped evergreen hedge
 vec2 uv=vU*vec2(1.1,1.3); vec3 t1=texture(mA,vec3(uv,3.)).rgb,t2=texture(mA,vec3(uv.yx*2.3+.37,3.)).rgb; vec4 q=texture(mN,vec3(uv,3.)); float g=dot(t1,vec3(.33))*.6+dot(t2,vec3(.33))*.4,c2=vn(vWP.xz*3.1+vWP.y*2.3); col=mix(vc,vec3(dot(vc,vec3(.33))),.15)*clamp(pow(g/.13,2.4),.1,2.4)*(.3+.75*c2)*(.62+.3*vn(vWP.xz*9.+vWP.y*8.))*vec3(.92,.86,.8); sN=vec3((q.xy*2.-1.)*1.6,1.); sR=.85; }
if(L!=15&&L!=17) col*=.86+.22*fbm2(vWP.xz*.5+vWP.y*.7);
diffuseColor.rgb=col;`,
    rough: 'roughnessFactor=sR;',
    normal: `metalnessFactor=sM; { float k=.8*(1.-smoothstep(15.,70.,cdS)); if(k>.01&&(L>0&&L<13||L==20)){ vec3 dp1=dFdx(vWP),dp2=dFdy(vWP); vec2 d1=dFdx(vU),d2=dFdy(vU); vec3 N=normalize(vWN); vec3 T=dp1*d2.y-dp2*d1.y; T=T-N*dot(N,T); float tl=length(T); if(tl>1e-9){ T/=tl; vec3 B=cross(N,T); vec3 wn=normalize(N+(T*sN.x+B*sN.y)*k); normal=normalize((viewMatrix*vec4(wn,0.)).xyz)*(gl_FrontFacing?1.:-1.); } } }`,
    emissive: 'totalEmissiveRadiance+=sG*vc*mix(.55,2.2,uNight); { float fl=smoothstep(62.,24.,distance(vWP.xz,vec2(-117.,-45.)))*smoothstep(44.,47.,vWP.y)*uNight; totalEmissiveRadiance+=diffuseColor.rgb*vec3(1.,.86,.62)*fl*(.75-.35*vWN.y); }',
  })
}
export function meshOf(g: THREE.BufferGeometry | null, m: THREE.Material, cast = true): THREE.Mesh | null { if (!g) return null; const o = new THREE.Mesh(g, m); o.castShadow = cast; o.receiveShadow = true; o.matrixAutoUpdate = false; return o }
