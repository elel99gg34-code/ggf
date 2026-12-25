// node tools/dev/sim.mjs "m=golmok&b=choraengi&a=.5&n=2"  -> prints JSON from sim.html
import { createRequire } from 'node:module'; import { serve } from './serve.mjs';
const require = createRequire('/usr/lib/node_modules/'); let pw; try { pw = require('playwright'); } catch { pw = createRequire(process.cwd() + '/')('playwright'); }
const port = 9000 + Math.floor(Math.random() * 900), s = await serve(port), b = await pw.chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] }), p = await b.newPage({ viewport: { width: 320, height: 180 } });
p.on('console', m => { if (m.type() === 'error' || m.type() === 'warning' && !/GPU stall/.test(m.text())) console.log('[page]', m.text().slice(0, 600)); }); p.on('pageerror', e => console.log('[error]', e.stack.slice(0, 600)));
await p.goto(`http://localhost:${port}/tools/dev/sim.html?${process.argv[2] || ''}`); try { await p.waitForFunction('window.ready', null, { timeout: +(process.argv[3] || 55000) }); } catch { console.log('timeout', await p.evaluate('JSON.stringify({s:game?.state,t:game?.t,r:game?.round,sc:game?.score})')); }
console.log(JSON.stringify(await p.evaluate('window.out'))); await b.close(); s.close();
