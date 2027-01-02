// Stretches of the city that hand-made modules rebuild: west, north, east, south edge in metres.
import type { World } from './data'
export type Box = [number, number, number, number]
export const ZONES = {
  castle: [-460, -330, 60, 360], sakura: [-460, 530, -250, 736], parks: [-396, -160, 822, 1028], sakurayama: [2360, -1094, 2474, -1058], scramble: [1160, -806, 1324, -652], kokai: [905, -742, 1290, -490], kurokami: [1455, -1275, 2000, -830],
  fujisaki: [736, -352, 1132, -210], landmarks: [340, 214, 548, 452], oldtown: [-560, -330, 580, 742], tsuboi: [742, -2336, 1502, -1560], campus: [1640, -1210, 2090, -620], fukuda: [-864, 564, -738, 662], punjab: [2242, -952, 2278, -917], masjid: [2238, -984, 2268, -955], sekidai: [948, -305, 1004, -258], festive: [-560, -240, -10, 718], tatsuta: [3655, -1785, 3830, -1530], reuse: [1460, -2100, 1502, -2062], aprice: [1404, -2426, 1468, -2348], kokaipark: [1440, -806, 1534, -740], gyomu: [-384, 700, -294, 758], youme: [1660, 225, 1866, 425], marushoku: [1030, -730, 1140, -615], kuromise: [1625, -985, 1705, -890], kokaibashi: [1238, -765, 1484, -452], ryujin: [2150, -905, 2390, -688], halal: [2228, -1046, 2258, -1004], trial: [1255, -3025, 1440, -2670], kaikan: [3176, -1450, 3350, -1308],
} satisfies Record<string, Box>
/** Where the Kikuchi line runs in a cutting under Route 3: what moves up there and what moves down here never meet. */
export const below = (x: number, z: number): boolean => x > 1350 && x < 1420 && z > -2856 && z < -2793
export const meet = (a: Box, b: Box) => a[0] < b[2] && b[0] < a[2] && a[1] < b[3] && b[1] < a[3]
/** Whether any of it lies in the part of the city that is loaded. */
export const active = (w: World, k: keyof typeof ZONES) => !w.win || meet(w.win, ZONES[k] as Box)
