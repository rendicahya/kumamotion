// Light in the air: sunbeams between trees and roofs, and at night the haze around street lamps and in front of headlights.
// A short march along every line of sight through the sun's shadow maps, at half size, smoothed without crossing edges.
import * as THREE from 'three'
import { Effect, EffectAttribute } from 'postprocessing'
import { lerp, smooth } from '../core/mathx'
import { U } from './shared'
import type { Sky } from './sky'
const VERT = 'varying vec2 vUv; void main(){ vUv=position.xy*.5+.5; gl_Position=vec4(position.xy,0.,1.); }'
const MARCH = /* glsl */`precision highp sampler2DShadow;
varying vec2 vUv; uniform sampler2D tD,uLamp,uHgt; uniform sampler2DShadow uS[3]; uniform mat4 uM[3],uInv; uniform vec3 uEye,uFwd,uSunDir,uSunCol,uSplit; uniform vec4 uMap,uHL[5],uHD[5],uK; uniform float uNight,uFar;
#define N 22
float lit(vec3 p,float z){ vec4 c; float s=1.;
 if(z<uSplit.x){ c=uM[0]*vec4(p,1.); if(all(lessThan(abs(c.xyz-.5),vec3(.5)))) s=textureLod(uS[0],c.xyz,0.); }
 else if(z<uSplit.y){ c=uM[1]*vec4(p,1.); if(all(lessThan(abs(c.xyz-.5),vec3(.5)))) s=textureLod(uS[1],c.xyz,0.); }
 else if(z<uSplit.z){ c=uM[2]*vec4(p,1.); if(all(lessThan(abs(c.xyz-.5),vec3(.5)))) s=textureLod(uS[2],c.xyz,0.); }
 return s; }
void main(){ float d=texture2D(tD,vUv).r; vec4 q=uInv*vec4(vec3(vUv,d)*2.-1.,1.); vec3 v=q.xyz/q.w-uEye; float D=length(v); v/=D; float L=min(D,uFar), zc=dot(v,uFwd);
 float j=fract(52.9829189*fract(dot(floor(gl_FragCoord.xy),vec2(.06711056,.00583715)))); float mu=dot(v,uSunDir); float ph=.03+.75*.0796*(1.-.36)/pow(1.36-1.2*mu,1.5)+.25*.0796*(1.-.64)/pow(1.64-1.6*mu,1.5);
 float sun=0.; vec3 glow=vec3(0.); float t0=0.;
 for(int i=0;i<N;i++){ float a=(float(i)+1.)/float(N), t1=L*a*sqrt(a), t=mix(t0,t1,j), dt=t1-t0; t0=t1; vec3 p=uEye+v*t;
  if(uK.x>0.) sun+=lit(p,t*zc)*dt;
  if(uK.y>0.){ vec2 g=(p.xz-uMap.xy)*uMap.zw; float h=p.y-textureLod(uHgt,g,0.).r; vec4 e4=textureLod(uLamp,g,0.); glow+=e4.rgb/(1.+.6*max(e4.r,e4.g))*mix(.12,1.,e4.a)*exp(-max(h-3.5,0.)*.34)*smoothstep(-6.,-1.,h)*dt;
   for(int k=0;k<5;k++){ if(uHL[k].w<.01) continue; vec3 e=p-uHL[k].xyz; float l=length(e); if(l>40.) continue; float c=dot(e/max(l,.01),uHD[k].xyz); glow+=vec3(1.,.94,.8)*uHL[k].w*smoothstep(.9,.99,c)*smoothstep(40.,4.,l)/(1.+l*l*.03)*uK.z*dt; } } }
 glow*=uK.y; glow/=1.+4.5*max(glow.r,glow.g); /* haze, never a wall of milk */ gl_FragColor=vec4(min(uSunCol*sun*ph*uK.x+glow,vec3(2.5)),min(D*zc,60000.)); }`
