// Physically-inspired atmosphere shared by the dome (GLSL) and the lighting solver (TS): single scattering, procedural clouds, stars, moon.
import * as THREE from 'three'
import { CSM } from 'three/addons/csm/CSM.js'
import { clamp, lerp, smooth } from '../core/mathx'
import { def } from '../core/season'
import type { QualityProfile } from '../core/settings'
import { softShadows, updateSoft } from './penumbra'
import { NOISE, U, look, setCSM } from './shared'
const RE = 6371e3, RA = 6471e3, HR = 8000, HM = 1200, BR = [5.8e-6, 13.5e-6, 33.1e-6], BM = 6e-6, BO = [.65e-6, 1.881e-6, .085e-6]
const LAT = 32.8 * Math.PI / 180
export function sunDir(h: number, o = new THREE.Vector3()): THREE.Vector3 { // hours, local solar-ish time
  const DECL = def().decl * Math.PI / 180, H = (h - 12.35) * Math.PI / 12, y = Math.sin(LAT) * Math.sin(DECL) + Math.cos(LAT) * Math.cos(DECL) * Math.cos(H)
  return o.set(-Math.cos(DECL) * Math.sin(H), y, -(Math.cos(LAT) * Math.sin(DECL) - Math.sin(LAT) * Math.cos(DECL) * Math.cos(H))).normalize()
}
const hit = (y: number, dy: number, R: number) => { const b = y * dy, c = y * y - R * R, d = b * b - c; return d < 0 ? -1 : -b + Math.sqrt(d) }
function depthTo(y0: number, dy: number, n = 12): [number, number] { const L = hit(y0, dy, RA); let r = 0, m = 0; for (let i = 0; i < n; i++) { const t = (i + .5) / n * L, h = Math.max(0, Math.sqrt(y0 * y0 + t * t + 2 * y0 * dy * t) - RE); r += Math.exp(-h / HR) * L / n; m += Math.exp(-h / HM) * L / n } return [r, m] }
const trans = (r: number, m: number, haze: number) => BR.map((b, i) => Math.exp(-(b * r + BM * haze * 1.1 * m + BO[i] * r)))
export function sunTransmittance(y: number, haze = 1): number[] { if (y < -.06) return [0, 0, 0]; const [r, m] = depthTo(RE + 10, Math.max(y, -.02), 16); const k = smooth(-.055, .02, y); return trans(r, m, haze).map(v => v * k) }
export function skyColor(d: THREE.Vector3, s: THREE.Vector3, haze = 1): number[] {
  const y0 = RE + 10, dy = Math.max(d.y, .02), L = hit(y0, dy, RA), n = 12, mu = d.dot(s), pr = 3 / (16 * Math.PI) * (1 + mu * mu), g = .76, pm = 3 / (8 * Math.PI) * ((1 - g * g) * (1 + mu * mu)) / ((2 + g * g) * Math.pow(1 + g * g - 2 * g * mu, 1.5))
  let or = 0, om = 0; const o = [0, 0, 0]
  for (let i = 0; i < n; i++) { const a = (i / n) ** 2 * L, b = ((i + 1) / n) ** 2 * L, st = b - a, t = (a + b) / 2, R = Math.sqrt(y0 * y0 + t * t + 2 * y0 * dy * t), h = R - RE, dr = Math.exp(-h / HR) * st, dm = Math.exp(-h / HM) * st; or += dr; om += dm; const sy = (y0 * s.y + t * mu) / R, bl = hit(R, sy, RE); if (sy < 0 && bl > 0 && (R * sy) ** 2 - (R * R - RE * RE) > 0) continue; const [lr, lm] = depthTo(R, sy, 5), T = trans(or + lr, om + lm, haze); for (let c = 0; c < 3; c++) o[c] += T[c] * (BR[c] * pr * dr + BM * haze * pm * dm) }
  const e = smooth(-.2, .3, s.y), w = smooth(0, .4, s.y), tv = trans(or, om, haze), mc = [.42, lerp(.3, .47, w), lerp(.3, .56, w)]
  return o.map((v, i) => v * 17 + mc[i] * e * (1 - tv[i]))
}
const GLSL = /* glsl */`
const float RE=6371e3,RA=6471e3; const vec3 BR=vec3(5.8e-6,13.5e-6,33.1e-6),BO=vec3(.65e-6,1.881e-6,.085e-6); const float BM=6e-6;
float hitS(float y,float dy,float R){ float b=y*dy,c=y*y-R*R,d=b*b-c; return d<0.?-1.:-b+sqrt(d); }
vec2 dep(float y,float dy){ float L=hitS(y,dy,RA); vec2 o=vec2(0); for(int i=0;i<5;i++){ float t=(float(i)+.5)/5.*L; float h=max(0.,sqrt(y*y+t*t+2.*y*dy*t)-RE); o+=exp(-h/vec2(8000.,1200.))*L/5.; } return o; }
vec3 sky(vec3 d,vec3 s,float hz){ float y0=RE+10.; float dy=max(d.y,.02),L=hitS(y0,dy,RA),mu=dot(d,s); float pr=.0596831*(1.+mu*mu),g=.76,pm=.1193662*((1.-g*g)*(1.+mu*mu))/((2.+g*g)*pow(1.+g*g-2.*g*mu,1.5)); vec2 od=vec2(0); vec3 o=vec3(0);
 for(int i=0;i<12;i++){ float a=pow(float(i)/12.,2.)*L,b=pow(float(i+1)/12.,2.)*L,st=b-a,t=(a+b)*.5,R=sqrt(y0*y0+t*t+2.*y0*dy*t); vec2 q=exp(-(R-RE)/vec2(8000.,1200.))*st; od+=q; float sy=(y0*s.y+t*mu)/R; if(sy<0.&&(R*sy)*(R*sy)-(R*R-RE*RE)>0.) continue; vec2 l=od+dep(R,sy); vec3 T=exp(-(BR*l.x+BM*hz*1.1*l.y+BO*l.x)); o+=T*(BR*pr*q.x+BM*hz*pm*q.y); }
 vec3 tv=exp(-(BR*od.x+BM*hz*1.1*od.y+BO*od.x)); float w=smoothstep(0.,.4,s.y); return o*17.+vec3(.42,mix(.3,.47,w),mix(.3,.56,w))*smoothstep(-.2,.3,s.y)*(1.-tv); }
`
export class Sky {
  readonly csm: CSM; readonly dome: THREE.Mesh; readonly sun = new THREE.Vector3(); private pm: THREE.PMREMGenerator; private envScene = new THREE.Scene(); private envRT: THREE.WebGLRenderTarget | null = null; private lastEnv = -99; private envMat: THREE.ShaderMaterial; frame = 0
  hour = 15.6; cloud = .35; rain = 0; snow = 0; exposure = 1
  private u = { sun: { value: new THREE.Vector3() }, moon: { value: new THREE.Vector3() }, sunC: { value: new THREE.Color() }, amb: { value: new THREE.Color() }, hz: { value: 1 }, cl: { value: .4 }, k: { value: 1 }, night: U.uNight, time: U.uTime, env: { value: 0 }, gnd: { value: new THREE.Color() }, veil: U.uFall, shot: U.uShot, fogC: U.uFogCol }
  constructor(private r: THREE.WebGLRenderer, private scene: THREE.Scene, readonly camera: THREE.PerspectiveCamera, private q: QualityProfile) {
    this.csm = new CSM({ camera, parent: scene, cascades: q.cascades, maxFar: q.shadowFar, mode: 'custom', shadowMapSize: q.shadow, shadowBias: -.00012, lightMargin: 260, lightFar: 900, lightNear: 1, customSplitsCallback: (n, _a, _f, br) => { br.push(...(n === 3 ? [.09, .32, 1] : n === 2 ? [.2, 1] : [1])) } }); this.csm.fade = q.cascades === 1
    this.csm.lights.forEach((l, i) => { l.shadow.normalBias = [.025, .07, .2][i]; l.shadow.radius = 1.6 }); setCSM(this.csm); if (q.rich && r.shadowMap.enabled) { softShadows(this.csm, q.shadow); look.soft = true }
    const mk = (env: number) => new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, depthTest: !env, uniforms: { ...this.u, env: { value: env } },
      vertexShader: 'varying vec3 vD; void main(){ vD=position; vec4 p=projectionMatrix*mat4(mat3(modelViewMatrix))*vec4(position,1.); gl_Position=p.xyww; }',
      fragmentShader: `varying vec3 vD; uniform vec3 sun,moon,sunC,amb,gnd,fogC; uniform float veil,hz,cl,k,night,time,env,shot; ${NOISE} ${GLSL}
float cfb(vec2 p){ float a=.5,s=0.; for(int i=0;i<5;i++){ s+=a*vn(p); p=p*2.03+vec2(1.7,9.2); a*=.5; } return s; }
void main(){ vec3 d=normalize(vD); vec3 c=sky(vec3(d.x,max(d.y,0.),d.z),sun,hz);
 float nk=night; c+=nk*(vec3(.012,.0165,.029)+vec3(.05,.032,.018)*pow(1.-clamp(d.y,0.,1.),7.));
 if(env<.5&&d.y>0.){ vec2 sp=vec2(atan(d.z,d.x)*180.,asin(d.y)*200.); vec2 ip=floor(sp); float st=h21(ip); vec2 o=fract(sp)-.5; c+=nk*step(.992,st)*smoothstep(.35,.0,length(o))*(.15+.5*h21(ip+3.))*smoothstep(.05,.4,d.y)*(1.-cl)*.6;
  float md=dot(d,moon); c+=nk*vec3(.9,.92,1.)*smoothstep(.99992,.99997,md)*1.4+nk*vec3(.05,.06,.08)*pow(max(md,0.),700.); float sd=dot(d,sun); c+=sunC*smoothstep(.99995,.99998,sd)*60.*(1.-cl*.6)+sunC*pow(max(sd,0.),1800.)*1.5; }
 if(d.y>.0){ vec2 p=d.xz/(d.y+.10)*1.15+vec2(time*.0022,time*.0008); float f=cfb(p*1.6); float w=cfb(p*vec2(.6,3.2)+4.); float cov=mix(.74,.16,cl); float a=smoothstep(cov,cov+.26,f+.10*w); float hi=smoothstep(.5,.95,cfb(p*vec2(.45,1.5)+11.))*.28*(1.-cl*.5);
  float lt=cfb((p+sun.xz*.09)*1.6); float sh=clamp(1.-(lt-f+.12)*1.7-(f-cov)*.6,.22,1.); float s2=max(dot(d,sun),0.); vec3 cc=amb*(.75+.35*(1.-cl))+sunC*(.3+.5*pow(s2,10.)*(1.-a*.7))*sh*(1.-cl*.7)*3.; cc=mix(cc,amb*.55+nk*vec3(.03,.022,.017),smoothstep(.75,1.,cl)*.7); float fade=smoothstep(.0,.16,d.y);
  c=mix(c,cc,a*fade*.95); c=mix(c,amb*1.0+sunC*.2,hi*fade*(1.-a)); }
 c=mix(c,fogC*(1.+.25*max(d.y,0.)),veil*.9); // falling snow hides the clouds
 if(env>.5) c=mix(c,vec3(dot(c,vec3(.3,.5,.2)))*vec3(1.02,1.,.97),.6*(1.-night));
 if(env>.5&&d.y<0.) c=mix(c,gnd,smoothstep(.0,-.12,d.y));
 gl_FragColor=vec4(clamp(c*k,0.,env>.5?12.:60.),mix(1.,400.,shot)); }`,
    })
    this.dome = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 32), mk(0)); this.dome.frustumCulled = false; this.dome.renderOrder = 5; scene.add(this.dome)
    this.envMat = mk(1); const em = new THREE.Mesh(new THREE.SphereGeometry(1, 32, 24), this.envMat); em.frustumCulled = false; this.envScene.add(em); this.pm = new THREE.PMREMGenerator(r)
  }
  update(dt: number, force = false) {
    const s = sunDir(this.hour, this.sun), haze = lerp(.6, 2.2, this.cloud) + (this.rain + this.snow) * 1.5, tr = sunTransmittance(s.y, lerp(1, 1.6, this.cloud)), cl = clamp(this.cloud + (this.rain + this.snow) * .6)
    U.uNight.value = smooth(.07, -.09, s.y); const nk = U.uNight.value
    const moon = this.u.moon.value.set(-s.x * .7, Math.max(.45, -s.y), -s.z * .5 - .3).normalize()
    this.u.sun.value.copy(s); this.u.hz.value = haze; this.u.cl.value = cl; this.u.sunC.value.setRGB(tr[0], tr[1], tr[2])
    const up = skyColor(new THREE.Vector3(.3, .8, .2).normalize(), s, haze), side = new THREE.Vector3(-s.x, .06, -s.z).normalize(), hz = skyColor(side, s, haze), toward = skyColor(new THREE.Vector3(s.x, .05, s.z).normalize(), s, haze)
    const g = (c: number[], a: number) => { const m = (c[0] + c[1] + c[2]) / 3; return c.map(v => lerp(v, m, a)) }, grey = cl * .75, dim = 1 - this.rain * .35 - this.snow * .05
    const U3 = (t: THREE.Color, c: number[], k = 1) => t.setRGB(c[0] * k, c[1] * k, c[2] * k)
    U3(this.u.amb.value, g(up, grey), 1.25 * dim); U3(U.uSkyAmb.value, g(up, grey), 1)
    const nF = [.016 * nk, .017 * nk, .024 * nk]; U3(U.uFogCol.value, g(hz, grey).map((v, i) => v * dim * .92 + nF[i])); U3(U.uFogSun.value, g(toward.map(v => Math.min(v, 2.2)), grey).map((v, i) => v * dim * lerp(1, .5, cl) + nF[i])); U.uFogD.value = lerp(.00007, .00026, this.cloud) + this.rain * .0013 + this.snow * .0019
    const day = s.y > -.03, L = day ? s : moon; const sI = 5.6 * (1 - cl * cl * .93) * (1 - this.rain * .9) * (1 - this.snow * .82); const mI = .085 * (1 - cl * .7)
    const col = day ? tr.map(v => v * sI) : [.55 * mI, .68 * mI, mI].map(v => v * smooth(-.03, -.12, s.y)); const pk = Math.max(...col, 1e-4)
    for (const l of this.csm.lights) { l.color.setRGB(col[0] / pk, col[1] / pk, col[2] / pk); l.intensity = pk }
    U.uSunDir.value.copy(L); U.uSunCol.value.setRGB(col[0], col[1], col[2])
    this.csm.lightDirection.copy(L).multiplyScalar(-1).normalize(); if (this.csm.lightDirection.y > -.09) { this.csm.lightDirection.y = -.09; this.csm.lightDirection.normalize() }
    const white = U.uSnow.value, gl = Math.max(0, L.y) * (.06 + white * .1), gu = .16 + white * .3; /* snow throws the light back up */ U3(this.u.gnd.value, [col[0] * gl + up[0] * gu + nk * .03, col[1] * gl + up[1] * gu + nk * .024, col[2] * gl + up[2] * (gu - .01) + nk * .018])
    this.lastEnv += dt
    if (force || this.lastEnv > 2.5) { this.lastEnv = 0; const rt = this.pm.fromScene(this.envScene, 0, .1, 10); const old = this.envRT; this.envRT = rt; this.scene.environment = rt.texture; old?.dispose() }
    this.exposure = lerp(1.0, 1.55, nk) * lerp(1, 1.25, cl * (1 - nk)) * lerp(1, 1.35, smooth(.3, .02, s.y) * (1 - nk))
    this.scene.environmentIntensity = lerp(1.22 + this.snow * .12, 4.2, nk); void this.r; void this.q
  }
  /** The farther shadows take turns: they cost the most and change the least. */
  preRender() { this.dome.position.copy(this.camera.position); this.csm.update(); if (look.soft) updateSoft(this.csm, lerp(.0075, .024, smooth(.3, .85, this.cloud))); const n = this.csm.lights.length; this.frame++; const l = n === 2 ? undefined : this.csm.lights[n - 1]; if (l) { l.shadow.autoUpdate = false; if (this.frame < 4 || this.frame % (n === 3 ? 4 : 2) === (n === 3 ? 3 : 1)) l.shadow.needsUpdate = true } if (n === 3) { const m = this.csm.lights[1]; m.shadow.autoUpdate = false; if (this.frame < 4 || this.frame % 2 === 0) m.shadow.needsUpdate = true } }
  resize() { this.csm.updateFrustums() }
}
