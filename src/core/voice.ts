// Announcements read out by the browser's own Japanese voice, where it has one.
let voice: SpeechSynthesisVoice | null | undefined
const find = () => { try { const l = speechSynthesis.getVoices().filter(v => /^ja/i.test(v.lang)); voice = l.find(v => /Nanami|Google|Kyoko|O-ren|Haruka|Ayumi/i.test(v.name)) ?? l[0] ?? (speechSynthesis.getVoices().length ? null : undefined) } catch { voice = null } }
if (typeof speechSynthesis !== 'undefined') { find(); speechSynthesis.addEventListener?.('voiceschanged', find) } else voice = null
/** Says a Japanese sentence; earlier ones that are still waiting are dropped. */
export function speak(s: string, volume: number) {
  if (voice === undefined) find(); if (!voice || volume <= 0) return
  try { speechSynthesis.cancel(); const u = new SpeechSynthesisUtterance(s); u.voice = voice; u.lang = 'ja-JP'; u.rate = .96; u.pitch = 1.05; u.volume = Math.min(1, volume); speechSynthesis.speak(u) } catch { /* the text on the screen has to do */ }
}
export function hush() { try { speechSynthesis.cancel() } catch { /* no voice */ } }
