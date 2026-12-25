// 눈으로 확인하는 모음 그림을 만든다:  node test/visual/sheet.mjs <이름> <출력.png>
// 이름은 test/visual/<이름>.sheet.js 파일. 각 파일은 async (root) => void 를 기본 내보내기 한다.
import { build } from 'esbuild';
import { icons, stickers } from '../../scripts/library.mjs';
import { createRequire } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';
import path from 'node:path';
import fs from 'node:fs';

const require = createRequire(import.meta.url);
let pw;
try { pw = require('playwright'); } catch { pw = require('/opt/node22/lib/node_modules/playwright'); }
const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '../..');
const [name, out, width = "1500", only = ""] = process.argv.slice(2);
const tmp = fs.mkdtempSync(path.join(process.env.TMPDIR || '/tmp', 'sheet-'));
await build({
  stdin: { contents: `import run from ${JSON.stringify(path.join(here, `${name}.sheet.js`))}; run(document.getElementById('root')).then(() => { window.DONE = true; }, (e) => { window.FAIL = e.stack || String(e); });`, resolveDir: root },
  define: { ONLY: JSON.stringify(only) }, bundle: true, format: "esm", outfile: path.join(tmp, 'sheet.js'), loader: { '.json': 'json' }, logLevel: 'error',
  plugins: [{ name: 'library', setup(b) { b.onResolve({ filter: /^virtual:library$/ }, () => ({ path: 'library', namespace: 'lib' })); b.onLoad({ filter: /.*/, namespace: 'lib' }, () => ({ contents: `export const stickers = ${JSON.stringify(stickers())}; export const icons = ${JSON.stringify(icons())};`, loader: 'js' })); } }],
});
fs.symlinkSync(path.join(root, 'src/renderer/fonts'), path.join(tmp, 'fonts'));
fs.writeFileSync(path.join(tmp, 'index.html'), `<!doctype html><meta charset="utf-8"><style>body{margin:0;font:12px "Noto Sans CJK KR",sans-serif;background:#fff;color:#222}#root{padding:16px}</style><div id="root"></div><script type="module" src="./sheet.js"></script>`);
const browser = await pw.chromium.launch({ args: ['--allow-file-access-from-files'] });
const page = await browser.newPage({ viewport: { width: +width, height: 900 } });
page.on('console', (m) => console.log(`[${m.type()}]`, m.text()));
page.on('pageerror', (e) => console.log('[pageerror]', e.stack));
await page.goto(pathToFileURL(path.join(tmp, 'index.html')).href);
await page.waitForFunction('window.DONE || window.FAIL', null, { timeout: 50000 });
const fail = await page.evaluate('window.FAIL');
if (fail) { console.error(fail); process.exitCode = 1; }
await page.screenshot({ path: out, fullPage: true });
await browser.close();
fs.rmSync(tmp, { recursive: true, force: true });
