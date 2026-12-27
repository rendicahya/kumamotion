// Line icons for the on-screen buttons, also used where a text names one of them.
import type { Act } from '../core/input'
export type Icon = Act | 'close' | 'gas' | 'brake' | 'stick' | 'auto' | 'exit' | 'ride'
const P: Partial<Record<Icon, string>> = {
  pause: 'M8.5 5v14M15.5 5v14', map: 'M9 4 3 6.5V20l6-2.5 6 2.5 6-2.5V4l-6 2.5zM9 4v13.5M15 6.5V20', photo: 'M3.5 8H7l1.5-2.5h7L17 8h3.5v11h-17zM12 16.7a3.4 3.4 0 1 0 0-6.8 3.4 3.4 0 0 0 0 6.8z',
  cam: 'M2.5 12S6 6 12 6s9.5 6 9.5 6-3.5 6-9.5 6-9.5-6-9.5-6zM12 14.6a2.6 2.6 0 1 0 0-5.2 2.6 2.6 0 0 0 0 5.2z', mini: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM15.8 8.2l-2.1 5.5-5.5 2.1 2.1-5.5z', jump: 'M12 19V6M6 11.5l6-6 6 6',
  punch: 'M5.6 11V8.2a1.6 1.6 0 0 1 3.2 0 1.6 1.6 0 0 1 3.2 0 1.6 1.6 0 0 1 3.2 0 1.6 1.6 0 0 1 3.2.4V14a5.6 5.6 0 0 1-5.6 5.6h-1.6A5.6 5.6 0 0 1 5.6 14zh6.6a1.7 1.7 0 0 1 0 3.4H10M8.8 8.2V11M12 8.2V11M15.2 8.2v3.2', kick: 'M8 3.5V12l-2.7 4.3V19.5H20V18c0-1.7-1.6-2.5-3.2-2.8L14 14.5 13 12V3.5M5.3 16.3H12',
  enter: 'M5 17H3.5v-4.2l2-1L8 7.5h7.2l3 4.3 2.3 1V17H19M9.2 17h5.6M7.1 19a2 2 0 1 0 0-4 2 2 0 0 0 0 4zM16.9 19a2 2 0 1 0 0-4 2 2 0 0 0 0 4zM6 11.8h12', ride: 'M6 18.5a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7zM18 18.5a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7zM6 15l3.5-6.5h6L18 15M9.5 8.5 12 15l3.5-6.5M12 15H6M8 6.5h3M15.5 8.5V6H18', exit: 'M13 4H5v16h8M10 12h10M16.5 8.5 20 12l-3.5 3.5',
  gas: 'M8 3.5h8l1 17H7zM9.6 8h4.8M9.4 12h5.2M9.2 16h5.6', brake: 'M4 6.5h16l-1.2 11H5.2zM8.5 10l.3 4M12 10v4M15.5 10l-.3 4', hand: 'M12 20.5a8.5 8.5 0 1 0 0-17 8.5 8.5 0 0 0 0 17zM10 16.5v-9h2.8a2.7 2.7 0 0 1 0 5.4H10', horn: 'M4 10v4h3l6 4V6l-6 4zM16 9a4.2 4.2 0 0 1 0 6M18.5 6.5a8 8 0 0 1 0 11',
  radio: 'M9 17.5V6l10-2v11.5M9 17.5a2.5 2 0 1 1-5 0 2.5 2 0 0 1 5 0zM19 15.5a2.5 2 0 1 1-5 0 2.5 2 0 0 1 5 0z', job: 'M7.5 9h9l1.7 4H20v4.5H4V13h1.8zM10 9V6h4v3M6.5 17.5v2M17.5 17.5v2M5.8 13h12.4', siren: 'M7.5 16.5V12a4.5 4.5 0 0 1 9 0v4.5M5 20h14v-3.5H5zM12 5V3M5.5 7.5 4 6M18.5 7.5 20 6',
  use: 'M9 12V5.2a1.5 1.5 0 0 1 3 0V10l5 1a2 2 0 0 1 1.6 2.3L18 18a3 3 0 0 1-3 2.5h-3.2a3 3 0 0 1-2.4-1.2L5.4 14a1.5 1.5 0 0 1 2.3-1.9L9 13.4', auto: 'M6 12.5l6-6 6 6M6 18.5l6-6 6 6', flip: 'M5 12a7 7 0 1 1 2.2 5.1M5 20v-4.5h4.5', close: 'M6 6l12 12M18 6 6 18', stick: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z',
}
/** The bare outline, for drawing on a canvas. */
export const outline = (n: Icon) => P[n] ?? ''
export const icon = (n: Icon) => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${P[n] ?? ''}"/></svg>`
