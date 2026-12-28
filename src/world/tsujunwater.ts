// Falling water: curtains over a weir or a cliff, the arcs let out of the bridge, spray that carries a rainbow when the sun stands behind the viewer.
import * as THREE from 'three'
import { U, stdMat } from '../gfx/shared'
type P3 = [number, number, number]
const G = 9.81
export interface Puff { x: number; y: number; z: number; /** spread, height it rises to, how many, size of one, how dense */ r: number; h: number; n: number; s: number; a: number; /** only while the bridge lets water out */ jet?: boolean }
export class Falls {
  private p: number[] = []; private n: number[] = []; private u: number[] = []; private k: number[] = []; private i: number[] = []
  private grid(a: number, b: number, f: (i: number, j: number) => { p: number[]; n: number[]; u: number[]; k: number[] }) { const o = this.p.length / 3; for (let j = 0; j <= b; j++) for (let i = 0; i <= a; i++) { const q = f(i, j); this.p.push(...q.p); this.n.push(...q.n); this.u.push(...q.u); this.k.push(...q.k) } for (let j = 0; j < b; j++) for (let i = 0; i < a; i++) { const q = o + j * (a + 1) + i, r = q + a + 1; this.i.push(q, r, q + 1, q + 1, r, r + 1) } }
  /** From the line a–b outwards along d and down by `drop`; reach: how far out it lands, wide: how much it spreads. */
  curtain(a: P3, b: P3, d: [number, number], reach: number, wide: number, drop: number, k: number, seed: number) {
    const m = 40, W = Math.hypot(b[0] - a[0], b[2] - a[2]), T = Math.sqrt(2 * drop / G), cx = (a[0] + b[0]) / 2, cz = (a[2] + b[2]) / 2; this.grid(16, m, (i, j) => { const t = (j / m) ** .8, e = i / 16 * 2 - 1, y = -drop * t * t, o = reach * t + .5 * Math.max(0, .12 - t) * -4, w = 1 + (wide - 1) * t + .12 * Math.sin(e * 5 + seed) * t, bow = Math.cos(e * 1.5) * reach * .12 * t; return { p: [cx + (b[0] - a[0]) / 2 * e * w + d[0] * (o + bow), a[1] + y, cz + (b[2] - a[2]) / 2 * e * w + d[1] * (o + bow)], n: [d[0], .35, d[1]], u: [e * W / 2 + seed, t * T], k: [k * Math.min(1, (1 - Math.abs(e)) * 4 + .15), drop > 10 ? 1 : .3] } })
  }
  /** Broken water over the stones below the weir. */
  foam(on: (s: number, u: number) => [number, number], W: (x: number, z: number) => number | null, _h: Int16Array, _n: number) {
    const VX = on(0, 0)[0] + 5.2; this.grid(22, 34, (i, j) => { const s = 38 + i / 22 * 24, u = 17 - j / 34 * 46, [x, z] = on(s, u), wl = W(x - VX, z), ok = wl !== null && wl < 103.5; return { p: [x, (wl !== null && wl < 103.5 ? wl : 102) + .045, z], n: [0, 1, 0], u: [s, -u * .16], k: [ok ? .95 * Math.min(1, .35 + Math.max(0, 1 - Math.abs(u - 8) / 16)) : 0, -1] } })
  }
  mesh(): THREE.Mesh {
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3)); g.setAttribute('aUv', new THREE.Float32BufferAttribute(this.u, 2)); g.setAttribute('aK', new THREE.Float32BufferAttribute(this.k, 2)); g.setIndex(this.i)
    const o = new THREE.Mesh(g, stdMat({ color: 0xe8eef0, roughness: .55, transparent: true, depthWrite: false, side: THREE.DoubleSide }, { key: 'tjfall', wet: 0, snow: 0, vPars: 'attribute vec2 aUv,aK; varying vec2 vU,vK;', vBegin: 'vU=aUv; vK=aK;', fPars: 'varying vec2 vU,vK;',
      color: `{ float a; if(vK.y<0.){ vec2 q=vec2(vU.x*1.3,vU.y*6.-uTime*1.5); float n=vn(q+vec2(vn(q*.5+3.)*2.,0.))*.6+vn(q*2.7+vec2(0.,-uTime*1.1))*.4; a=smoothstep(.56,.78,n)*.8; } else { float t=vU.y-uTime, s=vn(vec2(vU.x*3.1,t*2.6))*.5+vn(vec2(vU.x*8.7,t*4.7+3.))*.32+vn(vec2(vU.x*19.,t*7.))*.18, far=smoothstep(.2,3.2,vU.y)*vK.y; a=mix(smoothstep(.16,.52,s),smoothstep(.34,.66,s),far); a*=mix(1.,.86,far); diffuseColor.rgb*=mix(.78,1.08,s); } diffuseColor.a=a*vK.x; }`, ao: 'reflectedLight.indirectDiffuse*=1.25; reflectedLight.indirectSpecular*=.5; reflectedLight.directDiffuse+=diffuseColor.rgb*uSunCol*.05;' })); o.renderOrder = 3; o.frustumCulled = false; return o
  }
}
/** The arcs of water. Every point knows how long ago its water left the spout, so opening and closing run down the arc. */
export class Jets {
  private p: number[] = []; private n: number[] = []; private a: number[] = []; private i: number[] = []; private u = { uFlow: { value: new THREE.Vector2(-1, 1e9) } }; private o: THREE.Mesh | null = null
  /** From o along d (level, length 1) at v metres a second down to height y; returns where it lands. */
  add(o: P3, d: [number, number], v: number, y: number): [number, number] {
    const up = 1.1, T = (up + Math.sqrt(up * up + 2 * G * (o[1] - y))) / G, m = 44, S = 14, side = [-d[1], d[0]]; for (const [k, r0, r1, al] of [[0, .16, .75, 1], [1, .2, 1.35, .62], [2, .24, 2.15, .3]]) { const b = this.p.length / 3; for (let j = 0; j <= m; j++) { const t = j / m * T, vy = up - G * t, L = Math.hypot(v, vy), drag = 1 - .035 * t * (k + .4), x = v * t * drag, Y = up * t - G * t * t / 2, r = r0 + (r1 - r0) * (t / T) ** 1.15, nx = -vy / L, ny = v / L; for (let s = 0; s <= S; s++) { const w = s / S * 6.2832, c = Math.cos(w), e = Math.sin(w), N = [d[0] * nx * e + side[0] * c, ny * e, d[1] * nx * e + side[1] * c]; this.p.push(o[0] + d[0] * x + N[0] * r, o[1] + Y + N[1] * r, o[2] + d[1] * x + N[2] * r); this.n.push(...N); this.a.push(t, s / S, r, al) } } for (let j = 0; j < m; j++) for (let s = 0; s < S; s++) { const q = b + j * (S + 1) + s, e = q + S + 1; this.i.push(q, e, q + 1, q + 1, e, e + 1) } }
    return [o[0] + d[0] * v * T * .95, o[2] + d[1] * v * T * .95]
  }
  mesh(): THREE.Mesh {
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3)); g.setAttribute('aJ', new THREE.Float32BufferAttribute(this.a, 4)); g.setIndex(this.i)
    const o = new THREE.Mesh(g, stdMat({ color: 0xf2f6f8, roughness: .5, transparent: true, depthWrite: false, side: THREE.DoubleSide }, { key: 'tjjet', wet: 0, snow: 0, uniforms: this.u, vPars: `attribute vec4 aJ; varying vec4 vJ; float jh(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);} float jn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(jh(i),jh(i+vec2(1,0)),f.x),mix(jh(i+vec2(0,1)),jh(i+vec2(1,1)),f.x),f.y);}`,
      vBegin: 'vJ=aJ; { float q=(aJ.x-uTime)*5.5; transformed+=normal*(jn(vec2(q,sin(aJ.y*6.2832)*1.4+cos(aJ.y*6.2832)*1.4+aJ.w*9.))-.42)*aJ.z*1.15; }', fPars: 'varying vec4 vJ; uniform vec2 uFlow;',
      color: '{ float q=vJ.x-uTime, an=abs(vJ.y-.5)*vJ.z*9.+vJ.w*7., s=vn(vec2(q*7.,an))*.42+vn(vec2(q*17.,an*2.3))*.33+vn(vec2(q*43.,an*5.))*.25, age=smoothstep(.1,1.6,vJ.x); float a=mix(smoothstep(.02,.3,s),smoothstep(.34,.64,s),age)*vJ.w*mix(1.,.8,age); a*=smoothstep(uFlow.x,uFlow.x-.12,vJ.x)*smoothstep(uFlow.y,uFlow.y+.18,vJ.x); vec3 V=normalize(cameraPosition-vWP); a*=smoothstep(.0,.55,abs(dot(V,normalize(vWN))))*.75+.25; diffuseColor.rgb*=mix(.82,1.06,s); diffuseColor.a=a; if(a<.01) discard; }', ao: 'reflectedLight.indirectDiffuse*=1.35; reflectedLight.indirectSpecular*=.5; { vec3 v=normalize(vWP-cameraPosition); reflectedLight.directDiffuse+=diffuseColor.rgb*uSunCol*(.06+.16*pow(max(dot(v,uSunDir),0.),3.)); }' }))
    o.renderOrder = 4; o.frustumCulled = false; o.visible = false; return this.o = o
  }
  /** Seconds since the plug came out (below zero: closed) and after how many it went back in. */
  flow(t: number, left: number) { this.o!.visible = t >= 0; this.u.uFlow.value.set(t, t - left) }
}
export class Mist {
  readonly points: THREE.Points; private m: THREE.ShaderMaterial
  constructor(l: Puff[]) {
    const p: number[] = [], a: number[] = [], b: number[] = []; for (const o of l) for (let i = 0; i < o.n; i++) { const w = Math.random() * 6.283, r = Math.sqrt(Math.random()) * o.r; p.push(o.x + Math.cos(w) * r, o.y, o.z + Math.sin(w) * r); a.push(o.h, o.s * (.6 + Math.random() * .8), o.a, Math.random()); b.push(o.jet ? 1 : 0) }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('aA', new THREE.Float32BufferAttribute(a, 4)); g.setAttribute('aB', new THREE.Float32BufferAttribute(b, 1))
    this.m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { uTime: U.uTime, uSky: U.uSkyAmb, uSun: U.uSunCol, uDir: U.uSunDir, uNight: U.uNight, uWind: U.uWind, uGush: { value: 0 }, uRes: { value: new THREE.Vector2(1, 1) }, uCam: { value: new THREE.Matrix3() }, uPj: { value: new THREE.Vector2(1, 1) } },
      vertexShader: 'attribute vec4 aA; attribute float aB; uniform float uTime,uGush; uniform vec2 uWind,uRes; varying float vA; void main(){ float t=fract(uTime*(.09+.07*aA.w)+aA.w*7.3); vec3 p=position; p.y+=aA.x*(1.-(1.-t)*(1.-t))*.8; p.xz+=uWind*t*2.6+vec2(sin(aA.w*40.+t*3.),cos(aA.w*31.+t*2.))*t*aA.y*.35; vec4 v=viewMatrix*vec4(p,1.); gl_Position=projectionMatrix*v; float s=aA.y*(.55+t); gl_PointSize=min(900.,s*projectionMatrix[1][1]*uRes.y/max(.1,-v.z)); vA=aA.z*sin(3.1416*pow(t,.7))*mix(1.,uGush,aB)*smoothstep(s*.3,s*1.4,-v.z); }',
      fragmentShader: `uniform vec3 uSky,uSun,uDir; uniform float uNight; uniform vec2 uRes,uPj; uniform mat3 uCam; varying float vA; void main(){ float d=length(gl_PointCoord-.5)*2.; float a=vA*pow(max(0.,1.-d),1.4); if(a<.002) discard; vec3 c=uSky*.85+uSun*.16+vec3(.012)*uNight;
 vec2 n=(gl_FragCoord.xy/uRes*2.-1.)/uPj; vec3 v=normalize(uCam*vec3(n,-1.)); float g=degrees(acos(clamp(dot(v,-uDir),-1.,1.))), k=(g-40.2)/2.3; // the bow stands 40 to 42 degrees from the shadow of one's head
 if(k>-.3&&k<1.3){ vec3 r=clamp(vec3(1.5-abs(k-1.)*3.2,1.4-abs(k-.52)*4.2,1.4-abs(k-.12)*3.8),0.,1.); c+=r*uSun*.36*smoothstep(.03,.1,uDir.y); a*=1.+.8*max(r.r,max(r.g,r.b)); }
 gl_FragColor=vec4(c,a); }` })
    this.points = new THREE.Points(g, this.m); this.points.frustumCulled = false; this.points.renderOrder = 6
  }
  update(cam: THREE.PerspectiveCamera, px: number, gush: number) { const u = this.m.uniforms; u.uRes.value.set(px * cam.aspect, px); u.uCam.value.setFromMatrix4(cam.matrixWorld); u.uPj.value.set(cam.projectionMatrix.elements[0], cam.projectionMatrix.elements[5]); u.uGush.value = gush }
}
