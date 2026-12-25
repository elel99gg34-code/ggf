// 앱을 dist/ 에 모은다: 화면(app.js, app.css), 메인 프로세스, 글꼴, 스티커·아이콘 자료, 배경 제거 모델
import { build } from 'esbuild';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { uiIcons, writeLibrary } from './library.mjs';
import { packagesIn, writeNotices } from './notices.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'); const at = (...p) => path.join(root, ...p);
const require = createRequire(import.meta.url); const { version } = JSON.parse(fs.readFileSync(at('package.json'), 'utf8')); const dev = process.argv.includes('--dev');
const out = at('dist'); const web = path.join(out, 'renderer'); fs.rmSync(out, { recursive: true, force: true }); fs.mkdirSync(web, { recursive: true });

/** 화면 코드에 적힌 이름 가운데 Lucide 아이콘인 것만 골라 담는다 */
const iconPlugin = { name: 'ui-icons', setup(b) {
  b.onResolve({ filter: /^virtual:ui-icons$/ }, () => ({ path: 'ui-icons', namespace: 'ui-icons' }));
  b.onLoad({ filter: /.*/, namespace: 'ui-icons' }, () => {
    const js = at('src/renderer/js'); const files = fs.readdirSync(js, { recursive: true }).filter((f) => f.endsWith('.js') && /^(ui|editor[\\/]tools)[\\/]|^app\.js$|^main\.js$/.test(f)); const lu = require('@iconify-json/lucide/icons.json'); const names = new Set();
    for (const f of files) for (const m of fs.readFileSync(path.join(js, f), 'utf8').matchAll(/'([a-z0-9]+(?:-[a-z0-9]+)*)'/g)) if (lu.icons[m[1]] || lu.aliases?.[m[1]]) names.add(m[1]);
    return { contents: `export default ${JSON.stringify(uiIcons([...names].sort()))}`, loader: 'js' };
  });
} };

const common = { bundle: true, metafile: true, absWorkingDir: root, minify: !dev, sourcemap: dev ? 'linked' : false, logLevel: 'warning', legalComments: 'none', charset: 'utf8' };
const built = await Promise.all([
  build({ ...common, entryPoints: { app: at('src/renderer/js/main.js') }, outdir: web, format: 'esm', splitting: true, target: 'chrome140', alias: { gifenc: at('node_modules/gifenc/dist/gifenc.esm.js') /* 기본값은 CommonJS 라 이름으로 꺼낼 수 없다 */ }, plugins: [iconPlugin], loader: { '.json': 'json' }, chunkNames: 'chunks/[name]-[hash]' }),
  build({ ...common, entryPoints: [at('src/renderer/styles/app.css')], outfile: path.join(web, 'app.css'), target: 'chrome140' }),
  build({ ...common, entryPoints: { main: at('src/main/main.js'), preload: at('src/main/preload.js') }, outdir: out, outExtension: { '.js': '.cjs' }, format: 'cjs', platform: 'node', target: 'node22', external: ['electron'], define: { __VERSION__: JSON.stringify(version) } }),
]);
fs.copyFileSync(at('src/renderer/index.html'), path.join(web, 'index.html')); fs.cpSync(at('src/renderer/fonts'), path.join(web, 'fonts'), { recursive: true });
const count = writeLibrary(path.join(web, 'data')); const ai = path.join(web, 'ai'); fs.mkdirSync(ai); const mp = at('node_modules/@mediapipe/tasks-vision');
for (const f of ['vision_wasm_internal.js', 'vision_wasm_internal.wasm']) fs.copyFileSync(path.join(mp, 'wasm', f), path.join(ai, f)); fs.copyFileSync(at('assets/models/magic_touch.tflite'), path.join(ai, 'magic_touch.tflite'));
writeNotices(root, packagesIn(built.map((b) => b.metafile)), path.join(out, 'THIRD-PARTY-NOTICES.txt'));
const size = (d) => fs.readdirSync(d, { recursive: true, withFileTypes: true }).filter((e) => e.isFile()).reduce((s, e) => s + fs.statSync(path.join(e.parentPath, e.name)).size, 0);
console.log(`dist 완성: ${(size(out) / 1e6).toFixed(1)}MB, 스티커 ${count.stickers}개, 아이콘 ${count.icons}개`);
