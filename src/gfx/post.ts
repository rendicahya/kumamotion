// Post chain: N8AO → bloom → AgX tone mapping + grade → SMAA.
import * as THREE from 'three'
import { BlendFunction, BloomEffect, EffectComposer, EffectPass, HueSaturationEffect, BrightnessContrastEffect, RenderPass, SMAAEffect, ToneMappingEffect, ToneMappingMode, VignetteEffect } from 'postprocessing'
// @ts-expect-error n8ao ships no types
import { N8AOPostPass } from 'n8ao'
import type { QualityProfile } from '../core/settings'
export class Post {
  readonly composer: EffectComposer; private bloom: BloomEffect; private ao: { configuration: Record<string, unknown>; setSize(w: number, h: number): void } | null = null
  constructor(r: THREE.WebGLRenderer, scene: THREE.Scene, cam: THREE.Camera, q: QualityProfile) {
    this.composer = new EffectComposer(r, { frameBufferType: THREE.HalfFloatType, multisampling: 0 })
    this.composer.addPass(new RenderPass(scene, cam))
    if (q.ao) { const a = new N8AOPostPass(scene, cam, innerWidth, innerHeight); Object.assign(a.configuration, { aoRadius: 2.2, distanceFalloff: .6, intensity: 2.6, gammaCorrection: false, halfRes: true, depthAwareUpsampling: true }); a.configuration.color = new THREE.Color(0, 0, 0); a.setQualityMode('Medium'); this.composer.addPass(a); this.ao = a }
    this.bloom = new BloomEffect({ intensity: .5, luminanceThreshold: 1.15, luminanceSmoothing: .5, mipmapBlur: true, radius: .72 })
    const fx = [this.bloom, new ToneMappingEffect({ mode: ToneMappingMode.AGX }), new HueSaturationEffect({ saturation: .24 }), new BrightnessContrastEffect({ contrast: .21, brightness: .012 }), new VignetteEffect({ darkness: .34, offset: .28, blendFunction: BlendFunction.NORMAL })]
    this.composer.addPass(new EffectPass(cam, ...fx)); this.composer.addPass(new EffectPass(cam, new SMAAEffect()))
  }
  setNight(n: number) { this.bloom.intensity = .45 + n * .5 }
  setSize(w: number, h: number) { this.composer.setSize(w, h); this.ao?.setSize(w, h) }
  render(dt: number) { this.composer.render(dt) }
}
