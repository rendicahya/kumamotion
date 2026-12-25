// Dev helper: drives the real game in Chromium on the GPU. usage: node tools/play.mjs <outDir> <scenario.mjs> [url]
import { chromium } from 'playwright'; import { pathToFileURL } from 'url'; import path from 'path'
const [, , out, sc, url = 'http://localhost:5199/#dev'] = process.argv, b = await chromium.launch({ channel: 'chromium', args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] }), p = await b.newPage({ viewport: { width: 1600, height: 900 } })
p.on('console', m => { const x = m.text(); if (!/Download the|\[vite\]|X3595|GPU stall/.test(x)) console.log(`[${m.type()}]`, x.slice(0, 900)) }); const seen = new Set(); p.on('pageerror', e => seen.has(e.message) || seen.add(e.message) && console.log('ERR', e.message, (e.stack ?? '').split('\n').slice(1, 4).join(' | ')))
const t = Date.now(); await p.goto(url); await p.waitForFunction('window.ready===true', null, { timeout: 240000 }); console.log('ready', Date.now() - t, 'ms')
const shot = n => p.screenshot({ path: `${out}/${n}.png` }), wait = ms => p.waitForTimeout(ms), cdp = await p.context().newCDPSession(p); await cdp.send('Debugger.enable'); cdp.on('Debugger.paused', e => { console.log('HANG\n' + e.callFrames.slice(0, 10).map(f => f.functionName + ' ' + f.url.split('/').pop().split('?')[0] + ':' + (f.location.lineNumber + 1) + ':' + f.location.columnNumber).join('\n')); process.exit(3) })
// a frozen page prints its call stack instead of waiting for ever
const ev = c => { const w = setTimeout(() => cdp.send('Debugger.pause'), 20000); return p.evaluate(c).finally(() => clearTimeout(w)) }
await (await import(pathToFileURL(path.resolve(sc)))).default({ p, shot, wait, ev }); await b.close()
