// The four calls of a Japanese audible pedestrian signal, computed sample by sample.
// Pitches, lengths and envelopes follow measurements of field samples: the cuckoo is two pure tones a major third apart,
// the chick a pure tone that holds for a moment and then slides down almost an octave.
import type { Bell } from '../sim/crossbell'
/** Chick pitch in Hz, t seconds into the call. */
export const chirp = (t: number) => t < .015 ? 2350 : t < .115 ? 2350 - (t - .015) * 4700 : 1705 - (t - .115) * 3950
const CHIRP = .168, HI = 1109, LO = 889
export function synthBell(b: Bell, sr: number): Float32Array<ArrayBuffer> {
  const out = new Float32Array(Math.ceil(sr * .66)), edge = (t: number, len: number) => Math.min(1, t / .004, (len - t) / .008)
  const chick = (at: number) => { let p = 0; for (let i = 0, o = Math.round(at * sr); i < CHIRP * sr; i++) { const t = i / sr; p += 2 * Math.PI * chirp(t) / sr; const g = t < .015 ? 1 : t < .115 ? 1 - (t - .015) * 6.6 : .31 - (t - .115) * 2.6; out[o + i] += (Math.sin(p) + .03 * Math.sin(3 * p)) * g * edge(t, CHIRP) } }
  const note = (at: number, f: number, len: number, v: number) => { for (let i = 0, o = Math.round(at * sr); i < len * sr; i++) { const t = i / sr, p = 2 * Math.PI * f * t; out[o + i] += (Math.sin(p) + .015 * Math.sin(3 * p)) * v * edge(t, len) } }
  if (b === 'piyo') chick(0); else if (b === 'piyopiyo') { chick(0); chick(.3) }
  else if (b === 'kakko') { note(0, HI, .108, .8); note(.385, LO, .207, 1) } else { note(0, HI, .108, .8); note(.22, HI, .108, .8); note(.39, LO, .207, 1) }
  return out
}
