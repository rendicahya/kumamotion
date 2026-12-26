// Pedestrian lights at every signalled crossing: a post at each kerb with a red standing and a green walking figure.
import * as THREE from 'three'
import { L, type RGB } from '../gfx/solid'
import type { Signals } from '../sim/signals'
import type { Collider } from './collide'
import type { World } from './data'
import { ChunkGeo } from './roads'
const CASE: RGB = [.3, .27, .25], POLE: RGB = [.6, .61, .62]
/** One figure, white on black, as seen through the lens. */
function figure(walk: boolean): THREE.CanvasTexture {
  const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d')!; g.fillStyle = '#090909'; g.fillRect(0, 0, 128, 128); g.strokeStyle = g.fillStyle = '#fff'; g.lineCap = g.lineJoin = 'round'; const l = (w: number, ...p: number[]) => { g.lineWidth = w; g.beginPath(); g.moveTo(p[0], p[1]); for (let i = 2; i < p.length; i += 2) g.lineTo(p[i], p[i + 1]); g.stroke() }
  g.beginPath(); g.arc(walk ? 60 : 64, 22, 11, 0, 7); g.fill(); g.fillRect(walk ? 44 : 47, 10, walk ? 30 : 34, 5) // the man in the hat
  if (walk) { l(19, 62, 46, 64, 72); l(8, 58, 43, 42, 60, 34, 72); l(8, 68, 44, 82, 58, 94, 62); l(11, 62, 76, 46, 94, 32, 112); l(11, 66, 76, 80, 92, 84, 114) } else { l(24, 64, 47, 64, 72); l(8, 47, 44, 44, 76); l(8, 81, 44, 84, 76); l(11, 57, 76, 57, 114); l(11, 71, 76, 71, 114) }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t
}
export function buildPedLights(w: World, col: Collider, solid: THREE.Material, sig: Signals): { group: THREE.Group; update(s: Signals): void } {
  const group = new THREE.Group(), G = new ChunkGeo(), J = w.j, posts: [number, number, number][] = [], heads: { x: number; y: number; z: number; a: number; it: number; ph: number }[] = [], its = [...new Set(J.signals.map(s => s.it))]; group.name = 'pedlights'
  for (const c of J.marks.cw) {
    if (!c.s) continue; let it = -1, bd = 14; for (const i of its) { const Q = J.inter[i], d = Math.hypot(Q.c[0] - c.c[0], Q.c[1] - c.c[1]) - Q.r; if (d < bd) { bd = d; it = i } } if (it < 0) continue
    let ph = 0; if (!J.inter[it].s) { let best = 1e9; ph = -1; J.signals.forEach((s, i) => { if (s.it !== it || Math.abs(s.t[0] * c.t[0] + s.t[1] * c.t[1]) < .8) return; const d = w.paths[s.e].nearest(c.c[0], c.c[1]).d; if (d < best) { best = d; ph = sig.phaseOf[i] } }); if (ph < 0) continue }
    for (const e of [-1, 1]) {
      const nx = c.t[1] * e, nz = -c.t[0] * e; let X = 0, Z = 0, ok = false
      for (let o = c.w / 2 - 1.5; o < c.w / 2 + 3.5 && !ok; o += .25) for (const k of [1, -1]) { const u = (c.d / 2 + .5) * k * e; X = c.c[0] + nx * o + c.t[0] * u; Z = c.c[1] + nz * o + c.t[1] * u; if (w.carriage(X, Z) < -.45 && w.carriage(X - nx * 2.2, Z - nz * 2.2) > 0 && !w.waterAt(X, Z) && col.free(X, Z, .16, w.groundAt(X, Z), 3)) { ok = true; break } }
      if (!ok) continue; const near = posts.find(p => Math.hypot(p[0] - X, p[1] - Z) < 1.7); let y = 0
      if (near) [X, Z, y] = near; else { y = w.groundAt(X, Z); posts.push([X, Z, y]); const g = G.at(X, Z); g.cyl(X, y - .1, Z, .055, .05, 3.5, 8, POLE, L.paint); g.cyl(X, y, Z, .08, .08, .12, 8, POLE, L.metal); col.addPost({ x: X, z: Z, r: .06, y0: y - 1, y1: y + 3.4 }) }
      const a = Math.atan2(-nx, -nz); if (heads.some(h => h.x === X && h.z === Z && Math.cos(h.a - a) > .9)) continue
      const g = G.at(X, Z), hx = X - nx * .16, hz = Z - nz * .16; g.box(hx, y + 2.6, hz, .19, .74, .075, a, CASE, L.paint, { bottom: true }); g.box(X - nx * .06, y + 2.9, Z - nz * .06, .03, .12, .07, a, POLE, L.metal, { bottom: true }); for (const v of [2.97, 3.32]) g.box(X - nx * .3, y + v - .02, Z - nz * .3, .17, .015, .07, a, CASE, L.paint, { bottom: true }); heads.push({ x: X, y, z: Z, a, it, ph })
    } }
  G.into(group, solid, true, 230)
  const plane = new THREE.PlaneGeometry(.29, .29), up = new THREE.Vector3(0, 1, 0), q = new THREE.Quaternion(), M = new THREE.Matrix4(), one = new THREE.Vector3(1, 1, 1), mk = (walk: boolean) => { const m = new THREE.InstancedMesh(plane, new THREE.MeshBasicMaterial({ map: figure(walk), toneMapped: false }), Math.max(1, heads.length)); heads.forEach((h, i) => { q.setFromAxisAngle(up, h.a); M.compose(new THREE.Vector3(h.x + Math.sin(h.a) * .24, h.y + (walk ? 2.78 : 3.14), h.z + Math.cos(h.a) * .24), q, one); m.setMatrixAt(i, M); m.setColorAt(i, new THREE.Color(.05, .05, .05)) }); m.count = heads.length; m.frustumCulled = false; group.add(m); return m }, red = mk(false), green = mk(true)
  const RED = new THREE.Color(3.2, .16, .08), GREEN = new THREE.Color(.1, 2.4, 1.5), OFF = new THREE.Color(.05, .05, .05), was = heads.map(() => '')
  return { group, update(s) { const blink = s.t % .6 < .33; let ch = false; heads.forEach((h, i) => { const m = s.man(h.it, h.ph), k = m === 'f' ? (blink ? 'g' : '-') : m; if (k === was[i]) return; was[i] = k; ch = true; red.setColorAt(i, k === 'r' ? RED : OFF); green.setColorAt(i, k === 'g' ? GREEN : OFF) }); if (ch) red.instanceColor!.needsUpdate = green.instanceColor!.needsUpdate = true } }
}
