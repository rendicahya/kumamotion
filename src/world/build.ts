// Assembles the static world in dependency order and reports progress.
import * as THREE from 'three'
import type { QualityProfile } from '../core/settings'
import { solidMaterial } from '../gfx/solid'
import { Signals } from '../sim/signals'
import { buildBackdrop } from './backdrop'
import { buildCity, loadCityMaterials, type CityMaterials, type CityOut } from './buildings'
import { buildCastle, inCastle } from './castle'
import { Collider } from './collide'
import { World } from './data'
import { buildLightMap } from './lightmap'
import { buildProps, type PropsOut } from './props'
import { buildRoads, buildWater } from './roads'
import { buildTerrain, loadGround } from './terrain'
import { Trees } from './trees'
export interface Built { w: World; col: Collider; mats: CityMaterials; city: CityOut; props: PropsOut; signals: Signals; trees: Trees; solid: THREE.MeshStandardMaterial }
export async function buildWorld(scene: THREE.Scene, q: QualityProfile, note: (id: string, en: string, f: number) => Promise<void>): Promise<Built> {
  await note('Mengunduh data kota', 'Downloading city data', .05)
  const [w, g] = await Promise.all([World.load(), loadGround(q)]); const solid = solidMaterial(g), mats = await loadCityMaterials(solid, q), col = new Collider()
  await note('Membentuk permukaan tanah', 'Shaping the terrain', .4); scene.add(await buildTerrain(w, g, q))
  await note('Membangun gedung', 'Raising the buildings', .5); const city = await buildCity(w, col, mats, inCastle, f => note('Membangun gedung', 'Raising the buildings', .5 + f * .2)); scene.add(city.group)
  await note('Menyusun Kastil Kumamoto', 'Assembling Kumamoto Castle', .72); scene.add(buildCastle(w, col, solid))
  await note('Mengaspal jalan', 'Paving the streets', .76); scene.add(buildRoads(w, col, solid, mats.sign.map!), buildWater(w))
  const signals = new Signals(w), props = buildProps(w, col, solid, mats.sign, signals); scene.add(props.group)
  await note('Menanam pohon', 'Planting trees', .84); const trees = new Trees(w, q); scene.add(trees.group); for (const t of w.j.trees) { const y = w.heightAt(t[0], t[1]); col.addPost({ x: t[0], z: t[1], r: .32 * t[3], y0: y - 1, y1: y + 5 }) }
  buildLightMap(w, [...city.lamps, ...props.lamps], city.roof, city.roofN)
  await note('Melukis cakrawala', 'Painting the horizon', .88); scene.add(await buildBackdrop(w, solid))
  return { w, col, mats, city, props, signals, trees, solid }
}