const BLUR = /* glsl */`varying vec2 vUv; uniform sampler2D tB; uniform vec2 uD;
void main(){ vec4 c=texture2D(tB,vUv); vec3 s=c.rgb*.24; float w=.24; for(int i=1;i<5;i++){ float g=exp(-float(i*i)*.11)*.24; for(int k=-1;k<2;k+=2){ vec4 q=texture2D(tB,vUv+uD*float(i*k)); float e=g*exp(-abs(q.a-c.a)/(.25+c.a*.05)); s+=q.rgb*e; w+=e; } } gl_FragColor=vec4(s/w,c.a); }`
export class Shafts extends Effect {
  private a: THREE.WebGLRenderTarget; private b: THREE.WebGLRenderTarget; private quad: THREE.Mesh; private scene = new THREE.Scene(); private flat = new THREE.Camera(); private march: THREE.ShaderMaterial; private blur: THREE.ShaderMaterial; private vp = new THREE.Matrix4(); private m: Record<string, THREE.IUniform>
  constructor(private sky: Sky, private cam: THREE.PerspectiveCamera, private far: number) {
    super('Shafts', /* glsl */`uniform sampler2D tShaft; uniform vec2 sPx; uniform vec2 sNF; uniform float sOn;
void mainImage(const in vec4 c,const in vec2 uv,const in float depth,out vec4 o){ if(sOn<.5){ o=c; return; } float z=sNF.x*sNF.y/(sNF.y-depth*(sNF.y-sNF.x)); vec2 p=uv/sPx-.5, f=fract(p); vec2 b=(floor(p)+.5)*sPx; vec3 s=vec3(0.); float w=1e-5;
 for(int i=0;i<4;i++){ vec2 q=vec2(float(i&1),float(i>>1)); vec4 t=texture2D(tShaft,b+q*sPx); vec2 k=mix(1.-f,f,q); float e=(k.x*k.y+.002)/(.02+abs(t.a-min(z,60000.))/(1.+z*.05)); s+=t.rgb*e; w+=e; } o=vec4(c.rgb+s/w,c.a); }`, { attributes: EffectAttribute.DEPTH })
    const rt = () => new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, depthBuffer: false, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter }); this.a = rt(); this.b = rt()
    this.uniforms.set('tShaft', new THREE.Uniform(this.a.texture)); this.uniforms.set('sPx', new THREE.Uniform(new THREE.Vector2())); this.uniforms.set('sNF', new THREE.Uniform(new THREE.Vector2(cam.near, cam.far))); this.uniforms.set('sOn', new THREE.Uniform(1))
    this.m = { tD: { value: null }, uS: { value: [null, null, null] }, uM: { value: [0, 1, 2].map(() => new THREE.Matrix4()) }, uInv: { value: new THREE.Matrix4() }, uEye: { value: new THREE.Vector3() }, uFwd: { value: new THREE.Vector3() }, uSplit: { value: new THREE.Vector3(-1, -1, -1) }, uK: { value: new THREE.Vector4() }, uFar: { value: 85 }, uLamp: U.uLamp, uHgt: U.uHgt, uMap: U.uMap, uHL: U.uHL, uHD: U.uHD, uSunDir: U.uSunDir, uSunCol: U.uSunCol, uNight: U.uNight }
    this.march = new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: MARCH, uniforms: this.m, depthTest: false, depthWrite: false, blending: THREE.NoBlending }); this.blur = new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: BLUR, uniforms: { tB: { value: null }, uD: { value: new THREE.Vector2() } }, depthTest: false, depthWrite: false, blending: THREE.NoBlending })
    this.quad = new THREE.Mesh(new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3)), this.march); this.quad.frustumCulled = false; this.scene.add(this.quad)
  }
  override setDepthTexture(t: THREE.Texture) { this.m.tD.value = t }
  override setSize(w: number, h: number) { const W = Math.max(1, Math.ceil(w / 2)), H = Math.max(1, Math.ceil(h / 2)); this.a.setSize(W, H); this.b.setSize(W, H); (this.uniforms.get('sPx')!.value as THREE.Vector2).set(1 / W, 1 / H) }
  override update(r: THREE.WebGLRenderer) {
    const { sky, cam, m } = this, L = sky.csm.lights, night = U.uNight.value, sun = sky.sun.y, shadows = r.shadowMap.enabled
    // thin air in the middle of the day; mist in the morning, dust in the low evening sun, drizzle in the lamplight
    const morning = smooth(5, 6.5, sky.hour) * smooth(9.5, 7, sky.hour), low = smooth(.55, .08, sun), k = shadows && sun > -.03 ? (.0008 + .0009 * low + .0004 * morning) * lerp(1, 1.5, sky.cloud) * (1 - night) : 0, g = night > .02 ? (.0008 + .0007 * sky.rain + .0006 * sky.snow + .0003 * sky.cloud) * night : 0
    m.uK.value.set(k, g, 6, 0); const on = (k > 0 || g > 0) && !!L[0].shadow.map; this.uniforms.get('sOn')!.value = on ? 1 : 0; if (!on) return
    this.vp.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse); m.uInv.value.copy(this.vp).invert(); m.uEye.value.setFromMatrixPosition(cam.matrixWorld); cam.getWorldDirection(m.uFwd.value)
    const S = [-1, -1, -1], any = L[0].shadow.map!.depthTexture; m.uS.value = [any, any, any]; L.forEach((l, i) => { if (!l.shadow.map) return; m.uS.value[i] = l.shadow.map.depthTexture; m.uM.value[i].copy(l.shadow.matrix); S[i] = sky.csm.breaks[i] * this.far }); m.uSplit.value.fromArray(S)
    const old = r.getRenderTarget(), pass = (q: THREE.ShaderMaterial, to: THREE.WebGLRenderTarget) => { this.quad.material = q; r.setRenderTarget(to); r.render(this.scene, this.flat) }, auto = r.shadowMap.autoUpdate; r.shadowMap.autoUpdate = false
    pass(this.march, this.a); const u = this.blur.uniforms; u.tB.value = this.a.texture; u.uD.value.set(1 / this.a.width, 0); pass(this.blur, this.b); u.tB.value = this.b.texture; u.uD.value.set(0, 1 / this.a.height); pass(this.blur, this.a); r.shadowMap.autoUpdate = auto; r.setRenderTarget(old)
  }
  override dispose() { this.a.dispose(); this.b.dispose(); this.march.dispose(); this.blur.dispose(); super.dispose() }
}
