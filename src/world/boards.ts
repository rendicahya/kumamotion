// Boards and small signs cut from their own sheet (tools/16-parks.mjs): parks and single shops off the main streets.
import type * as THREE from 'three'
import { lateTex } from '../core/assets'
import SHEET from '../data/parks.json'
import { ranged } from '../gfx/range'
import { meshOf } from '../gfx/solid'
import { SignGeo, signMaterial, type Rect } from './buildings'
import type { Face } from './face'
export const PLATES = SHEET.name as unknown as Record<string, Rect>
let mat: Promise<THREE.Material> | undefined
export class Boards {
  readonly sg = new SignGeo(SHEET.w, SHEET.h)
  /** On a wall: u metres along it, middle at height y. */
  put(F: Face, u: number, y: number, W: number, H: number, k: string, glow = .2, d = .03) { const c = F.P(u, y, d); this.sg.rect(c[0], c[1], c[2], W, H, F.nx, F.nz, PLATES[k], glow) }
  into(group: THREE.Group, range: number) { void (mat ??= lateTex('tex/parks.webp', { srgb: true, aniso: 16 }).then(t => signMaterial(t))).then(m => { const o = meshOf(this.sg.build(), m, false); if (o) group.add(ranged(o, range)) }).catch(() => { /* stands without its lettering */ }) }
}
