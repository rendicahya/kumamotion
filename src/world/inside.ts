// The rooms behind the shop windows: worked out for every pixel of glass from the direction one looks in, with stocked walls, lamps, and furniture and people standing at different depths.
import * as THREE from 'three'
import { lateTex } from '../core/assets'
let goods: Promise<THREE.Texture> | null = null
/** The sheet of goods and lettering shared by all shops (tools/14-stores.mjs). */
export const storeSheet = () => goods ??= lateTex('tex/stores.webp', { srgb: true, aniso: 16 })
// pictures of stocked walls, in the order they have on that sheet; the last two are on tex/inside.webp (tools/21-inside.mjs)
const W = { cloth: 0, dress: 1, shoe: 2, cos: 3, good: 4, daily: 5, glasses: 6, bake: 7, veg: 8, fresh: 9, drink: 10, sweet: 11, liquor: 12, kitchen: 13, toy: 14, bag: 15, books: 16, wall: 17 }
const T = { none: 0, people: 1, dummies: 2, plants: 3, flowers: 4, tables: 5, desk: 6, till: 7, shelf: 8, rack: 9 }
/** back wall, side walls, depth in metres, warmth of the light, what stands near the window, what stands behind it, how much of it, 1 without a pane; one line for every shopfront of tools/4-signs.mjs */
const KIND: [number, number, number, number, number, number, number, number][] = [
  [W.drink, W.sweet, 6, 0, T.shelf, T.people, .8, 0], [W.liquor, W.wall, 4.5, .9, T.tables, T.tables, .9, 0], [W.kitchen, W.wall, 4.5, .7, T.tables, T.tables, .9, 0], [W.liquor, W.wall, 5, .75, T.tables, T.tables, .8, 0],
  [W.cloth, W.dress, 4.5, .2, T.dummies, T.rack, .9, 0], [W.cos, W.daily, 7, 0, T.shelf, T.people, .7, 0], [W.wall, W.wall, 4, .5, 0, 0, 0, 0], [W.wall, W.wall, 4, .5, 0, 0, 0, 0],
  [W.wall, W.wall, 5, .2, T.plants, T.desk, .4, 0], [W.wall, W.wall, 4, .6, T.plants, T.people, .35, 0], [W.wall, W.wall, 4.5, .9, T.plants, T.desk, .45, 0], [W.fresh, W.liquor, 4, .6, T.till, T.people, .8, 0],
  [W.wall, W.wall, 6, .1, T.plants, T.desk, .45, 0], [W.sweet, W.toy, 5, .4, T.shelf, T.people, .8, 0], [W.wall, W.wall, 4, .3, 0, 0, 0, 0], [W.wall, W.cos, 5, .2, T.plants, T.people, .42, 0],
  [W.glasses, W.wall, 5, 0, T.desk, T.people, .65, 0], [W.good, W.daily, 7, 0, T.shelf, T.people, .8, 0], [W.cloth, W.dress, 2.4, .35, T.dummies, T.rack, .9, 0], [W.wall, W.wall, 4, .3, 0, 0, 0, 0],
  [W.veg, W.drink, 4, .4, T.people, T.till, .5, 1], [W.fresh, W.kitchen, 4, .1, T.people, 0, .5, 1], [W.kitchen, W.bake, 3.5, .4, T.people, 0, .6, 1], [W.wall, W.wall, 4, .3, T.flowers, T.people, .9, 1],
  [W.bake, W.bake, 4, .7, T.till, T.people, .7, 0], [W.books, W.books, 5, .5, T.people, T.people, .45, 1], [W.liquor, W.wall, 4, .7, T.tables, T.tables, .9, 0], [W.liquor, W.kitchen, 4, .9, T.tables, T.tables, .95, 0],
  [W.sweet, W.liquor, 4, .5, T.till, T.people, .7, 0], [W.dress, W.cloth, 4.5, .25, T.dummies, T.rack, .9, 0], [W.wall, W.wall, 4.5, 0, T.desk, T.people, .7, 0], [W.kitchen, W.wall, 4.5, .7, T.tables, T.tables, .9, 0],
  [W.wall, W.wall, 4, .1, T.plants, T.desk, .6, 0], [W.shoe, W.bag, 4.5, .3, T.people, T.shelf, .5, 1], [W.wall, W.books, 3.5, .9, 0, T.plants, .4, 0], [W.glasses, W.glasses, 4, .3, T.desk, T.people, .6, 0],
]
export async function loadInside(): Promise<Record<string, THREE.IUniform>> {
  const [g, i] = await Promise.all([storeSheet(), lateTex('tex/inside.webp', { srgb: true, aniso: 4 })]), a = KIND.map(k => new THREE.Vector4(k[0], k[1], k[2], k[3])), b = KIND.map(k => new THREE.Vector4(k[4], k[5], k[6], k[7])); return { tSt: { value: g }, tIn: { value: i }, sKa: { value: a }, sKb: { value: b } }
}
/** room(kind, where on the front in metres, its width and height, the way one looks (along, up, in), seed, size of a pixel at one metre, metres to the window) gives what is seen through the glass. */
export const INSIDE = /* glsl */`
#ifdef PROBE
uniform sampler2D tSt,tIn; uniform vec4 sKa[${KIND.length}],sKb[${KIND.length}];
// a stretch of wall: goods up to 2.2 m, paint above
vec3 shelfWall(float id,vec2 m,vec3 paint,float px){ if(m.y>2.2) return paint; vec2 f=vec2(fract(m.x/4.4),1.-m.y/2.2); if(id>15.5) return textureLod(tIn,(vec2((id-16.)*512.+1.,1025.)+f*vec2(510.,254.))/vec2(1024.,2560.),log2(max(px*116.,1.))).rgb;
 return textureLod(tSt,(vec2(mod(id,4.)*512.+1.,floor(id/4.)*256.+1.)+f*vec2(508.,252.))/vec2(2048.,3712.),log2(max(px*116.,1.))).rgb; }
// one row of things standing in the room; a: is there anything here
vec4 standing(float ty,vec2 m,float w,float seed,float dens,float px){ if(ty<.5||m.y<0.||m.y>1.98||m.x<.05||m.x>w-.05) return vec4(0.);
 bool wide=ty>4.5; float cw=wide?2.35:ty>1.5?1.05:1.45, tw=wide?2.:1., n=max(1.,floor(w/cw)); cw=w/n; float ci=floor(m.x/cw), h=h21(vec2(ci+3.1,seed*61.7+ty)), h2=h21(vec2(seed*23.9+ty,ci+7.7)); if(h>dens) return vec4(0.);
 float x=m.x-ci*cw-(cw-tw)*(wide?.5:.2+.6*h2); if(x<0.||x>tw) return vec4(0.); if(!wide&&h2>.5||ty>8.5&&h2>.5) x=tw-x;
 vec2 o; if(ty<1.5) o=vec2(floor(h2*7.99)*128.,0.); else if(ty<2.5) o=vec2(floor(h2*3.99)*128.,256.); else if(ty<3.5) o=vec2(512.+floor(h2*1.99)*128.,256.); else if(ty<4.5) o=vec2(768.+floor(h2*1.99)*128.,256.); else if(ty<5.5) o=vec2(floor(h2*3.99)*256.,512.); else o=vec2((ty-6.)*256.,768.);
 vec2 uv=(o+clamp(vec2(x,2.-m.y)*128.,vec2(1.),vec2(tw*128.-1.,255.)))/vec2(1024.,2560.); float l=min(log2(max(px*128.,1.)),4.); return vec4(textureLod(tIn,uv,l).rgb,smoothstep(.3,.7,textureLod(tIn,uv+vec2(0.,.5),l).r)); }
vec3 room(int k,vec2 p,vec2 wh,vec3 rd,float seed,float fp,float cd){
 vec4 A=sKa[k],B=sKb[k]; float D=A.z, H=max(2.5,wh.y*.8), ix=1./(abs(rd.x)<1e-4?1e-4:rd.x), iy=1./(abs(rd.y)<1e-4?1e-4:rd.y); vec3 lamp=mix(vec3(.93,.98,1.),vec3(1.,.74,.46),A.w)*mix(1.,.8,A.w), paint=mix(vec3(.7,.71,.7),vec3(.42,.31,.22),A.w);
 float tx=(rd.x>0.?wh.x-p.x:-p.x)*ix, ty=(rd.y>0.?H-p.y:-p.y)*iy, tz=D/rd.z, t=min(tz,min(tx,ty)); vec3 q=vec3(p,0.)+rd*t; float px=fp*(cd+t); vec3 c;
 if(t==tz){ float m=wh.x/max(1.,floor(wh.x/4.4+.5)); c=shelfWall(A.x,vec2(q.x*4.4/m+seed*3.,q.y),paint,px); } else if(t==tx) c=shelfWall(A.y,vec2(q.z+(rd.x>0.?1.7:0.),q.y),paint,px)*.8;
 else if(rd.y>0.){ vec2 g=abs(fract(vec2(q.x/1.9+.5,q.z/1.7+.35))-.5); c=vec3(.62)+4.*smoothstep(.06+px,.04,A.w>.55?length(g*vec2(1.9,1.7))*.5:max(g.y*1.7*.5,(g.x-.33)*.4)); }
 else { vec2 g=fract(q.xz/(A.w>.55?vec2(1.2,.14):vec2(.6))); c=mix(vec3(.46,.45,.42),vec3(.24,.15,.09)*(.75+.5*h21(floor(q.xz/vec2(1.2,.14)))),step(.55,A.w)); c*=1.-.25*step(min(g.x,g.y),.02)*smoothstep(.02,.004,px); }
 c*=.5+.5*exp(-max(q.z,0.)*.12); c*=.72+.28*smoothstep(0.,1.6,q.y);
 float z=2.1+seed*.6; if(z<D-.3&&z/rd.z<t){ vec3 e=vec3(p,0.)+rd*(z/rd.z); vec4 s=standing(B.y,e.xy,wh.x,seed+.37,B.z,fp*(cd+z)); c=mix(c,s.rgb*.95,s.a); c*=1.-.35*(1.-s.a)*smoothstep(.35,0.,e.y)*step(.5,B.y); }
 z=B.x>4.5?.95:.55; if(z/rd.z<t){ vec3 e=vec3(p,0.)+rd*(z/rd.z); vec4 s=standing(B.x,e.xy,wh.x,seed,B.z,fp*(cd+z)); c=mix(c,s.rgb*1.05,s.a); }
 return c*lamp; }
#endif
`
