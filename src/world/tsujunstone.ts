// Rough blocks laid in courses: the masonry of Tsūjun Bridge, drawn stone by stone in the shader.
import * as THREE from 'three'
import { stdMat } from '../gfx/shared'
/** Bent sheets of masonry. Kinds: 0 wall, 1 wedge stones of the arch, 3 kerb, 4 the top with its three lines of cover slabs. */
export class Mason {
  private p: number[] = []; private n: number[] = []; private u: number[] = []; private k: number[] = []; private i: number[] = []
  /** f gives x, y, z and the place on the wall in metres for every corner of an a by b grid. */
  sheet(a: number, b: number, f: (i: number, j: number) => number[], kind: number, flip: boolean) {
    const o = this.p.length / 3, G = new THREE.BufferGeometry(), p: number[] = [], ix: number[] = []; for (let j = 0; j <= b; j++) for (let i = 0; i <= a; i++) { const q = f(i, j); p.push(q[0], q[1], q[2]); this.u.push(q[3], q[4]); this.k.push(kind) }
    for (let j = 0; j < b; j++) for (let i = 0; i < a; i++) { const q = j * (a + 1) + i, r = q + a + 1; if (flip) ix.push(q, r, q + 1, q + 1, r, r + 1); else ix.push(q, q + 1, r, q + 1, r + 1, r) }
    G.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); G.setIndex(ix); G.computeVertexNormals(); const N = G.attributes.normal.array; for (let i = 0; i < p.length; i++) { this.p.push(p[i]); this.n.push(N[i]) } for (const q of ix) this.i.push(o + q); G.dispose()
  }
  build(): THREE.BufferGeometry { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3)); g.setAttribute('aUv', new THREE.Float32BufferAttribute(this.u, 2)); g.setAttribute('aK', new THREE.Float32BufferAttribute(this.k, 1)); g.setIndex(this.i); g.computeBoundingSphere(); return g }
}
export function stoneMaterial(): THREE.MeshStandardMaterial {
  return stdMat({ roughness: .93 }, { key: 'tjstone', vPars: 'attribute vec2 aUv; attribute float aK; varying vec2 vU; varying float vK;', vBegin: 'vU=aUv; vK=aK;',
    fPars: /* glsl */`varying vec2 vU; varying float vK; vec2 sT; float sM;
// one course of stones of uneven length: distance to the nearest joint, tilt towards it, a number for the stone
vec4 course(vec2 q,vec2 S){ float row=floor(q.y/S.y), x=q.x/S.x+h21(vec2(row,3.7))*9., i=floor(x), f=x-i; float l=(h21(vec2(i,row))-.5)*.56, r=1.+(h21(vec2(i+1.,row))-.5)*.56; if(f<l){ i-=1.; f+=1.; r=1.+l; l=(h21(vec2(i,row))-.5)*.56; } else if(f>r){ i+=1.; f-=1.; l=r-1.; r=1.+(h21(vec2(i+1.,row))-.5)*.56; }
 float a=(f-l)*S.x,b=(r-f)*S.x,g=fract(q.y/S.y)*S.y,h=S.y-g; vec2 t=vec2(b<a?1.:-1.,h<g?1.:-1.)*vec2(smoothstep(.055,.0,min(a,b)),smoothstep(.055,.0,min(g,h))); return vec4(min(min(a,b),min(g,h)),t,h21(vec2(i*.73+1.3,row*1.17))); }
`,
    color: /* glsl */`
{ int K=int(vK+.5); vec2 q=vU; float cd=distance(vWP,cameraPosition), fw=max(length(fwidth(vU)),1e-4); q+=(vec2(vn(vU*1.7),vn(vU*1.7+9.))-.5)*.13; vec2 S=K==1?vec2(.56,.74):K==3?vec2(1.15,.6):K==4?vec2(.86,1.02):vec2(.68,.46); float gap=1., lawn=0.;
 if(K==0){ float r=floor(q.y/S.y); q.y+=(vn(vec2(q.x*.32,r*2.))-.5)*.1; }
 if(K==4){ float b=abs(abs(vU.y)-1.72); b=min(b,abs(vU.y)); gap=1.-smoothstep(.47,.5,b+(vn(vU*4.)-.5)*.05); lawn=smoothstep(.45,.62,b)*smoothstep(.95,.7,b)+smoothstep(2.25,2.45,abs(vU.y)); q=vec2(vU.x,mod(vU.y+.5+.0001,1.72)); q.y=min(q.y,1.01); q.x+=floor((vU.y+.5)/1.72)*3.37; }
 vec4 c=course(q,S); float seam=smoothstep(.0,.017+fw*.7,c.x+(vn(vU*13.)-.5)*.016), t=c.w, n1=vn(vU*6.3), n2=vn(vU*23.), big=fbm2(vU*.23+3.), far=smoothstep(.06,.3,fw); seam=mix(seam,.86,far);
 vec3 col=mix(vec3(.088,.083,.074),vec3(.162,.152,.13),t*.7+n1*.3)*mix(.72,1.22,n2)*mix(.8,1.12,n1);
 float li=smoothstep(.5,.72,fbm2(vU*.31+11.)*.62+t*.3+n1*.14)*(.4+.6*smoothstep(.35,.6,n2)); col=mix(col,vec3(.235,.23,.145)*mix(.75,1.15,n1),li*.6); // yellowish lichen
 float st=smoothstep(.55,.8,vn(vec2(vU.x*1.1,vU.y*.11)+2.)); if(K<2) col*=1.-.45*st; // dark where rain runs down
 float mo=smoothstep(.56,.76,fbm2(vU*.6+5.)*.7+.3*n1+(K==0?.16*smoothstep(110.,101.,vWP.y):0.)+(K==3?.16:0.)); col=mix(col,vec3(.062,.082,.026)*mix(.7,1.5,n2),mo*.72);
 col=mix(vec3(.02,.018,.014)+vec3(.03,.045,.012)*mo,col,seam);
 if(K==4){ vec3 gr=mix(vec3(.2,.185,.16),vec3(.3,.285,.25),n2)*mix(.8,1.1,big), gs=mix(vec3(.05,.09,.02),vec3(.1,.115,.038),n2)*uGrass.rgb; gr=mix(gr,gs,clamp(lawn*smoothstep(.3,.55,n1*.6+big*.5),0.,1.)*.9); col=mix(gr,col*1.5,gap); seam=mix(1.,seam,gap); }
 sT=(c.yz*.5*gap*(1.-far)+(vec2(vn(vU*19.+1.),vn(vU*19.+31.))-.5)*.9+(vec2(vn(vU*7.+1.),vn(vU*7.+31.))-.5)*.8)*(1.-smoothstep(25.,90.,cd)); sM=seam; diffuseColor.rgb=col*(K==1?1.12:1.); }`,
    normal: '{ vec3 p1=dFdx(vWP),p2=dFdy(vWP); vec2 d1=dFdx(vU),d2=dFdy(vU); vec3 N=normalize(vWN), T=p1*d2.y-p2*d1.y, B=p2*d1.x-p1*d2.x; T-=N*dot(N,T); B-=N*dot(N,B); float l=max(length(T),length(B)); if(l>1e-9){ float sg=sign(d1.x*d2.y-d1.y*d2.x); vec3 wn=normalize(N+(normalize(T)*sT.x+normalize(B)*sT.y)*sg*.75); normal=normalize((viewMatrix*vec4(wn,0.)).xyz); } }',
    ao: 'reflectedLight.indirectDiffuse*=mix(.5,1.,sM); reflectedLight.directDiffuse*=mix(.55,1.,sM);' })
}
