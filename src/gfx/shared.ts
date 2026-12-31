// Uniforms and shader plumbing shared by every world material: cascaded shadows, lamp-light map, sky visibility, wetness and aerial fog.
import * as THREE from 'three'
import type { CSM } from 'three/addons/csm/CSM.js'
import { P, SOFT_PARS } from './penumbra'
const black = new THREE.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1); black.needsUpdate = true
const noCube = new THREE.WebGLCubeRenderTarget(1).texture
const ROOMS = 8, rooms = (x: number, y: number, z: number, w: number) => Array.from({ length: ROOMS }, () => new THREE.Vector4(x, y, z, w))
export const U = {
  uTime: { value: 0 }, uNight: { value: 0 }, uWet: { value: 0 }, uRain: { value: 0 }, /** snow lying on the ground, and falling */ uSnow: { value: 0 }, uFall: { value: 0 },
  uLamp: { value: black as THREE.Texture }, uHgt: { value: black as THREE.Texture }, uMap: { value: new THREE.Vector4(0, 0, 1, 1) },
  uSunDir: { value: new THREE.Vector3(0, 1, 0) }, uSunCol: { value: new THREE.Color(1, 1, 1) },
  uFogCol: { value: new THREE.Color(.6, .7, .8) }, uFogSun: { value: new THREE.Color(1, .9, .7) }, uFogD: { value: .00022 }, uSkyAmb: { value: new THREE.Color(.5, .6, .7) },
  uHL: { value: Array.from({ length: 5 }, () => new THREE.Vector4(0, 0, 0, 0)) }, uHD: { value: Array.from({ length: 5 }, () => new THREE.Vector4(0, 0, 1, 0)) },
  /** lit rooms: middle and direction; half sizes, floor and ceiling; strength by day and by night, share of the sky's light that gets in, warmth; how far the light takes to build up behind the front */ uRoomA: { value: rooms(0, 0, 1, 0) }, uRoomB: { value: rooms(-1, -1, 0, 0) }, uRoomC: { value: rooms(0, 0, 1, 0) }, uRoomF: { value: new Float32Array(ROOMS) }, /** the ground they all stand on */ uRoomG: { value: new THREE.Vector4(1e9, 1e9, -1e9, -1e9) },
  uGrass: { value: new THREE.Vector4(1, 1, 1, 0) }, uWind: { value: new THREE.Vector2(1, .4) },
  /** the street around the camera, where it was taken and whether there is one yet */ uCube: { value: noCube as THREE.CubeTexture }, uCubeP: { value: new THREE.Vector4(0, 0, 0, 0) }, /** 1 while a pass of its own mirrors the wet ground */ uMirr: { value: 0 }, /** 1 while the cube is being drawn */ uShot: { value: 0 }, /** maps of the roads and of the land between them */ tRoads: { value: black as THREE.Texture }, tLand: { value: black as THREE.Texture },
}
interface Room { a: number[]; b: number[]; c: number[]; f: number; r: number }
const known: (Room | undefined)[] = []; let shown = ''
/** Lights room i of all the rooms in the city: its middle, the direction of its first axis, half sizes, floor and ceiling. The front is where the second axis (dir turned left, seen from above) ends. */
export function lightRoom(i: number, c: readonly [number, number], dir: readonly [number, number], hu: number, hv: number, y0: number, y1: number, day: number, night: number, o: { sky?: number; warm?: number; fade?: number } = {}) { shown = '-'; known[i] = { a: [c[0], c[1], dir[0], dir[1]], b: [hu, hv, y0, y1], c: [day, night, o.sky ?? 1, o.warm ?? 0], f: o.fade ?? 0, r: Math.hypot(hu, hv) } }
export function darkRoom(i: number) { if (known[i]) { known[i] = undefined; shown = '-' } }
/** Hands the rooms nearest to the camera to the shaders, which know only a few at a time. */
export function nearRooms(x: number, z: number) {
  const l = known.map((q, i) => ({ q: q!, i, d: q ? Math.hypot(q.a[0] - x, q.a[1] - z) - q.r : 1e9 })).filter(o => o.d < 900).sort((a, b) => a.d - b.d).slice(0, ROOMS).sort((a, b) => a.i - b.i), key = l.map(o => o.i).join(); if (key === shown) return; shown = key; const g = U.uRoomG.value.set(1e9, 1e9, -1e9, -1e9)
  for (let k = 0; k < ROOMS; k++) { const q = l[k]?.q; if (!q) { U.uRoomB.value[k].set(-1, -1, 0, 0); continue } U.uRoomA.value[k].fromArray(q.a); U.uRoomB.value[k].fromArray(q.b); U.uRoomC.value[k].fromArray(q.c); U.uRoomF.value[k] = q.f; g.set(Math.min(g.x, q.a[0] - q.r), Math.min(g.y, q.a[1] - q.r), Math.max(g.z, q.a[0] + q.r), Math.max(g.w, q.a[1] + q.r)) }
}
export const NOISE = /* glsl */`
float h21(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x),f.y);}
#ifdef LITE
float fbm2(vec2 p){return .14+.72*vn(p*1.3);}
#else
float fbm2(vec2 p){return vn(p)*.55+vn(p*2.13+7.1)*.29+vn(p*4.37+3.7)*.16;}
#endif
`
let csm: CSM | null = null
/** Set before any material is made: every shader is then built in its short form, for modest graphics processors. */
export const look = { lite: false, soft: false, /** the surroundings are drawn into a cube for reflections */ probe: false }
export const setCSM = (c: CSM | null) => { csm = c }
export interface PatchOpts {
  key: string; uniforms?: Record<string, THREE.IUniform>
  vPars?: string; vNormal?: string; vBegin?: string; vEnd?: string
  fPars?: string; color?: string; rough?: string; normal?: string; emissive?: string; ao?: string; end?: string
  /** 0 disables rain response */ wet?: number; /** how much snow stays on it, 0 for none */ snow?: number; /** multiplies lamp light */ lamp?: number; fog?: boolean
}
const FPARS = /* glsl */`
varying vec3 vWP; varying vec3 vWN;
uniform float uTime,uNight,uWet,uRain,uSnow,uFogD,uMirr,uShot; uniform vec4 uMap; uniform sampler2D uLamp,uHgt; uniform vec3 uSunDir,uSunCol,uFogCol,uFogSun,uSkyAmb; uniform vec4 uGrass;
${NOISE}
uniform vec4 uHL[5],uHD[5],uRoomA[${ROOMS}],uRoomB[${ROOMS}],uRoomC[${ROOMS}],uRoomG; uniform float uRoomF[${ROOMS}]; float roomF=0.,roomS=1.; vec3 roomL=vec3(0.); float wetF,wetK=1.;
// snow: how much is there; how well it stays, its dirt, the slope it lies on, how open the sky is above, where to look up its patches (negative or zero: work it out)
float snowF=0.,snowK=1.,snowD=0.,snowO=-1.; vec3 snowN=vec3(0.); vec2 snowP=vec2(1e9);
#ifdef LITE
#define BEAMS 2
#else
#define BEAMS 5
#endif
vec3 beams(vec3 p,vec3 n){ vec3 s=vec3(0.); for(int i=0;i<BEAMS;i++){ if(uHL[i].w<.01) continue; vec3 d=p-uHL[i].xyz; float L=length(d); if(L>48.) continue; d/=max(L,.01); float c=dot(d,uHD[i].xyz); float k=smoothstep(.86,.985,c)*smoothstep(48.,8.,L)*uHL[i].w/(1.+L*L*.012); s+=k*(.35+.65*max(dot(n,-d),0.)); } return s*vec3(1.,.94,.8); }
#ifdef PROBE
uniform samplerCube uCube; uniform vec4 uCubeP;
// the surroundings as seen from the camera; a: how far to trust them here
float cubeR(vec3 d){ return textureLod(uCube,d,3.4).a; }
vec4 street(vec3 d,float rough){ vec3 o=vWP-uCubeP.xyz, q=d; float oo=dot(o,o); if(oo>.25){ float b=dot(o,d); for(int i=0;i<2;i++){ float r=cubeR(q); q=o+d*(sqrt(max(b*b-oo+r*r,.01))-b); } } // each point of the cube keeps its distance, so that it can be found from where the surface is
 float w=max(length(dFdx(d)),length(dFdy(d))); return vec4(min(textureLod(uCube,q,max(7.*rough*(1.7-.7*rough),log2(max(w*90.,1.)))).rgb,vec3(9.)),uCubeP.w*(1.-smoothstep(35.,85.,sqrt(oo)))); }
#endif
vec3 aerial(vec3 col,vec3 wp){ vec3 d=wp-cameraPosition; float L=length(d); vec3 v=d/max(L,.001);
 float hf=exp(-max(min(wp.y,cameraPosition.y)-20.,0.)*.0016); float f=1.-exp(-pow(L*uFogD*hf,1.15));
 float s=max(dot(v,uSunDir),0.); vec3 fc=mix(uFogCol,uFogSun,pow(s,6.)*.75*(1.-smoothstep(.0,.35,v.y))); return mix(col,fc,clamp(f,0.,1.)); }
`
export function patch<T extends THREE.MeshStandardMaterial>(m: T, o: PatchOpts): T {
  csm?.setupMaterial(m)
  const prev = m.onBeforeCompile
  m.onBeforeCompile = (s, r) => {
    prev.call(m, s, r)
    Object.assign(s.uniforms, U, look.soft ? P : {}, o.uniforms ?? {})
    s.vertexShader = s.vertexShader
      .replace('#include <common>', `#include <common>\nvarying vec3 vWP; varying vec3 vWN; uniform float uTime,uNight; uniform vec2 uWind;\n${o.vPars ?? ''}`)
      .replace('#include <defaultnormal_vertex>', `${o.vNormal ?? ''}\n#include <defaultnormal_vertex>\n{ vec3 on=objectNormal;\n#ifdef USE_INSTANCING\n on=mat3(instanceMatrix)*on;\n#endif\n vWN=normalize(mat3(modelMatrix)*on); }`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>\n${o.vBegin ?? ''}`)
      .replace('#include <project_vertex>', `#include <project_vertex>\n{ vec4 w4=vec4(transformed,1.);\n#ifdef USE_INSTANCING\n w4=instanceMatrix*w4;\n#endif\n vWP=(modelMatrix*w4).xyz; }\n${o.vEnd ?? ''}`)
    const wet = o.wet ?? 1
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>\n${FPARS}\n${o.fPars ?? ''}`)
      .replace('#include <color_fragment>', `#include <color_fragment>\n vec4 envS=texture2D(uLamp,(vWP.xz-uMap.xy)*uMap.zw); vec2 hR=texture2D(uHgt,(vWP.xz-uMap.xy)*uMap.zw).rg; float hAG=vWP.y-hR.r;\n${o.color ?? ''}
 if(vWP.x>uRoomG.x&&vWP.z>uRoomG.y&&vWP.x<uRoomG.z&&vWP.z<uRoomG.w) for(int i=0;i<${ROOMS};i++){ vec4 rb=uRoomB[i]; if(rb.x<0.||vWP.y<rb.z||vWP.y>rb.w) continue; vec2 rd=vWP.xz-uRoomA[i].xy, ra=uRoomA[i].zw; float rv=dot(rd,vec2(-ra.y,ra.x)); if(abs(dot(rd,ra))<rb.x&&abs(rv)<rb.y){ roomF=uRoomF[i]>0.?smoothstep(0.,uRoomF[i],rb.y-rv):1.; roomS=mix(1.,uRoomC[i].z,roomF); roomL=mix(vec3(1.,.99,.95),vec3(1.,.84,.62),uRoomC[i].w)*mix(uRoomC[i].x,uRoomC[i].y,uNight)*roomF*(.74+.26*vWN.y)*(.62+.38*smoothstep(0.,1.5,vWP.y-rb.z-.3+vWN.y*.9))*(.93+.14*vn(vWP.xz*.6)); if(uRoomC[i].z<1.) { snowK*=1.-roomF; wetK*=1.-roomF; } } }`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>\n${o.rough ?? ''}`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>\n wetF=0.;\n${o.normal ?? ''}
 ${wet ? `{ float wt=uWet*${wet.toFixed(2)}*wetK*smoothstep(-.1,.75,vWN.y)*smoothstep(.02,.2,envS.a); float pd=smoothstep(.35,.62,fbm2(vWP.xz*.35)); wetF=wt*smoothstep(.5,.95,vWN.y); diffuseColor.rgb*=1.-.45*wt; roughnessFactor=mix(roughnessFactor,mix(.38,.07,pd),wetF); }` : ''}
 ${o.snow === 0 ? '' : `if(uSnow>.004){ vec3 sN0=dot(snowN,snowN)>.5?snowN:vWN; vec2 sp=snowP.x>9e8?vWP.xz:snowP; float op=snowO>=0.?snowO:(1.-smoothstep(hR.g,hR.g-1.,hAG)*step(1.,hR.g))*mix(smoothstep(.04,.13,envS.a),1.,smoothstep(2.6,4.5,hAG));
  vec2 sr=sp*mat2(.8,.6,-.6,.8), sq=sp*mat2(.34,.94,-.94,.34); float sd=distance(vWP,cameraPosition), fine=mix(vn(sr*19.)*.6+vn(sq*41.)*.4,.5,smoothstep(12.,45.,sd)), n=clamp((fbm2(sr*1.1)*.52+vn(sq*5.3+3.)*.24+fine*.24-.22)/.56,0.,1.), a=uSnow*snowK*op*smoothstep(.34,.78,sN0.y)*${(o.snow ?? 1).toFixed(2)}; snowF=smoothstep(0.,.24,a*1.24-n);
  if(snowF>.004){ diffuseColor.rgb=mix(diffuseColor.rgb,mix(vec3(.66,.69,.735),vec3(.33,.32,.31),snowD)*(.86+.14*vn(sr*.55))*(.93+.1*fine),snowF); roughnessFactor=mix(roughnessFactor,.82,snowF); metalnessFactor*=1.-snowF; wetF*=1.-snowF;
   vec3 sb=vec3(fbm2(sr*1.7)-.5,0.,fbm2(sq*1.9+5.)-.5)*.55*(1.-smoothstep(20.,90.,sd)*.7)+vec3(vn(sq*27.)-.5,0.,vn(sr*29.+3.)-.5)*.36*(1.-smoothstep(3.,14.,sd)); normal=normalize(mix(normal,normalize((viewMatrix*vec4(normalize(sN0+sb),0.)).xyz),snowF*.85)); } }`}`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
 totalEmissiveRadiance+=diffuseColor.rgb*roomL;
 { float fall=exp(-max(hAG-3.5,0.)*.27)*smoothstep(-6.,-1.,hAG); float side=.72+.28*vWN.y;
#ifndef LITE
 if(uNight>.02&&vWN.y<.92){ vec2 lu=(vWP.xz-uMap.xy)*uMap.zw, e=uMap.zw*2.2; const vec3 lw=vec3(.3,.59,.11); float l0=dot(envS.rgb,lw); vec2 gr=vec2(dot(texture2D(uLamp,lu+vec2(e.x,0.)).rgb,lw)-dot(texture2D(uLamp,lu-vec2(e.x,0.)).rgb,lw),dot(texture2D(uLamp,lu+vec2(0.,e.y)).rgb,lw)-dot(texture2D(uLamp,lu-vec2(0.,e.y)).rgb,lw))/(l0+.05); vec3 ld=normalize(vec3(gr.x*2.2,.75,gr.y*2.2)); float nl=dot(normalize(vWN),ld); side=mix(side,.34+1.05*max(nl*.8+.2,0.),smoothstep(26.,4.,hAG)*(1.-smoothstep(50.,110.,distance(vWP,cameraPosition)))); }
#endif
 totalEmissiveRadiance+=diffuseColor.rgb*envS.rgb*uNight*.80*fall*${(o.lamp ?? 1).toFixed(2)}*side; if(uNight>.02){ totalEmissiveRadiance+=diffuseColor.rgb*beams(vWP,vWN)*uNight;
 if(wetF>.01${look.lite ? '&&false' : ''}&&uMirr*step(abs(hAG),.55)<.5){ vec3 wv=normalize(vWP-cameraPosition), wr=reflect(wv,normalize(vec3(vn(vWP.xz*3.1)-.5,9.,vn(vWP.zx*2.7+9.)-.5))); float fr=.04+.96*pow(1.-clamp(wr.y,0.,1.),4.); float rd=min(4.2/max(wr.y,.05),34.); vec3 rl=vec3(0.); for(int i=1;i<4;i++){ rl+=texture2D(uLamp,(vWP.xz+wr.xz*rd*float(i)*.42-uMap.xy)*uMap.zw).rgb; } rl/=3.; totalEmissiveRadiance+=rl*rl*.3*fr*wetF*uNight; } } }\n${o.emissive ?? ''}`)
      .replace('#include <aomap_fragment>', `#include <aomap_fragment>\n{ float sv=mix(envS.a,1.,smoothstep(1.,22.,hAG)); sv=(.34+.66*sv)*roomS; reflectedLight.indirectDiffuse*=sv; reflectedLight.indirectSpecular*=mix(sv,1.,.25)*(1.-mix(.62,.97,uMirr*step(abs(hAG),.55))*wetF); reflectedLight.indirectDiffuse+=diffuseColor.rgb*uSunCol*.022;\n${o.ao ?? ''}\n }`)
      .replace('#include <fog_fragment>', `${o.end ?? ''}\n${o.fog === false ? '' : 'gl_FragColor.rgb=aerial(gl_FragColor.rgb,vWP);'}\n if(any(isnan(gl_FragColor))||any(isinf(gl_FragColor))) gl_FragColor=vec4(0.,0.,0.,1.); gl_FragColor.rgb=clamp(gl_FragColor.rgb,0.,60.);${m.transparent ? '' : ' if(uShot>.5) gl_FragColor.a=max(distance(vWP,cameraPosition),2.);'}`)
    if (look.probe) s.fragmentShader = '#define PROBE\n' + s.fragmentShader
    if (look.soft) s.fragmentShader = '#define SOFT_SUN\n' + s.fragmentShader.replace('#include <shadowmap_pars_fragment>', '#include <shadowmap_pars_fragment>\n' + SOFT_PARS)
    // rough surfaces reflect a blur that hardly differs from the diffuse sky light: reuse that instead of looking it up
    if (look.lite) s.fragmentShader = '#define LITE\n' + s.fragmentShader.replace('#include <lights_fragment_maps>', '#if defined( USE_ENVMAP ) && defined( RE_IndirectDiffuse )\n iblIrradiance+=getIBLIrradiance(geometryNormal); if(material.roughness<.5) radiance+=getIBLRadiance(geometryViewDir,geometryNormal,material.roughness); else radiance+=iblIrradiance*RECIPROCAL_PI;\n#endif')
  }
  const k = 'p:' + o.key + (csm ? csm.cascades : 0); m.customProgramCacheKey = () => k
  return m
}
/** Fog + uniforms for unlit additive helpers that still need matching depth fade. */
export const stdMat = (o: THREE.MeshStandardMaterialParameters & { envMapIntensity?: number }, p: PatchOpts) => patch(new THREE.MeshStandardMaterial(o), p)
