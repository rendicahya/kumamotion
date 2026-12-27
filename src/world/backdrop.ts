// Distant relief rings (Kinpō-zan, Aso rim, Ariake sea) and the ring of simple buildings beyond the playable area.
import * as THREE from 'three'
import far from '../data/far.json'
import { fetchBin, loadTex } from '../core/assets'
import { hash } from '../core/mathx'
import { stdMat } from '../gfx/shared'
import { Geo, L, meshOf, type RGB } from '../gfx/solid'
import type { World } from './data'
export async function buildBackdrop(w: World, solid: THREE.Material): Promise<THREE.Group> {
  const grp = new THREE.Group(); grp.name = 'backdrop'
  type Box = [number, number, number, number]; const J = w.j, out = (b: Box, x: number, z: number) => Math.max(b[0] - x, x - b[2], b[1] - z, z - b[3])
  const ring = async (k: 'mid' | 'far', inner: Box, sink: number) => {
    const c = far[k], [buf, tex] = await Promise.all([fetchBin(`data/${k}.bin`), loadTex(`data/${k}.webp`, { srgb: true })]), d = new Int16Array(buf), G = c.g, h = new Float32Array(G * G); for (let j = 0; j < G; j++) { let v = 0; for (let i = 0; i < G; i++) { v += d[j * G + i]; h[j * G + i] = v / 10 } }
    const pos = new Float32Array(G * G * 3), uv = new Float32Array(G * G * 2), idx: number[] = [], X = (i: number) => c.x + (i + .5) / G * c.size, Z = (j: number) => c.z + (j + .5) / G * c.size
    for (let j = 0; j < G; j++) for (let i = 0; i < G; i++) { const q = j * G + i, x = X(i), z = Z(j), r = Math.hypot(x, z); pos[q * 3] = x; pos[q * 3 + 1] = h[q] - r * r / 14.6e6 - (out(inner, x, z) < 90 ? sink : 0); pos[q * 3 + 2] = z; uv[q * 2] = (i + .5) / G; uv[q * 2 + 1] = (j + .5) / G }
    for (let j = 0; j < G - 1; j++) for (let i = 0; i < G - 1; i++) { const a = j * G + i; if (out(inner, X(i), Z(j)) < 0 && out(inner, X(i + 1), Z(j + 1)) < 0) continue; idx.push(a, a + G, a + G + 1, a, a + G + 1, a + 1) }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals()
    const m = new THREE.Mesh(g, stdMat({ map: tex, roughness: .95, color: 0xffffff }, { key: 'far', wet: 0, lamp: 0, color: '{ vec3 c=diffuseColor.rgb; float vg=smoothstep(.0,.09,(2.*c.g-c.r-c.b)/(c.r+c.g+c.b)+.05*smoothstep(.0,.3,(c.g-c.b)/(c.g+.01)))*(1.-smoothstep(.3,.42,c.g)), D=distance(vWP,cameraPosition), k=1.-smoothstep(700.,2600.,D); float cr=vn(vWP.xz*.13)*.6+vn(vWP.xz*.31)*.4; diffuseColor.rgb=mix(c*.72,c*vec3(.34,.42,.30)*mix(1.,.45+1.1*cr,k),vg); snowO=1.; snowK=mix(.95,.62,vg)+smoothstep(80.,500.,vWP.y)*.3; snowP=vWP.xz*mix(.02,.3,k); }', emissive: 'totalEmissiveRadiance+=uNight*vec3(1.,.72,.42)*step(.985,h21(floor(vWP.xz/14.)))*smoothstep(.22,.42,dot(diffuseColor.rgb,vec3(.4)))*.5;' })); m.matrixAutoUpdate = false; m.frustumCulled = false; grp.add(m)
  }
  await Promise.all([ring('mid', [J.x0 + 46, J.z0 + 46, J.x1 - 46, J.z1 - 46], 1.2), ring('far', [-7000, -7000, 7000, 7000], 30)])
  const G = new Geo(); const pal: RGB[] = [[.86, .85, .82], [.78, .77, .74], [.82, .76, .68], [.7, .7, .71], [.9, .89, .87]]
  w.j.far.forEach((b, k) => { const l = b.l, n = l.length / 2, c = pal[Math.floor(hash(k) * pal.length)]; for (let i = 0; i < n; i++) { const j = (i + 1) % n, ax = l[i * 2] / 10, az = l[i * 2 + 1] / 10, bx = l[j * 2] / 10, bz = l[j * 2 + 1] / 10; G.quad([bx, b.g - 2, bz], [ax, b.g - 2, az], [ax, b.t, az], [bx, b.t, bz], c, L.wall) } const v = Array.from({ length: n }, (_, i) => new THREE.Vector2(l[i * 2] / 10, l[i * 2 + 1] / 10)); let t: number[][] = []; try { t = THREE.ShapeUtils.triangulateShape(v, []) } catch { /* degenerate */ } const rc: RGB = b.t - b.g < 9 ? [.38, .39, .42] : [.6, .6, .59]; for (const [a, d, e] of t) { const s = (v[d].x - v[a].x) * (v[e].y - v[a].y) - (v[e].x - v[a].x) * (v[d].y - v[a].y), q = s > 0 ? [a, e, d] : [a, d, e]; G.tri([v[q[0]].x, b.t, v[q[0]].y], [v[q[1]].x, b.t, v[q[1]].y], [v[q[2]].x, b.t, v[q[2]].y], rc, L.plain) } })
  const m = meshOf(G.build(), solid, false); if (m) grp.add(m); return grp
}
