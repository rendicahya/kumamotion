// Dev helper: screenshots through the local dev server on the real GPU. usage: node tools/shot.mjs <outDir> name:x,y,z,tx,ty,tz,hour,cloud,rain,fov ...
import { chromium } from 'playwright'
const [, , out, ...views] = process.argv
const b = await chromium.launch({ channel: 'chromium', args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--enable-unsafe-webgpu'] }), p = await b.newPage({ viewport: { width: 1600, height: 900 } })
p.on('console', m => { const t = m.text(); if (!/Download the|\[vite\]/.test(t)) console.log(`[${m.type()}]`, t.slice(0, 1500)) }); p.on('pageerror', e => console.log('ERR', e.message))
await p.goto('http://localhost:5199/'); await p.waitForFunction('window.ready===true', null, { timeout: 240000 })
for (const v of views) { const [n, a] = v.split(':'), t = Date.now(); console.log(n, await p.evaluate(`shot(${a})`), Date.now() - t, 'ms'); await p.screenshot({ path: `${out}/${n}.png` }) }
await b.close()
