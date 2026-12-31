// A small copy of every picture before the lens gets to it. Two things feed on it: the eye, which opens in the shade and closes in the glare,
// and the wet street, which mirrors signs, windows and headlights by following each line of sight on from the ground into that same picture.
import * as THREE from 'three'
import { BlendFunction, Effect, Pass } from 'postprocessing'
import { lerp, smooth } from '../core/mathx'
import { NOISE, U } from './shared'
const VERT = 'varying vec2 vUv; void main(){ vUv=position.xy*.5+.5; gl_Position=vec4(position.xy,1.,1.); }', plain = (fragmentShader: string, uniforms: Record<string, THREE.IUniform>) => new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader, uniforms, depthTest: false, depthWrite: false, blending: THREE.NoBlending, toneMapped: false })
export class Keep extends Pass {
  readonly rt = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, depthBuffer: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter })
  private eye = [0, 1].map(() => new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, depthBuffer: false, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter })); private k = 0; private fresh = 3
  private copy = plain('varying vec2 vUv; uniform sampler2D t; void main(){ vec3 c=texture2D(t,vUv).rgb; gl_FragColor=vec4(min(max(c,0.),vec3(24.)),1.); }', { t: { value: null } })
  /** x: usual brightness of the hour; y: share of the difference made up for; z: how fast */ readonly want = new THREE.Vector3(.2, .4, 1)
  private meter = plain(/* glsl */`varying vec2 vUv; uniform sampler2D t,was; uniform vec3 want; uniform float lod; void main(){ float s=0.,w=0.; for(int j=0;j<7;j++) for(int i=0;i<11;i++){ vec2 u=(vec2(float(i),float(j))+.5)/vec2(11.,7.), d=(u-vec2(.5,.45))*vec2(1.5,1.7); float k=exp(-dot(d,d)*2.2); s+=log2(max(dot(textureLod(t,u,lod).rgb,vec3(.2126,.7152,.0722)),.0015))*k; w+=k; }
 float e=clamp(exp2((log2(want.x)-s/w)*want.y),.86,1.36), o=texture2D(was,vec2(.5)).r; if(!(o>.1&&o<9.)) o=e; gl_FragColor=vec4(mix(o,e,want.z),s/w,0.,1.); }`, { t: { value: this.rt.texture }, was: { value: null }, want: { value: this.want }, lod: { value: 5 } })
  readonly lens = { value: this.eye[0].texture as THREE.Texture }
  constructor() { super('Keep'); this.needsSwap = false; this.fullscreenMaterial = this.copy }
  /** The scene has changed at a stroke: do not get used to it slowly. */
  reset() { this.fresh = 3 }
  override render(r: THREE.WebGLRenderer, input: THREE.WebGLRenderTarget, _o: THREE.WebGLRenderTarget, dt = 0) {
    this.copy.uniforms.t.value = input.texture; this.fullscreenMaterial = this.copy; r.setRenderTarget(this.rt); r.render(this.scene, this.camera)
    this.want.z = this.fresh > 0 ? 1 : 1 - Math.exp(-dt * 1.3); if (this.fresh) this.fresh--; this.meter.uniforms.was.value = this.eye[this.k].texture; this.k = 1 - this.k; this.fullscreenMaterial = this.meter; r.setRenderTarget(this.eye[this.k]); r.render(this.scene, this.camera); this.lens.value = this.eye[this.k].texture
  }
  override setSize(w: number, h: number) { this.rt.setSize(Math.max(8, w >> 1), Math.max(8, h >> 1)); this.meter.uniforms.lod.value = Math.max(0, Math.log2(h / 2 / 14)) }
  mood(night: number, cloud: number, sun: number) { this.want.x = lerp(lerp(.175, .115, cloud) * lerp(.55, 1, smooth(0, .4, sun)), .045, night); this.want.y = lerp(.42, .3, night) }
}
/** Opens and closes the lens; goes before the tone mapping. */
export class Lens extends Effect {
  constructor(private from: { value: THREE.Texture }) { super('Lens', 'uniform sampler2D tEye; void mainImage(const in vec4 c,const in vec2 uv,out vec4 o){ o=vec4(c.rgb*clamp(texture2D(tEye,vec2(.5)).r,.5,2.),c.a); }', { blendFunction: BlendFunction.NORMAL, uniforms: new Map([['tEye', new THREE.Uniform(from.value)]]) }) }
  override update() { this.uniforms.get('tEye')!.value = this.from.value }
}
const WET = /* glsl */`varying vec2 vUv; uniform sampler2D tC,tK,tD,tA,tB,uLamp,uHgt; uniform samplerCube uCube; uniform mat4 uInv,uVP; uniform vec3 uEye,uFwd; uniform vec4 uMap,uCubeP; uniform vec2 uPx,uNF; uniform float uWet,uRain,uTime,uFogD,uNight,uSnow;
${NOISE}
vec3 at(vec2 u,float d){ vec4 q=uInv*vec4(vec3(u,d)*2.-1.,1.); return q.xyz/q.w; }
float zOf(float d){ return uNF.x*uNF.y/(uNF.y-d*(uNF.y-uNF.x)); }
vec3 near2(vec2 u,vec2 o,vec3 p){ vec3 a=at(u+o,texture2D(tD,u+o).r)-p, b=p-at(u-o,texture2D(tD,u-o).r); return dot(a,a)<dot(b,b)?a:b; }
void main(){ vec4 c=texture2D(tC,vUv); gl_FragColor=c; float d=texture2D(tD,vUv).r; if(d>=1.) return; vec3 p=at(vUv,d), v=p-uEye; float D=length(v); if(D>140.||v.y>0.) return; v/=D;
 vec2 g=(p.xz-uMap.xy)*uMap.zw; float h=p.y-texture2D(uHgt,g).r; if(abs(h)>.55) return; vec3 n=normalize(cross(near2(vUv,vec2(uPx.x,0.),p),near2(vUv,vec2(0.,uPx.y),p))); if(abs(n.y)<mix(.93,.6,smoothstep(20.,70.,D))) return;
 vec3 rd2=(texture2D(tA,g).rgb-.5)*12.; vec3 sB=texture2D(tB,g).rgb; float rd=smoothstep(-.12,.12,rd2.y), soft=max(smoothstep(.25,.6,sB.r),smoothstep(.3,.6,sB.g))*(1.-rd);
 soft=max(soft,smoothstep(.2,.3,rd2.z)*smoothstep(236.,228.,p.x)*smoothstep(-420.,-400.,p.x)); // the tramway lies in a lawn there
 float w=uWet*smoothstep(.02,.2,texture2D(uLamp,g).a)*(1.-.94*soft)*(1.-uSnow)*(1.-smoothstep(90.,140.,D)); if(w<.02) return;
 float car=smoothstep(-.1,.1,rd2.x), pud=smoothstep(.42,.6,fbm2(p.xz*.35)+.06*car*smoothstep(1.2,.2,rd2.x)); // water gathers in hollows and along the kerb
 float rough=mix(.42,.05,pud), t=uTime*14.; vec2 q=p.xz; float fine=1.-smoothstep(6.,30.,D);
 vec2 j=(vec2(vn(q*23.),vn(q.yx*21.+5.))-.5)*.10*(1.-pud)*fine + (vec2(vn(q*9.+t),vn(q.yx*9.-t))-.5)*.05*uRain*pud*(1.-smoothstep(8.,26.,D));
 vec3 N=normalize(vec3(j.x,1.,j.y)), R=reflect(v,N); R.y=max(R.y,.012); R=normalize(R); float F=.02+.98*pow(1.-max(dot(-v,N),0.),5.);
 // on along the mirrored line of sight until it passes behind something in the picture
 float s=.12+D*.006, j0=fract(52.9829189*fract(dot(floor(gl_FragCoord.xy),vec2(.06711056,.00583715)))), hit=0., was=0.; vec2 hu=vec2(0.); s*=1.+.06*j0; float dist=0.;
 for(int i=0;i<26;i++){ vec3 a=p+R*s; vec4 k=uVP*vec4(a,1.); if(k.w<uNF.x) break; vec2 u=k.xy/k.w*.5+.5; if(u.x<0.||u.x>1.||u.y>1.||u.y<0.) break; float z=zOf(texture2D(tD,u).r), over=k.w-z;
  if(over>0.&&over<(s-was)*1.1+.35+z*.01){ float lo=was,hi=s; for(int m=0;m<5;m++){ float md=(lo+hi)*.5; vec4 e=uVP*vec4(p+R*md,1.); vec2 eu=e.xy/e.w*.5+.5; if(e.w-zOf(texture2D(tD,eu).r)>0.){ hi=md; hu=eu; } else lo=md; } if(hu==vec2(0.)) hu=u; hit=1.; dist=hi; break; } was=s; s*=1.27; }
 vec3 sky=textureLod(uCube,R,1.5+rough*7.).rgb, col=sky; // nothing in the picture: the street around the camera, from memory
 if(hit>.5){ float edge=smoothstep(0.,.06,hu.x)*smoothstep(1.,.94,hu.x)*smoothstep(1.,.9,hu.y); float sp=rough*min(dist,14.)/max(D,2.)*.42, lod=clamp(log2(1.+sp*160.),0.,5.); vec3 a=vec3(0.); float wa=0.; for(int i=-2;i<=2;i++){ float k=exp(-float(i*i)*.35); a+=min(textureLod(tK,hu+vec2(0.,float(i)*sp*.55),lod).rgb,vec3(6.))*k; wa+=k; } col=mix(sky,a/wa,edge); }
 float fog=exp(-pow(D*uFogD,1.15)); col=min(col,vec3(6.))*F*mix(.62,1.,pud)*fog; gl_FragColor=vec4(c.rgb*(1.-F*w*.8*fog)+col*w,c.a); }`
