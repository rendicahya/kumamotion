// Colour grade that follows the hour, the weather and the season: warm late sun, blue dusk, deep nights under warm lamps, cool rain.
import * as THREE from 'three'
import { Effect } from 'postprocessing'
import { smooth } from '../core/mathx'
import { season } from '../core/season'
/** Shadow tint, highlight tint, saturation, contrast around middle grey, lift of the blacks. */
interface Look { lo: number[]; hi: number[]; sat: number; con: number; lift: number }
const GOLD: Look = { lo: [.965, .985, 1.055], hi: [1.065, 1.005, .9], sat: 1.07, con: 1.03, lift: 0 }, DUSK: Look = { lo: [.9, .96, 1.13], hi: [1.02, .985, 1.02], sat: 1.05, con: 1.03, lift: .004 }, NIGHT: Look = { lo: [.88, .965, 1.13], hi: [1.045, 1, .945], sat: .97, con: 1.07, lift: 0 }
const GREY: Look = { lo: [.985, 1, 1.02], hi: [.985, 1, 1.01], sat: .93, con: .97, lift: .004 }, RAIN: Look = { lo: [.94, .995, 1.06], hi: [.96, 1, 1.03], sat: .84, con: .96, lift: .01 }, SNOW: Look = { lo: [.965, 1, 1.05], hi: [.985, 1, 1.02], sat: .88, con: .97, lift: .008 }
const YEAR: Record<string, number[]> = { spring: [1.012, .998, 1.006], summer: [.995, 1.006, 1], autumn: [1.012, 1, .985], winter: [.99, 1, 1.014] }
export class Grade extends Effect {
  private lo = new THREE.Vector3(1, 1, 1); private hi = new THREE.Vector3(1, 1, 1); private k = new THREE.Vector3(1, 1, 0)
  constructor() {
    super('Grade', /* glsl */`uniform vec3 gLo,gHi,gK;
void mainImage(const in vec4 c0,const in vec2 uv,out vec4 o){ vec3 c=clamp(c0.rgb,0.,1.); float l=dot(c,vec3(.2126,.7152,.0722)); c=mix(vec3(l),c,gK.x); vec3 t=mix(gLo,gHi,smoothstep(.08,.72,l)); c*=mix(t,vec3(1.),clamp((c.b-c.r)*3.2,0.,.85)*step(gHi.b,1.)); /* a warm tint would turn a blue sky green */ c=(c-.45)*gK.y+.45; c=c*(1.-gK.z)+gK.z; o=vec4(clamp(c,0.,1.),c0.a); }`)
    this.uniforms.set('gLo', new THREE.Uniform(this.lo)); this.uniforms.set('gHi', new THREE.Uniform(this.hi)); this.uniforms.set('gK', new THREE.Uniform(this.k)); this.inputColorSpace = THREE.SRGBColorSpace
  }
  /** sun: height of the sun, −1…1. */
  set(sun: number, night: number, cloud: number, rain: number, snow: number) {
    const clear = 1 - smooth(.45, .9, cloud), w: [Look, number][] = [[GOLD, smooth(.42, .06, sun) * smooth(-.05, .03, sun) * clear], [DUSK, smooth(.05, -.03, sun) * (1 - night) + Math.max(0, night - smooth(-.1, -.24, sun)) * .8], [NIGHT, night * smooth(-.1, -.24, sun)], [GREY, (1 - clear) * (1 - night) * (1 - rain - snow)], [RAIN, rain * (1 - night * .5)], [SNOW, snow * (1 - night * .5)]]
    const y = YEAR[season.now], d = 1 - night, v = (f: (l: Look) => number, base: number) => w.reduce((s, [l, a]) => s + (f(l) - base) * a, base)
    this.lo.fromArray([0, 1, 2].map(i => v(l => l.lo[i], 1))); this.hi.fromArray([0, 1, 2].map(i => v(l => l.hi[i], 1) * (1 + (y[i] - 1) * d))); this.k.set(v(l => l.sat, 1), v(l => l.con, 1), v(l => l.lift, 0))
  }
}
