// Sun shadows that are crisp where they touch the ground and grow softer with the distance to whatever casts them.
// Beside its depth, each shadow map keeps a plain copy that can be read, to find how far away the caster is.
import * as THREE from 'three'
import type { CSM } from 'three/addons/csm/CSM.js'
/** Near cascades treated this way; the far ones are too coarse for it to show. */
export const SOFT = 2
export const P = { uBlk: { value: [] as THREE.Texture[] }, /** width and depth of the map in metres, tangent of the sun's radius */ uBk: { value: Array.from({ length: SOFT }, () => new THREE.Vector3(1, 1, .008)) }, uLX: { value: new THREE.Vector3(1, 0, 0) }, uLY: { value: new THREE.Vector3(0, 1, 0) } }
export const SOFT_PARS = /* glsl */`
#if defined( USE_SHADOWMAP ) && defined( SHADOWMAP_TYPE_PCF )
uniform sampler2D uBlk[${SOFT}]; uniform vec3 uBk[${SOFT}]; uniform vec3 uLX,uLY;
float getSoft(sampler2DShadow m,sampler2D b,vec3 k,vec2 size,float bias,vec4 c){
 c.xyz/=c.w; c.z+=bias; if(c.x<0.||c.x>1.||c.y<0.||c.y>1.||c.z>1.) return 1.;
 // a wide search on slanted ground must follow its slope, or the ground would shade itself
 float px=1./size.x, nl=dot(vWN,uSunDir); vec2 sl=nl>.06?vec2(dot(vWN,uLX),dot(vWN,uLY))/nl:vec2(0.); sl*=min(1.,7./max(length(sl),.001)); vec2 g=sl*k.x/k.y;
 float phi=interleavedGradientNoise(gl_FragCoord.xy)*PI2, R=clamp(k.z*26./k.x,2.*px,13.*px), s=0., n=0.;
 for(int i=0;i<8;i++){ vec2 o=vogelDiskSample(i,8,phi)*R; float d=1.-textureLod(b,c.xy+o,0.).r; if(d>.0001&&d<c.z+dot(o,g)-.00006){ s+=d; n+=1.; } }
 if(n<.5) return 1.;
 float r=clamp((c.z-s/n)*k.y*k.z/k.x,1.2*px,13.*px); s=0.; phi+=1.7;
 for(int i=0;i<12;i++){ vec2 o=vogelDiskSample(i,12,phi)*r; s+=textureLod(m,vec3(c.xy+o,c.z+dot(o,g)),0.); }
 return s/12.; }
#endif
`
export function softShadows(csm: CSM, size: number) {
  const C = THREE.ShaderChunk as Record<string, string>, call = /getShadow\( directionalShadowMap\[ i \][^?]*?vDirectionalShadowCoord\[ i \] \)/g; let hits = 0
  C.lights_fragment_begin = C.lights_fragment_begin.split('\n').map(l => { if (!l.includes('CSM_cascades[UNROLLED_LOOP_INDEX]') || !call.test(l)) return l; call.lastIndex = 0; hits++; return `#if defined( SOFT_SUN ) && ( UNROLLED_LOOP_INDEX < ${SOFT} )\n${l.replace(call, 'getSoft( directionalShadowMap[ i ], uBlk[ i ], uBk[ i ], directionalLightShadow.shadowMapSize, directionalLightShadow.shadowBias, vDirectionalShadowCoord[ i ] )')}\n#else\n${l}\n#endif` }).join('\n')
  if (!hits) console.warn('soft shadows: the shader of three.js has changed')
  csm.lights.slice(0, SOFT).forEach((l, i) => { const t = new THREE.WebGLRenderTarget(size, size, { format: THREE.RedFormat, type: THREE.FloatType, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, generateMipmaps: false }), d = new THREE.DepthTexture(size, size, THREE.UnsignedIntType); d.format = THREE.DepthFormat; d.compareFunction = THREE.LessEqualCompare; d.minFilter = d.magFilter = THREE.LinearFilter; t.depthTexture = d; l.shadow.map = t; P.uBlk.value[i] = t.texture })
}
/** angle: apparent radius of the sun, wider behind thin cloud. */
export function updateSoft(csm: CSM, angle: number) {
  csm.lights.slice(0, SOFT).forEach((l, i) => { const c = l.shadow.camera; P.uBk.value[i].set(c.right - c.left, c.far - c.near, angle) }); const e = csm.lights[0].shadow.camera.matrixWorld.elements; P.uLX.value.set(e[0], e[1], e[2]); P.uLY.value.set(e[4], e[5], e[6])
}