/** Only at work while the ground is wet. */
export class WetStreet extends Pass {
  private m: Record<string, THREE.IUniform>; private vp = new THREE.Matrix4()
  constructor(private cam: THREE.PerspectiveCamera, keep: Keep) { super('WetStreet'); this.needsDepthTexture = true; this.m = { tC: { value: null }, tK: { value: keep.rt.texture }, tD: { value: null }, tA: U.tRoads, tB: U.tLand, uLamp: U.uLamp, uHgt: U.uHgt, uMap: U.uMap, uCube: U.uCube, uCubeP: U.uCubeP, uInv: { value: new THREE.Matrix4() }, uVP: { value: this.vp }, uEye: { value: new THREE.Vector3() }, uFwd: { value: new THREE.Vector3() }, uPx: { value: new THREE.Vector2() }, uNF: { value: new THREE.Vector2(cam.near, cam.far) }, uWet: U.uWet, uRain: U.uRain, uTime: U.uTime, uFogD: U.uFogD, uNight: U.uNight, uSnow: U.uSnow }; this.fullscreenMaterial = plain(WET, this.m) }
  override setDepthTexture(t: THREE.Texture) { this.m.tD.value = t }
  override setSize(w: number, h: number) { this.m.uPx.value.set(1 / w, 1 / h) }
  override render(r: THREE.WebGLRenderer, input: THREE.WebGLRenderTarget, output: THREE.WebGLRenderTarget) { const c = this.cam; this.vp.multiplyMatrices(c.projectionMatrix, c.matrixWorldInverse); this.m.uInv.value.copy(this.vp).invert(); this.m.uEye.value.setFromMatrixPosition(c.matrixWorld); this.m.tC.value = input.texture; r.setRenderTarget(this.renderToScreen ? null : output); r.render(this.scene, this.camera) }
}
