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
import { startLightMap, type LampSpot } from './lightmap'
import { buildFestive, prepareFestive, type Festive } from './festive'
import { buildKokai } from './kokai'
import { buildKokaibashi, prepareKokaibashi } from './kokaibashi'
import { buildKokaiPark, inKokaiPark, prepareKokaiPark } from './kokaipark'
import { buildKurokami, inKurokami } from './kurokami'
import { buildOldtown } from './oldtown'
import { buildParks, inPark } from './parks'
import { buildProps, type PropsOut } from './props'
import { buildPunjab, inPunjab, preparePunjab } from './punjab'
import { buildRail, inRail, prepareRail, type RailOut } from './rail'
import { buildAprice, inAprice, prepareAprice } from './aprice'
import { buildGyomu, inGyomu, prepareGyomu } from './gyomu'
import { buildReuse, inReuse, prepareReuse } from './reuse'
import { buildCovers } from './covers'
import { buildRoads, buildWater } from './roads'
import { buildPedLights } from './pedlights'
import { buildSekidai } from './sekidai'
import { buildSakurayama, inSakurayama, prepareSakurayama } from './sakurayama'
import { buildScramble, inScramble, prepareScramble } from './scramble'
import { buildMasjid, inMasjid, prepareMasjid } from './masjid'
import { buildTerrain, loadGround, type Terrain, type GroundTextures } from './terrain'
import { buildMall } from './mall'
import { buildSakura, inSakura, prepareSakura } from './sakura'
import { buildTatsuta, inTatsuta, prepareTatsuta } from './tatsuta'
import { Trees } from './trees'
import { Lawn, loadCover } from './lawn'
import { buildTsuboi } from './tsuboi'
import { buildKuromise, inKuromise, prepareKuromise } from './kuromise'
import { buildMarushoku, inMarushoku, prepareMarushoku } from './marushoku'
import { buildHalal, inHalal, prepareHalal } from './halal'
import { buildKaikan, inKaikan, prepareKaikan } from './kaikan'
import { buildTrial, inTrial, prepareTrial } from './trial'
import { buildRoute3, prepareRoute3 } from './route3'
import { buildKitahara, prepareKitahara } from './kitahara'
import { buildRyujin, onLevee, prepareRyujin } from './ryujin'
import { buildYards } from './yards'
import { buildYoume, inYoume, prepareYoume } from './youme'
import { active, type ZONES } from './zones'
export interface Built { w: World; col: Collider; mats: CityMaterials; city: CityOut; props: PropsOut; signals: Signals; trees: Trees; /** blades of grass, where the graphics allow it */ lawn: Lawn | null; ground: Terrain; festive: Festive; rail: RailOut; solid: THREE.MeshStandardMaterial; tex: GroundTextures }
export async function buildWorld(scene: THREE.Scene, q: QualityProfile, note: (id: string, en: string, f: number) => Promise<void>, square?: { x: number; z: number; size: number }): Promise<Built> {
  await note('Mengunduh data kota', 'Downloading city data', .05)
  const world = World.load(q.half, square), [w, g] = await Promise.all([world, loadGround(q, world)]);
  // on a phone only the quarters that lie in the loaded part are built
  const when = (k: keyof typeof ZONES, f: () => void) => { if (active(w, k)) f() }, part = <T extends { group: THREE.Group; lamps: LampSpot[] }>(k: keyof typeof ZONES, f: () => T) => active(w, k) ? f() : { group: new THREE.Group(), lamps: [] as LampSpot[] };
  const cover = q.rich && !square ? loadCover(w) : null; cover?.catch(() => { /* reported below */ }); const solid = solidMaterial(g), loading = loadCityMaterials(solid, q), col = new Collider(); when('sakura', () => prepareSakura(w)); when('fujisaki', () => prepareFujisaki(w)); when('sakurayama', () => prepareSakurayama(w)); prepareRail(w); when('campus', () => prepareCampus(w)); when('punjab', () => preparePunjab(w)); when('scramble', () => prepareScramble(w)); when('masjid', () => prepareMasjid(w)); when('festive', () => prepareFestive(w)); when('tatsuta', () => prepareTatsuta(w)); when('reuse', () => prepareReuse(w)); when('aprice', () => prepareAprice(w)); when('gyomu', () => prepareGyomu(w)); when('kokaipark', () => prepareKokaiPark(w)); when('youme', () => prepareYoume(w)); when('marushoku', () => prepareMarushoku(w)); when('kuromise', () => prepareKuromise(w)); when('kokaibashi', () => prepareKokaibashi(w)); when('ryujin', () => { prepareRyujin(w); prepareKitahara(w) }); when('halal', () => prepareHalal(w)); when('trial', () => { prepareRoute3(w); prepareTrial(w) }); when('kaikan', () => prepareKaikan(w)); loading.catch(() => { /* reported below */ })
  await note('Membentuk permukaan tanah', 'Shaping the terrain', .4); const ground = await buildTerrain(w, g, q); scene.add(ground.group)
  await note('Membangun gedung', 'Raising the buildings', .5); const mats = await loading, city = await buildCity(w, col, mats, (n, x, z, b) => inCastle(n, x, z, b) || inOldtown(x, z, b) || inSakura(x, z) || inPark(x, z) || inKurokami(n, x, z, b) || inCampus(x, z, b) || inFukuda(x, z) || inPunjab(x, z) || inFujisaki(x, z) || inSakurayama(x, z) || inScramble(n, x, z) || inMasjid(n) || inRail(x, z) || inTatsuta(x, z) || inReuse(x, z) || inAprice(x, z) || inGyomu(x, z) || inKokaiPark(x, z) || inYoume(x, z) || inMarushoku(x, z) || inKuromise(x, z) || onLevee(x, z) || inHalal(x, z) || inTrial(x, z) || inKaikan(n, x, z, b) || inLandmark(n, b), f => note('Membangun gedung', 'Raising the buildings', .5 + f * .2)); scene.add(city.group); const light = startLightMap(w, city.roof, city.roofN)
  await note('Menyusun Kastil Kumamoto', 'Assembling Kumamoto Castle', .72); when('castle', () => scene.add(buildCastle(w, col, solid)))
  await note('Mengaspal jalan', 'Paving the streets', .76); scene.add(buildRoads(w, col, solid, mats.sign.map!), buildCovers(w), buildWater(w))
  const signals = new Signals(w), props = buildProps(w, col, solid, mats.sign, signals); scene.add(props.group); const sakura = part('sakura', () => buildSakura(w, col, mats)), mall = part('sakura', () => buildMall(w, col, mats, q.lite)); scene.add(sakura.group, mall.group); const parks = part('parks', () => buildParks(w, col, mats, decalMaterial(g))), fuji = part('fujisaki', () => buildFujisaki(w, col, mats, decalMaterial(g))); scene.add(parks.group); const kokai = part('kokai', () => buildKokai(w, col, mats)), kuro = part('kurokami', () => buildKurokami(w, col, mats)); const marks = part('landmarks', () => buildLandmarks(w, col, mats)), scr = part('scramble', () => buildScramble(w, col, mats, decalMaterial(g))), saku = part('sakurayama', () => buildSakurayama(w, col, mats, decalMaterial(g))), ped = buildPedLights(w, col, solid, signals), cars = props.updateSignals; props.updateSignals = s => { cars(s); ped.update(s) }; scene.add(saku.group, scr.group, ped.group, kokai.group, kuro.group, fuji.group, marks.group)
  const old = part('oldtown', () => buildOldtown(w, col, mats, decalMaterial(g))); scene.add(old.group); const rail = buildRail(w, col, mats, decalMaterial(g)); const tsuboi = part('tsuboi', () => buildTsuboi(w, col, mats, decalMaterial(g))); scene.add(rail.group, tsuboi.group); const campus = part('campus', () => buildCampus(w, col, mats, decalMaterial(g))), fukuda = part('fukuda', () => buildFukuda(w, col, mats, decalMaterial(g))), punjab = part('punjab', () => buildPunjab(w, col, mats, decalMaterial(g))), masjid = part('masjid', () => buildMasjid(w, col, mats, decalMaterial(g))); const seki = part('sekidai', () => buildSekidai(w, col, mats, decalMaterial(g))); scene.add(campus.group, fukuda.group, punjab.group, masjid.group, seki.group); const tatsuta = part('tatsuta', () => buildTatsuta(w, col, mats, decalMaterial(g))), reuse = part('reuse', () => buildReuse(w, col, mats)), aprice = part('aprice', () => buildAprice(w, col, mats, decalMaterial(g))), kpark = part('kokaipark', () => buildKokaiPark(w, col, mats, decalMaterial(g))); const gyomu = part('gyomu', () => buildGyomu(w, col, mats, decalMaterial(g))); const youme = part('youme', () => buildYoume(w, col, mats, decalMaterial(g))); const maru = part('marushoku', () => buildMarushoku(w, col, mats, decalMaterial(g))), kmise = part('kuromise', () => buildKuromise(w, col, mats, decalMaterial(g))), kbridge = part('kokaibashi', () => buildKokaibashi(w, col, mats, decalMaterial(g))); const ryujin = part('ryujin', () => buildRyujin(w, col, mats, decalMaterial(g))), kita = part('ryujin', () => buildKitahara(w, col, mats, decalMaterial(g))), halal = part('halal', () => buildHalal(w, col, mats, decalMaterial(g))), trial = part('trial', () => buildTrial(w, col, mats, decalMaterial(g))), kaikan = part('kaikan', () => buildKaikan(w, col, mats, decalMaterial(g))), route3 = part('trial', () => ({ ...buildRoute3(w, col, mats), lamps: [] })); scene.add(halal.group, trial.group, kaikan.group, route3.group, ryujin.group, kita.group, kbridge.group, maru.group, kmise.group, tatsuta.group, reuse.group, aprice.group, kpark.group, gyomu.group, youme.group)
  await note('Memagari halaman', 'Fencing the front yards', .82); scene.add(buildKerbside(w, col, mats, props.stops), buildYards(w, col, mats, city.fronts))
  await note('Menanam pohon', 'Planting trees', .84); const trees = new Trees(w, q); scene.add(trees.group); for (const t of w.j.trees) { const y = t[4] ?? w.heightAt(t[0], t[1]); if (t[3] > .3) col.addPost({ x: t[0], z: t[1], r: .32 * t[3], y0: y - 1, y1: y + 5 }) }
  const festive: Festive = active(w, 'festive') ? buildFestive(w, col, mats, decalMaterial(g), q) : { group: new THREE.Group(), lamps: {}, dress() { /* nothing here */ }, update: () => false, lit: () => false, on: () => false, stand: () => null }; scene.add(festive.group); const lit = light([...city.lamps, ...props.lamps, ...sakura.lamps, ...parks.lamps, ...kokai.lamps, ...kuro.lamps, ...fuji.lamps, ...scr.lamps, ...saku.lamps, ...marks.lamps, ...old.lamps, ...rail.lamps, ...tsuboi.lamps, ...campus.lamps, ...fukuda.lamps, ...punjab.lamps, ...masjid.lamps, ...seki.lamps, ...tatsuta.lamps, ...reuse.lamps, ...aprice.lamps, ...gyomu.lamps, ...kpark.lamps, ...youme.lamps, ...maru.lamps, ...kmise.lamps, ...kbridge.lamps, ...ryujin.lamps, ...kita.lamps, ...halal.lamps, ...trial.lamps, ...kaikan.lamps], festive.lamps)
  await note('Melukis cakrawala', 'Painting the horizon', .88); scene.add(await buildBackdrop(w, solid)); await lit
  let lawn: Lawn | null = null; if (cover) { const c = await cover; for (const o of scene.children) if (o.name && !['terrain', 'trees', 'water', 'city', 'yards'].includes(o.name)) c.add(o); lawn = new Lawn(w, q, c, g); scene.add(lawn.mesh) }
  props.stops.push(...w.spots); return { w, col, mats, city, props, signals, trees, lawn, ground, festive, rail, solid, tex: g }
}
