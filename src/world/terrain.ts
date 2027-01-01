// Ground: 1 m heightfield in LOD chunks with one splat shader for asphalt, pavement, tactile paving, tram bed, grass, castle stone.
import * as THREE from 'three'
import { lateArray, lateTex, loadArray, loadTex, texOf } from '../core/assets'
import { lean } from '../gfx/release'
import { LEAF, LEAF_PARS } from '../gfx/leaves'
import { U, stdMat } from '../gfx/shared'
import type { World } from './data'
import type { QualityProfile } from '../core/settings'
export interface GroundTextures { matA: THREE.DataArrayTexture; matN: THREE.DataArrayTexture; ortho: THREE.Texture }
/** Stands in for the relief textures, which the short shaders never read. */
export const noRelief = () => new THREE.DataArrayTexture(new Uint8Array(4), 1, 1, 1)
export async function loadGround(q: QualityProfile, world: Promise<World>): Promise<GroundTextures> {
  const o = { w: 1024, h: 1024, layers: 12, scale: q.matScale }
  const view = async () => { const w = await world, url = q.half ? 'lite/ortho.webp' : 'data/ortho.webp'; return w.photo ? texOf(w.photo, { srgb: true }) : w.part ? loadTex(url, { srgb: true, part: w.part }) : lateTex(url, { srgb: true }, 'tex/ortho-s.webp') }
  const [matA, matN, ortho] = await Promise.all([loadArray('tex/mat_a.webp', { ...o, srgb: true, half: q.half }), q.lite ? noRelief() : lateArray('tex/mat_n.webp', o, 'tex/mat_n-s.webp', 32), view()])
  return { matA, matN, ortho }
}
export interface Terrain { group: THREE.Group; /** builds the finest ground around the camera and lets go of what lies far behind */ update(c: THREE.Vector3): void }
export async function buildTerrain(w: World, g: GroundTextures, q: QualityProfile): Promise<Terrain> {
  const C = q.lite ? 192 : 128 /* cells per chunk; larger ones mean fewer draw calls */, n = w.j.nx, nz = w.j.nz, S = w.j.s, { x0, z0 } = w.j, grp = new THREE.Group(); grp.name = 'terrain'
  const splatA = new THREE.Texture(w.splatBmp); splatA.flipY = false; splatA.minFilter = THREE.LinearMipmapLinearFilter; splatA.anisotropy = 8; splatA.colorSpace = THREE.NoColorSpace; splatA.needsUpdate = true; splatA.onUpdate = () => w.splatBmp.close()
  const splatB = w.land ? texOf(w.land) : await loadTex(q.half ? 'lite/splatB.webp' : 'data/splatB.webp', { part: w.part })
  // normals baked from the full-resolution grid so every LOD shades identically
  const nd = new Uint8Array(n * nz * 2)
  for (let j = 0, A = w.h, ny = 200 * S; j < nz; j++) for (let i = 0, k = j * n, up = j ? n : 0, dn = j < nz - 1 ? n : 0; i < n; i++, k++) { const dx = A[i ? k - 1 : k] - A[i < n - 1 ? k + 1 : k], dz = A[k - up] - A[k + dn], L = Math.sqrt(dx * dx + dz * dz + ny * ny); nd[k * 2] = 127.5 + dx / L * 127.5; nd[k * 2 + 1] = 127.5 + dz / L * 127.5 }
  const nt = new THREE.DataTexture(nd, n, nz, THREE.RGFormat); nt.magFilter = THREE.LinearFilter; nt.minFilter = THREE.LinearMipmapLinearFilter; nt.generateMipmaps = true; nt.anisotropy = 8; nt.needsUpdate = true; nt.onUpdate = () => { (nt.image as { data: Uint8Array | null }).data = null }
  U.tRoads.value = splatA; U.tLand.value = splatB
  const mat = groundMaterial({ tA: { value: splatA }, tB: { value: splatB }, tN: { value: nt }, tO: { value: g.ortho }, mA: { value: g.matA }, mN: { value: g.matN } })
  const idxFor = (st: number) => { // grid + skirt
    const m = C / st, row = m + 1, idx: number[] = []; const v = (x: number, y: number) => y * row + x
    for (let y = 0; y < m; y++) for (let x = 0; x < m; x++) { const a = v(x, y), b = v(x + 1, y), c = v(x, y + 1), d = v(x + 1, y + 1); if ((x + y) & 1) idx.push(a, c, b, b, c, d); else idx.push(a, c, d, a, d, b) }
    const base = row * row, ring: number[] = []; for (let x = 0; x < m; x++) ring.push(v(x, 0)); for (let y = 0; y < m; y++) ring.push(v(m, y)); for (let x = m; x > 0; x--) ring.push(v(x, m)); for (let y = m; y > 0; y--) ring.push(v(0, y))
    ring.forEach((r, i) => { const e = (i + 1) % ring.length; idx.push(r, ring[e], base + i, ring[e], base + e, base + i) })
    return { idx: new THREE.BufferAttribute(new Uint16Array(idx), 1), ring, row }
  }
  const lods = [1, 2, 8].map(st => ({ st, ...idxFor(st) })), at = q.lite ? [0, 130, 260] : [0, 90 * q.lodK, 340 * q.lodK]
  const shape = (ci: number, cj: number, li: number) => {
    const { st, idx, ring, row } = lods[li], cx = (ci + .5) * C * S + x0, cz = (cj + .5) * C * S + z0, pos = new Float32Array((row * row + ring.length) * 3); let mn = 1e9, mx = -1e9
    for (let y = 0; y < row; y++) for (let x = 0; x < row; x++) { const i = Math.min(n - 1, ci * C + x * st), j = Math.min(nz - 1, cj * C + y * st), h = w.h[j * n + i] / 100, k = (y * row + x) * 3; pos[k] = (i + .5) * S + x0 - cx; pos[k + 1] = h; pos[k + 2] = (j + .5) * S + z0 - cz; if (h < mn) mn = h; if (h > mx) mx = h }
    ring.forEach((r, i) => { const k = (row * row + i) * 3; pos[k] = pos[r * 3]; pos[k + 1] = pos[r * 3 + 1] - (st > 1 ? 1.5 : .6); pos[k + 2] = pos[r * 3 + 2] })
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setIndex(idx)
    const nn = new Int8Array(pos.length); for (let i = 1; i < nn.length; i += 3) nn[i] = 127; geo.setAttribute('normal', new THREE.BufferAttribute(nn, 3, true))
    geo.boundingBox = new THREE.Box3(new THREE.Vector3(-C * S / 2, mn - 1.5, -C * S / 2), new THREE.Vector3(C * S / 2, mx, C * S / 2)); geo.boundingSphere = geo.boundingBox.getBoundingSphere(new THREE.Sphere()); return { geo, rise: mx - mn }
  }
  // The finest level holds most of the ground's memory and is only ever seen close by, so it is made when the camera comes near.
  const tiles: { ci: number; cj: number; x: number; z: number; me: THREE.Mesh; rough: THREE.BufferGeometry }[] = []
  for (let cj = 0; cj * C < nz - 1; cj++) for (let ci = 0; ci * C < n - 1; ci++) {
    const lod = new THREE.LOD(), x = (ci + .5) * C * S + x0, z = (cj + .5) * C * S + z0, mid = shape(ci, cj, 1), low = shape(ci, cj, 2)
    ;[mid, mid, low].forEach(({ geo, rise }, li) => { const me = new THREE.Mesh(geo, mat); me.receiveShadow = true; me.castShadow = rise > 5 && li < 2; me.matrixAutoUpdate = false; lod.addLevel(me, at[li], .05); if (!li) tiles.push({ ci, cj, x, z, me, rough: geo }) })
    lod.position.set(x, 0, z); lod.updateMatrix(); lod.updateMatrixWorld(true); lod.matrixAutoUpdate = false; lod.children.forEach(c => { c.updateMatrix(); c.updateMatrixWorld(true) }); grp.add(lod)
  }
  const last = new THREE.Vector3(1e9, 0, 0), need = at[1] * 1.05 + 12
  return { group: grp, update(c) {
    if (Math.hypot(c.x - last.x, c.y - last.y, c.z - last.z) < 6) return; last.copy(c)
    for (const o of tiles) { const d = Math.hypot(o.x - c.x, o.z - c.z), fine = o.me.geometry !== o.rough; if (!fine && d < need) o.me.geometry = lean(shape(o.ci, o.cj, 0).geo); else if (fine && d > need + 260) { o.me.geometry.setIndex(null).dispose(); /* the index is shared with the other tiles */ o.me.geometry = o.rough } }
  } }
}
function groundMaterial(u: Record<string, THREE.IUniform>): THREE.MeshStandardMaterial {
  return stdMat({ roughness: 1, metalness: 0 }, {
    key: 'ground', uniforms: { ...u, ...LEAF },
    fPars: LEAF_PARS + /* glsl */`
uniform sampler2D tA,tB,tN,tO; uniform sampler2DArray mA,mN;
vec3 gN; float gR,tarF=0.;
#ifdef LITE
vec4 M(float l,vec2 uv,out vec3 n){ n=vec3(0.,0.,.8); return vec4(texture(mA,vec3(uv,l)).rgb,.8); }
vec3 untile(float l,vec2 uv,out vec3 n){ return M(l,uv,n).rgb; }
#else
vec4 M(float l,vec2 uv,out vec3 n){ vec3 a=texture(mA,vec3(uv,l)).rgb; vec4 q=texture(mN,vec3(uv,l)); n=vec3(q.xy*2.-1.,q.z); return vec4(a,q.z); }
vec3 untile(float l,vec2 uv,out vec3 n){ vec3 n1,n2; vec4 a=M(l,uv,n1),b=M(l,uv.yx*.37+vec2(.31,.67),n2); float k=smoothstep(.35,.65,vn(uv*.6)); n=mix(n1,n2,k*.8); return mix(a.rgb,b.rgb,k*.8); }
#endif
`,
    color: /* glsl */`
vec2 guv=(vWP.xz-uMap.xy)*uMap.zw; vec3 sA=(texture2D(tA,guv).rgb-.5)*12.; vec3 sB=texture2D(tB,guv).rgb;
vec2 nn=texture2D(tN,guv).xy*2.-1.; vec3 gW=normalize(vec3(nn.x,sqrt(max(.02,1.-dot(nn,nn))),nn.y));
vec3 orth=texture2D(tO,guv).rgb; float cd=distance(vWP,cameraPosition); float aa=max(fwidth(sA.r),.03);
float dc=sA.r, dr=sA.g; float car=smoothstep(-aa,aa,dc), rd=smoothstep(-.12,.12,dr), tram=smoothstep(-.05,.05,sA.b);
float arc=smoothstep(.72,.78,sB.b), lot=smoothstep(.45,.5,sB.b)*(1.-smoothstep(.55,.65,sB.b));
float prox=sB.b<.44?sB.b/.43:0.; float tuft=(vn(vWP.xz*7.3)*.55+vn(vWP.xz*17.)*.45-.5)*(1.-smoothstep(18.,60.,cd)); float grass=smoothstep(.3,.55,sB.r+(vn(vWP.xz*1.7)-.5)*.35+tuft*.42), sand=smoothstep(.3,.6,sB.g);
{ vec2 q=abs(vWP.xz-vec2(-479.,-137.))/vec2(82.,108.); float lawn=(1.-smoothstep(.93,1.02,max(q.x,q.y)+(vn(vWP.xz*.12)-.5)*.1))*(1.-rd); grass=max(grass,lawn*(.55+.45*smoothstep(.2,.45,fbm2(vWP.xz*.05)))); sand*=1.-lawn*.85; } // Ninomaru is one wide lawn; the winter aerial photo reads as bare soil
float macro=fbm2(vWP.xz*.09), fine=vn(vWP.xz*3.1);
vec3 n0,n1; vec3 col; vec3 dn;
// private ground: worn concrete / gravel tinted by the aerial photo
float lum=dot(orth,vec3(.3,.5,.2)); vec3 tint=clamp(orth/max(lum,.02),.75,1.3);
{ col=untile(5.,vWP.xz*.28,n0)*1.05*mix(vec3(1),tint,.6)*mix(.8,1.15,macro); dn=n0; gR=.92;
 float zn=vn(vWP.xz*.055+11.3), zg=vn(vWP.xz*.047+31.7); vec3 n2; vec3 gv=untile(4.,vWP.xz*.55,n2)*vec3(.98,.97,.95); float cc=smoothstep(.5,.56,zn), gr=smoothstep(.56,.6,zg)*(1.-cc); // some yards are poured concrete, some gravel, with weeds along the edges
 vec3 cn=vec3(dot(col,vec3(.333)))*vec3(1.5,1.46,1.38); vec2 sl=abs(fract(vWP.xz*mat2(.96,.28,-.28,.96)*.33)-.5); cn*=1.-.22*smoothstep(.488,.496,max(sl.x,sl.y))*(1.-smoothstep(20.,50.,cd)); col=mix(col*vec3(1.12,1.08,1.02),cn,cc); col=mix(col,gv,gr); dn=mix(dn,n2,gr);
 float wd=.8*smoothstep(.64,.86,vn(vWP.xz*1.9)*.45+vn(vWP.xz*8.7)*.3+prox*.42)*step(.05,prox); if(wd>.01){ vec3 n3; col=mix(col,untile(3.,vWP.xz*.6,n3)*vec3(.8,.92,.6)*uGrass.rgb,wd*.85); dn=mix(dn,n3,wd); } }
if(sand>.01){ vec3 c=untile(4.,vWP.xz*.3,n1)*mix(.85,1.1,macro)*vec3(1.05,1.,.92); col=mix(col,c,sand); dn=mix(dn,n1,sand); }
if(grass>.01){ vec3 a=untile(3.,vWP.xz*.42,n1); vec3 n2; vec3 b=untile(7.,vWP.xz*.35,n2); float dry=smoothstep(.42,.75,macro+.12*fine+uGrass.w); vec3 c=mix(a*vec3(.82,.95,.62),b*vec3(.95,.92,.72),dry*.65)*mix(.8,1.15,fine); c=mix(c,c*clamp(orth/max(vec3(.12),vec3(.16)),.6,1.5),.25)*uGrass.rgb; col=mix(col,c,grass); dn=mix(dn,mix(n1,n2,dry*.65),grass); gR=mix(gR,.95,grass); }
if(lot>.01){ vec3 c=untile(0.,vWP.xz*.33,n1)*.85; col=mix(col,c,lot*(1.-grass)); dn=mix(dn,n1,lot*(1.-grass)); }
// pavement
float pave=rd*(1.-car)*(1.-arc);
if(pave>.01){ vec2 p=vWP.xz; vec4 t=M(1.,p*.42,n1); vec3 c=mix(t.rgb,vec3(dot(t.rgb,vec3(.333)))*vec3(1.04,1.,.95),.45)*.8; float mj=smoothstep(.75,1.4,dr+dc+3.2); c=mix(c,c*vec3(1.05,.98,.9),mj*.5)*mix(.86,1.08,macro);
 float ty=-dc; // the map of the roads has two texels to the metre: evened out along the kerb, or everything that follows it would waver
#ifndef LITE
 if(ty>.4&&ty<1.9){ vec2 gu=uMap.zw; float s4=0.; for(int i=0;i<8;i++){ float a=float(i)*.7854+.39; s4+=texture2D(tA,guv+vec2(cos(a),sin(a))*(i%2==0?1.5:.8)*gu).r; } float sm=-(s4*.125-.5)*12.; ty=mix(ty,sm,smoothstep(.45,.2,abs(sm-ty))); }
#endif
 float te=max(fwidth(ty),.004), strip=smoothstep(.95-te,.95+te,ty)*(1.-smoothstep(1.27-te,1.27+te,ty))*smoothstep(.45,.6,dr); // yellow tactile paving
 if(strip>.0){ vec2 q=fract(p*vec2(3.3333))*5.; vec2 f=fract(q)-.5; float d=smoothstep(.34,.22,length(f)); vec3 y=vec3(.78,.55,.07)*mix(.72,1.,macro)*(.86+.2*d); c=mix(c,y,strip*.93); n1.xy+=f*d*strip*2.2*(1.-smoothstep(8.,25.,cd)); }
 float jt=1.-smoothstep(.0,.05,abs(ty-.17)); c*=1.-.25*jt;
 if(p.x>868.&&p.x<1366.&&p.y>-2336.&&p.y<-1768.){ c=untile(0.,p*.36,n1); c=vec3(dot(c,vec3(.333)))*vec3(1.1,1.07,1.)*mix(.88,1.1,macro); } // paths in the Tsuboi river park are plain worn asphalt
 else if(p.y<-1500.||(p.x>905.&&p.x<1262.&&p.y>-742.&&p.y<-492.)){ c=untile(0.,p*.36,n1); c=vec3(dot(c,vec3(.333)))*vec3(.62,.605,.585)*mix(.85,1.1,macro); c=mix(c,vec3(.6,.42,.07),strip*.9*step(p.y,-1500.)); } // so are the lanes of Kokai market and the pavements out north
 else if(p.y<280.&&p.y>-60.&&abs(dot(p,vec2(.956,.294))-384.5)<11.) c=vec3(dot(t.rgb,vec3(.333)))*vec3(1.2,1.14,1.03); // cream paving beside the Kamitori arcade
 else if(abs(p.x-585.)<30.&&abs(p.y+322.)<26.) c*=vec3(.74,.62,.54); // dark brown bricks in front of Fujisakigu-mae station
 col=mix(col,c,pave); dn=mix(dn,n1,pave); gR=mix(gR,.86,pave); grass*=1.-pave; }
if(arc>.01){ vec2 p=vWP.xz; vec4 t=M(2.,p*.5,n1); float g0=dot(t.rgb,vec3(.333)), s; vec3 c;
 if(p.y<300.){ s=dot(p,vec2(.294,-.956)); c=mix(g0*vec3(1.22,1.15,1.03),g0*vec3(.4,.36,.33)*(1.+step(.94,fract(s/3.4))),smoothstep(2.35,2.45,dr)); c*=1.-.35*(1.-smoothstep(.04,.1,abs(dr-2.4))); } // Kamitori: a dark strip down the middle between cream paving
 else if(p.y>690.&&p.x<150.){ s=p.x; c=g0*mix(vec3(.98,.97,.92),vec3(.64,.68,.64),smoothstep(1.7,1.8,dr)); c*=1.-.42*step(.87,fract(s/7.8)); } // Sunroad: grey-green with darker cross bands
 else { s=dot(p,vec2(.42,-.906)); float u=dot(p,vec2(.906,.42)); vec2 q=floor(vec2(s,u)/2.4); float h=h21(q); c=p.y<520.?g0*mix(vec3(1.12,.96,.78),vec3(.82,.64,.5),step(.55,fract(s/9.6))*.8+.2*h):g0*mix(vec3(.78,.77,.75),vec3(1.12,1.1,1.05),step(.86,fract((s+u)/6.))); } // Shimotori: tan and brown tiles, grey with pale diagonals further south
 col=mix(col,c,arc); dn=mix(dn,n1*.6,arc); gR=mix(gR,.5,arc); grass*=1.-arc; }
// asphalt with patches, wheel polish, oil and gutter
if(car>.0){ vec3 c=untile(0.,vWP.xz*.36,n1); vec2 pg=vWP.xz*vec2(.11,.17); float pt=step(.63,vn(floor(pg)+.5)); c*=mix(.8,1.12,macro)*mix(1.,.8,pt*.7); c=mix(c,vec3(dot(c,vec3(.333)))*vec3(1.02,1.,.97),.88)*.56; c*=.92+.14*fine;
 { vec2 q=vWP.xz-vec2(174.,431.); float u=dot(q,vec2(-.952,-.306)), v=dot(q,vec2(.306,-.952)); if(u>0.&&u<119.&&abs(v)<8.){ vec4 t=M(1.,vWP.xz*.42,n1); c=vec3(dot(t.rgb,vec3(.333)))*vec3(.86,.62,.54)*mix(.85,1.1,macro); } } // Shiromi-cho street is laid in brown brick
#ifndef LITE
 vec2 kp=vWP.xz+.22*vec2(vn(vWP.xz*5.3),vn(vWP.xz*5.3+7.)); float kf=vn(kp*.47)*.6+vn(kp*1.21+3.)*.4, near=1.-smoothstep(30.,80.,cd), crack=1.-smoothstep(.0,.011+fwidth(kf),abs(kf-.5)); c*=1.-.3*crack*smoothstep(.55,.66,macro)*smoothstep(.35,.6,vn(vWP.xz*.6+5.))*(1.-smoothstep(20.,50.,cd));
 { vec2 pe=(.5-abs(fract(pg)-.5))/vec2(.11,.17); float jo=1.-smoothstep(.02,.05+fwidth(pe.x)+fwidth(pe.y),min(pe.x,pe.y)); c*=1.-.3*jo*pt*near; // the cut around a mended stretch
  float sf=vn(vWP.xz*.21+40.)*.7+vn(vWP.xz*.63+9.)*.3, tar=1.-smoothstep(.006,.011+fwidth(sf)*.7,abs(sf-.52)); tar*=smoothstep(.56,.66,vn(vWP.xz*.031+70.)); c=mix(c,vec3(.028),tar*.75*near); tarF=tar*near; // cracks closed with tar
  float tk=min(min(abs(dc-1.),abs(dc-2.45)),min(abs(dc-4.1),abs(dc-5.5)))+(vn(vWP.xz*.5)-.5)*.35; c*=mix(1.,.86,(1.-smoothstep(.1,.42,tk))*smoothstep(.25,.6,macro)); // polished by wheels
  float ol=smoothstep(.35,.05,abs(dc-1.72)+(vn(vWP.xz*.9)-.5)*.5)*smoothstep(.62,.8,vn(vWP.xz*3.7)*.6+vn(vWP.xz*.17)*.4); c*=1.-.35*ol*near; }
#endif
 float gut=smoothstep(.42,.38,dc)*smoothstep(-.02,.02,dc)*smoothstep(.4,.8,dr-dc); if(gut>0.){ vec3 n2; vec4 t=M(5.,vWP.xz*.6,n2); c=mix(c,t.rgb*1.0,gut*.85); }
 col=mix(col,c,car); dn=mix(dn,n1*.8,car); gR=mix(gR,mix(.84-.12*macro,.42,tarF),car); }
// tram bed: stone setts in the shared streets, lawn track further west
if(tram>.0){ float lawn=smoothstep(236.,228.,vWP.x)*smoothstep(-420.,-400.,vWP.x)*step(sA.b,99.); vec4 t=M(11.,vWP.xz*.5,n1); vec3 c=t.rgb*.92; vec2 q=vWP.xz*mat2(.98,.2,-.2,.98); vec2 g=abs(fract(q*vec2(.55,1.1))-.5); c*=1.-.3*smoothstep(.47,.49,max(g.x,g.y)); vec3 n2; vec3 l=untile(3.,vWP.xz*.5,n2)*vec3(.8,.98,.6)*uGrass.rgb; lawn*=smoothstep(.22,.3,sA.b); c=mix(c,l,lawn); if(vWP.z<-330.){ float sn=1.-smoothstep(8.,26.,cd), d1=1.,d2=1.,sh=.5; vec2 sf=vec2(0); if(sn>.0){ vec2 st=vWP.xz*17., sc=floor(st), so=fract(st); d1=d2=9.; for(int j=-1;j<=1;j++) for(int i=-1;i<=1;i++){ vec2 o=vec2(float(i),float(j)), hc=mod(sc+o,289.), h=fract(sin(vec2(dot(hc,vec2(127.1,311.7)),dot(hc,vec2(269.5,183.3))))*43758.5453), r=o+h*.85-so; float q=dot(r,r); if(q<d1){ d2=d1; d1=q; sf=r; sh=h.x; } else if(q<d2) d2=q; } } c=untile(4.,vWP.xz*1.3,n1); c=vec3(dot(c,vec3(.333)))*vec3(.7,.6,.52)*mix(.7,1.1,fine); c*=mix(.8,mix(.62,1.3,sh)*mix(.35,1.,smoothstep(.0,.28,sqrt(d2)-sqrt(d1))),sn); n1.xy-=sf*sn*1.1; float wd=smoothstep(.45,.7,vn(vWP.xz*1.3+4.)*.7+.3*fine)*smoothstep(1.35,.5,sA.b); c=mix(c,untile(3.,vWP.xz*.6,n2)*vec3(.8,.92,.6)*uGrass.rgb,wd*.85); lawn=wd; tram*=1.-car; } col=mix(col,c,tram); dn=mix(dn,mix(n1,n2,lawn),tram); gR=mix(gR,mix(.8,.95,lawn),tram); }
// steep ground: dry-stone castle walls, concrete revetments along the rivers
float steep=smoothstep(.775,.715,gW.y+(vn(vWP.xz*2.3+vWP.y*2.9)-.5)*.09)*(1.-rd*smoothstep(.58,.72,gW.y));
if(steep>.01){ vec3 b=pow(abs(gW),vec3(4.)); b.y*=.15; b/=b.x+b.y+b.z; vec3 na,nb; vec3 c=M(6.,vec2(vWP.z,-vWP.y)*.3,na).rgb*b.x+M(6.,vec2(vWP.x,-vWP.y)*.3,nb).rgb*b.z+M(6.,vWP.xz*.3,n1).rgb*b.y; float mo=smoothstep(.45,.8,fbm2(vWP.xz*.4+vWP.y*.3)); c=vec3(dot(c,vec3(.333)))*vec3(1.02,1.,.94)*.35+c*.33; c=mix(c,c*vec3(.55,.66,.42),mo*.6)*mix(.7,1.12,macro); col=mix(col,c,steep); dn=mix(dn,na*b.x+nb*b.z,steep); gR=mix(gR,.9,steep); }
{ float px=max(length(dFdx(vWP.xz)),length(dFdy(vWP.xz))); if(uLeafS>0.){ vec4 lf=leaves(vWP.xz,guv,(1.-steep)*(1.-arc)*mix(1.,.16+.75*smoothstep(1.3,.1,dc),car)*mix(1.,.35,tram),px); col=mix(col,lf.rgb,lf.a); gR=mix(gR,.8,lf.a); } } // carriageways are swept clean by the wheels, the gutters gather it
col*=1.-.32*prox*(1.-steep); gN=normalize(gW+vec3(dn.x,0.,dn.y)*.55*(1.-smoothstep(25.,90.,cd)*.7));
diffuseColor.rgb=col; wetK=1.-.86*max(grass,sand)*(1.-rd);
snowN=gW; if(uSnow>.004){ float tk=min(min(abs(dc-1.),abs(dc-2.45)),min(abs(dc-4.1),abs(dc-5.5)))+(vn(vWP.xz*.7)-.5)*.3; float tr=1.-smoothstep(.16,.46,tk); // wheels keep two strips of every lane clear, feet the middle of the pavement
 snowK=mix(mix(mix(1.,.86,grass),.76,pave),mix(.74,.2,tr),car); snowK=mix(snowK,.5,tram*(1.-car)); snowD=car*mix(.3,.75,tr)+pave*.12; }`,
    rough: 'roughnessFactor=gR;',
    normal: 'normal=normalize((viewMatrix*vec4(gN,0.)).xyz);',
  })
}
