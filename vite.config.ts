import { createHash } from 'node:crypto'
import { readFileSync, readdirSync } from 'node:fs'
import { defineConfig } from 'vite'
/** Content hash and size of every data file, so the browser can keep each one until it really changes. */
const assets = () => Object.fromEntries(['data', 'tex', 'lite'].flatMap(d => readdirSync(`public/${d}`).map(f => { const b = readFileSync(`public/${d}/${f}`); return [`${d}/${f}`, [createHash('sha256').update(b).digest('hex').slice(0, 16), b.length]] })))
export default defineConfig(({ command }) => ({
  base: './',
  define: { __ASSETS__: JSON.stringify(command === 'build' ? assets() : {}) },
  build: { target: 'es2023', chunkSizeWarningLimit: 4000, assetsInlineLimit: 0 },
  server: { port: 5199, strictPort: true },
}))
