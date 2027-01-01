import { createHash } from 'node:crypto'
import { readFileSync, readdirSync } from 'node:fs'
import { defineConfig, type Plugin } from 'vite'
/** Content hash and size of every data file, so the browser can keep each one until it really changes. */
const assets = () => Object.fromEntries(['data', 'tex', 'lite', 'tile'].flatMap(d => readdirSync(`public/${d}`).map(f => { const b = readFileSync(`public/${d}/${f}`); return [`${d}/${f}`, [createHash('sha256').update(b).digest('hex').slice(0, 16), b.length]] })))
/** The loading screen is drawn before the style sheet has arrived: moves the link from the head, where it holds up the first picture, to behind it. */
const late = (): Plugin => ({ name: 'late', apply: 'build', enforce: 'post', transformIndexHtml: { order: 'post', handler: h => { const m = /\s*<link rel="stylesheet"[^>]*>/.exec(h); return m && h.includes('<!--style-->') ? h.replace(m[0], '').replace('<!--style-->', () => m[0].trim()) : h } } })
/** The name of the release in a file of its own, a few bytes that a running game asks for again and again (src/core/release.ts). */
const version = (): Plugin => ({ name: 'version', apply: 'build', generateBundle: { order: 'post', handler(_, bundle) { const m = Object.values(bundle).find(c => c.type === 'chunk' && c.isEntry); if (!m) throw new Error('no main script'); this.emitFile({ type: 'asset', fileName: 'version.txt', source: m.fileName.replace(/^.*\/|\.js$/g, '') }) } } })
/** Lists the scripts, styles and fonts of a release in its page, so a running game can put them aside (src/core/release.ts). */
const shell = (): Plugin => ({ name: 'shell', apply: 'build', transformIndexHtml: { order: 'post', handler: (_, c) => [{ tag: 'script', attrs: { type: 'application/json', id: 'shell' }, children: JSON.stringify(Object.keys(c.bundle ?? {}).filter(f => /\.(js|css|woff2)$/.test(f)).map(f => './' + f)), injectTo: 'head' }] } })
export default defineConfig(({ command }) => ({
  base: './',
  plugins: [shell(), version(), late()],
  define: { __ASSETS__: JSON.stringify(command === 'build' ? assets() : {}), __LOAD__: JSON.stringify(readdirSync('public/load')) },
  build: { target: 'es2023', chunkSizeWarningLimit: 4000, assetsInlineLimit: 0 },
  // no hot reload: saving a file must not throw anyone out of a game that is running
  server: { port: 5199, strictPort: true, hmr: false, ws: false },
}))
