// node tools/dev/shot.mjs <path> <out.png> [w] [h] [waitExpr] -- screenshots a page of the project
import { createRequire } from 'node:module'; import { serve } from './serve.mjs';
const require = createRequire('/usr/lib/node_modules/'); let pw; try { pw = require('playwright'); } catch { pw = createRequire(process.cwd() + '/')('playwright'); }
const [, , url, out, w = 1400, h = 700, wait = 'window.ready'] = process.argv; const port = 9000 + Math.floor(Math.random() * 900); const s = await serve(port);
const b = await pw.chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] }); const p = await b.newPage({ viewport: { width: +w, height: +h } });
p.on('console', m => console.log('[page]', m.text().slice(0, 400))); p.on('pageerror', e => console.log('[error]', e.stack.slice(0, 600)));
await p.goto(`http://localhost:${port}${url}`); try { await p.waitForFunction(wait, null, { timeout: 60000 }); } catch (e) { console.log('timeout'); }
await p.screenshot({ path: out }); await b.close(); s.close();
