// Post chain: N8AO → light shafts → bloom → AgX tone mapping + grade → SMAA. Light mode keeps the grade and swaps SMAA for FXAA.
import * as THREE from 'three'
import { BlendFunction, BloomEffect, EffectComposer, EffectPass, FXAAEffect, HueSaturationEffect, BrightnessContrastEffect, RenderPass, SMAAEffect, ToneMappingEffect, ToneMappingMode, VignetteEffect } from 'postprocessing'
// @ts-expect-error n8ao ships no types
import { N8AOPostPass } from 'n8ao'
import { view } from '../core/screen'
import type { QualityProfile } from '../core/settings'
import { Grade } from './grade'
import { Shafts } from './shafts'
import { U } from './shared'
import type { Sky } from './sky'
export class Post {
  readonly composer: EffectComposer; readonly grade = new Grade(); readonly shafts: Shafts | null; private bloom: BloomEffect | null
  constructor(r: THREE.WebGLRenderer, scene: THREE.Scene, cam: THREE.PerspectiveCamera, q: QualityProfile, private sky: Sky) {
    this.composer = new EffectComposer(r, { frameBufferType: THREE.HalfFloatType, multisampling: 0 })
    this.composer.addPass(new RenderPass(scene, cam))
    if (q.ao) { const a = new N8AOPostPass(scene, cam, view.w, view.h); Object.assign(a.configuration, { aoRadius: 2.2, distanceFalloff: .6, intensity: 2.6, gammaCorrection: false, halfRes: true, depthAwareUpsampling: true }); a.configuration.color = new THREE.Color(0, 0, 0); a.setQualityMode('Medium'); this.composer.addPass(a) }
    this.bloom = q.bloom ? new BloomEffect({ intensity: .5, luminanceThreshold: 1.15, luminanceSmoothing: .5, mipmapBlur: true, radius: .72 }) : null
    this.shafts = q.rich ? new Shafts(sky, cam, q.shadowFar) : null; const fx = [...(this.shafts ? [this.shafts] : []), ...(this.bloom ? [this.bloom] : []), new ToneMappingEffect({ mode: ToneMappingMode.AGX }), new HueSaturationEffect({ saturation: .24 }), new BrightnessContrastEffect({ contrast: .21, brightness: .012 }), this.grade, new VignetteEffect({ darkness: .34, offset: .28, blendFunction: BlendFunction.NORMAL })]
    this.composer.addPass(new EffectPass(cam, ...fx)); this.composer.addPass(new EffectPass(cam, q.lite ? new FXAAEffect() : new SMAAEffect()))
  }
  /** Lets the driver compile every surface shader side by side; one after the other on first use takes several seconds. */
  async warm(r: THREE.WebGLRenderer, scene: THREE.Scene, cam: THREE.Camera) { const old = r.getRenderTarget(); r.setRenderTarget(this.composer.inputBuffer); const done = r.compileAsync(scene, cam); r.setRenderTarget(old); await Promise.race([done, new Promise(o => setTimeout(o, 15000))]) }
  ahead(r: THREE.WebGLRenderer, scene: THREE.Scene, cam: THREE.Camera) { const old = r.getRenderTarget(); r.setRenderTarget(this.composer.inputBuffer); r.compile(scene, cam); r.setRenderTarget(old) }
  /** Follows hour and weather. */
  mood() { const s = this.sky, n = U.uNight.value; if (this.bloom) this.bloom.intensity = .45 + n * .5; this.grade.set(s.sun.y, n, s.cloud, s.rain, s.snow) }
  setSize(w: number, h: number) { this.composer.setSize(w, h) } // hands every pass its size in drawing-buffer pixels
  render(dt: number) { this.composer.render(dt) }
}
