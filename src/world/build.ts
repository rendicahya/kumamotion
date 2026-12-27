// Assembles the static world in dependency order and reports progress.
import * as THREE from 'three'
import type { QualityProfile } from '../core/settings'
import { decalMaterial, solidMaterial } from '../gfx/solid'
import { Signals } from '../sim/signals'
import { buildBackdrop } from './backdrop'
import { buildCity, loadCityMaterials, type CityMaterials, type CityOut } from './buildings'
import { buildCastle, inCastle, inOldtown } from './castle'
import { Collider } from './collide'
import { World } from './data'
import { buildCampus, inCampus, prepareCampus } from './campus'
import { buildFujisaki, inFujisaki, prepareFujisaki } from './fujisaki'
import { buildFukuda, inFukuda } from './fukuda'
import { buildKerbside } from './kerbside'
import { buildLandmarks, inLandmark } from './landmarks'
import { startLightMap } from './lightmap'
import { buildFestive, prepareFestive, type Festive } from './festive'
import { buildKokai } from './kokai'
import { buildKurokami, inKurokami } from './kurokami'
import { buildOldtown } from './oldtown'
import { buildParks, inPark } from './parks'
import { buildProps, type PropsOut } from './props'
import { buildPunjab, inPunjab, preparePunjab } from './punjab'
import { buildRail, inRail, prepareRail, type RailOut } from './rail'
import { buildRoads, buildWater } from './roads'
import { buildPedLights } from './pedlights'
import { buildSekidai } from './sekidai'
import { buildSakurayama, inSakurayama, prepareSakurayama } from './sakurayama'
import { buildScramble, inScramble, prepareScramble } from './scramble'
import { buildMasjid, inMasjid, prepareMasjid } from './masjid'
import { buildTerrain, loadGround, type Terrain } from './terrain'
import { buildSakura, inSakura, prepareSakura } from './sakura'
import { Trees } from './trees'
import { buildTsuboi } from './tsuboi'
import { buildYards } from './yards'
export interface Built { w: World; col: Collider; mats: CityMaterials; city: CityOut; props: PropsOut; signals: Signals; trees: Trees; ground: Terrain; festive: Festive; rail: RailOut; solid: THREE.MeshStandardMaterial }
export async function buildWorld(scene: THREE.Scene, q: QualityProfile, note: (id: string, en: string, f: number) => Promise<void>): Promise<Built> {
  await note('Mengunduh data kota', 'Downloading city data', .05)
  const [w, g] = await Promise.all([World.load(q.half), loadGround(q)]); const solid = solidMaterial(g), loading = loadCityMaterials(solid, q), col = new Collider(); prepareSakura(w); prepareFujisaki(w); prepareSakurayama(w); prepareRail(w); prepareCampus(w); preparePunjab(w); prepareScramble(w); prepareMasjid(w); prepareFestive(w); loading.catch(() => { /* reported below */ })
  await note('Membentuk permukaan tanah', 'Shaping the terrain', .4); const ground = await buildTerrain(w, g, q); scene.add(ground.group)
  await note('Membangun gedung', 'Raising the buildings', .5); const mats = await loading, city = await buildCity(w, col, mats, (n, x, z, b) => inCastle(n, x, z, b) || inOldtown(x, z, b) || inSakura(x, z) || inPark(x, z) || inKurokami(n, x, z, b) || inCampus(x, z, b) || inFukuda(x, z) || inPunjab(x, z) || inFujisaki(x, z) || inSakurayama(x, z) || inScramble(n, x, z) || inMasjid(n) || inRail(x, z) || inLandmark(n, b), f => note('Membangun gedung', 'Raising the buildings', .5 + f * .2)); scene.add(city.group); const light = startLightMap(w, city.roof, city.roofN)
  await note('Menyusun Kastil Kumamoto', 'Assembling Kumamoto Castle', .72); scene.add(buildCastle(w, col, solid))
  await note('Mengaspal jalan', 'Paving the streets', .76); scene.add(buildRoads(w, col, solid, mats.sign.map!), buildWater(w))
  const signals = new Signals(w), props = buildProps(w, col, solid, mats.sign, signals); scene.add(props.group); const sakura = buildSakura(w, col, mats); scene.add(sakura.group); const parks = buildParks(w, col, mats, decalMaterial(g)), fuji = buildFujisaki(w, col, mats, decalMaterial(g)); scene.add(parks.group); const kokai = buildKokai(w, col, mats), kuro = buildKurokami(w, col, mats); const marks = buildLandmarks(w, col, mats), scr = buildScramble(w, col, mats, decalMaterial(g)), saku = buildSakurayama(w, col, mats, decalMaterial(g)), ped = buildPedLights(w, col, solid, signals), cars = props.updateSignals; props.updateSignals = s => { cars(s); ped.update(s) }; scene.add(saku.group, scr.group, ped.group, kokai.group, kuro.group, fuji.group, marks.group)
  const old = buildOldtown(w, col, mats, decalMaterial(g)); scene.add(old.group); const rail = buildRail(w, col, mats, decalMaterial(g)); const tsuboi = buildTsuboi(w, col, mats, decalMaterial(g)); scene.add(rail.group, tsuboi.group); const campus = buildCampus(w, col, mats, decalMaterial(g)), fukuda = buildFukuda(w, col, mats, decalMaterial(g)), punjab = buildPunjab(w, col, mats, decalMaterial(g)), masjid = buildMasjid(w, col, mats, decalMaterial(g)); const seki = buildSekidai(w, col, mats, decalMaterial(g)); scene.add(campus.group, fukuda.group, punjab.group, masjid.group, seki.group)
  await note('Memagari halaman', 'Fencing the front yards', .82); scene.add(buildKerbside(w, col, mats, props.stops), buildYards(w, col, mats, city.fronts))
  await note('Menanam pohon', 'Planting trees', .84); const trees = new Trees(w, q); scene.add(trees.group); for (const t of w.j.trees) { const y = t[4] ?? w.heightAt(t[0], t[1]); if (t[3] > .3) col.addPost({ x: t[0], z: t[1], r: .32 * t[3], y0: y - 1, y1: y + 5 }) }
  const festive = buildFestive(w, col, mats, decalMaterial(g)); scene.add(festive.group); const lit = light([...city.lamps, ...props.lamps, ...sakura.lamps, ...parks.lamps, ...kokai.lamps, ...kuro.lamps, ...fuji.lamps, ...scr.lamps, ...saku.lamps, ...marks.lamps, ...old.lamps, ...rail.lamps, ...tsuboi.lamps, ...campus.lamps, ...fukuda.lamps, ...punjab.lamps, ...masjid.lamps, ...seki.lamps], festive.lamps)
  await note('Melukis cakrawala', 'Painting the horizon', .88); scene.add(await buildBackdrop(w, solid)); await lit
  props.stops.push(...w.spots); return { w, col, mats, city, props, signals, trees, ground, festive, rail, solid }
}
