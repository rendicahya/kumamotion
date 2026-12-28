// Name plates of bus line E at its stops: fixed to the pole that stands there, or on one of their own.
import * as THREE from 'three'
import type { Stop } from '../sim/busline'
import { Geo, L, meshOf } from '../gfx/solid'
import { SignGeo, signMaterial } from './buildings'
import type { World } from './data'
const CW = 256, CH = 128, COLS = 6, FONT = '"Yu Gothic","Hiragino Kaku Gothic ProN","Noto Sans JP","Meiryo",sans-serif'
export function busPosts(w: World, ways: { stops: Stop[]; path: { at(d: number): number[] } }[], solid: THREE.Material): THREE.Group {
  const all = ways.flatMap((W, dir) => W.stops.slice(0, -1).map(s => ({ s, dir, o: W.path.at(s.d) }))).filter(q => w.here(q.s.p[0], q.s.p[1], -20)), rows = Math.ceil(all.length / COLS) || 1, c = document.createElement('canvas'); c.width = CW * COLS; c.height = CH * rows; const g = c.getContext('2d')!, sg = new SignGeo(c.width, c.height), geo = new Geo(), out = new THREE.Group(); out.name = 'busposts'; g.textBaseline = 'middle'; g.textAlign = 'center'
  const put = (s: string, x: number, y: number, px: number, max: number, col: string, weight = 700) => { g.font = `${weight} ${px}px ${FONT}`; g.fillStyle = col; g.fillText(s, x, y, max) }
  all.forEach(({ s, dir, o }, i) => {
    const x = i % COLS * CW, y = (i / COLS | 0) * CH; g.fillStyle = '#fbfbf8'; g.fillRect(x, y, CW, CH); g.fillStyle = '#16235c'; g.fillRect(x, y, CW, 36); g.fillStyle = '#fff'; g.beginPath(); g.roundRect(x + 8, y + 5, 62, 26, 6); g.fill(); put('E2-2', x + 39, y + 19, 22, 58, '#16235c', 900); put(dir ? '桜町バスターミナル 方面' : '竜田口駅前・光の森駅 方面', x + 162, y + 19, 18, 178, '#fff'); put(s.n[0], x + CW / 2, y + 70, 38, CW - 20, '#111', 900); put(s.n[1], x + CW / 2, y + 106, 17, CW - 20, '#444', 500)
    // the pole that is there already, else a new one
    let p = s.p, own = true; for (const q of w.j.props.bus) if (Math.hypot(q[0] - s.p[0], q[1] - s.p[1]) < (own ? 6 : Math.hypot(p[0] - s.p[0], p[1] - s.p[1]))) { p = [q[0], q[1]]; own = false } s.p = p; const h = w.groundAt(p[0], p[1]); if (own) { geo.cyl(p[0], h, p[1], .035, .035, 2.5, 8, [.62, .64, .65], L.metal); geo.cyl(p[0], h, p[1], .19, .16, .1, 12, [.4, .4, .4], L.concrete) }
    for (const k of [1, -1]) sg.rect(p[0] + o[2] * k * .05, h + 2.06, p[1] + o[3] * k * .05, .62, .31, o[2] * k, o[3] * k, [x, y, CW, CH], .5); geo.box(p[0], h + 1.895, p[1], .325, .33, .03, Math.atan2(o[2], o[3]), [.85, .85, .83], L.paint, { bottom: true })
  })
  const T = new THREE.CanvasTexture(c); T.colorSpace = THREE.SRGBColorSpace; T.anisotropy = 8; T.flipY = false; for (const m of [meshOf(geo.build(), solid), meshOf(sg.build(), signMaterial(T), false)]) if (m) out.add(m); return out
}
