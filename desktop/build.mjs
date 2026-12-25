// 윈도우 설치 파일 만들기.  npm install && npm run dist  →  desktop/out/Gwiseon-Setup-<판>.exe
// 리눅스와 맥에서도 된다. makensis(NSIS 3)가 깔려 있어야 한다. ELECTRON_ZIPS 에 폴더를 주면 거기 있는 Electron 압축 파일을 쓴다.
import fs from 'node:fs'; import path from 'node:path'; import crypto from 'node:crypto'; import { execFileSync } from 'node:child_process'; import { fileURLToPath } from 'node:url';
import { packager } from '@electron/packager'; import { flipFuses, FuseVersion, FuseV1Options } from '@electron/fuses';

const HERE = path.dirname(fileURLToPath(import.meta.url)), ROOT = path.join(HERE, '..'), OUT = path.join(HERE, 'out'), STAGE = path.join(OUT, 'stage'), J = path.join;
const pkg = JSON.parse(fs.readFileSync(J(HERE, 'package.json'), 'utf8')), V = pkg.version; const walk = (d, r = '') => fs.readdirSync(J(d, r), { withFileTypes: true }).sort((a, b) => (a.name < b.name ? -1 : 1)).flatMap((e) => (e.isDirectory() ? walk(d, J(r, e.name)) : [J(r, e.name)]));

// 1. 앱 폴더를 차린다: 껍데기 + 게임
fs.rmSync(OUT, { recursive: true, force: true }); fs.mkdirSync(J(STAGE, 'game'), { recursive: true });
fs.writeFileSync(J(STAGE, 'package.json'), JSON.stringify({ name: pkg.name, productName: pkg.productName, version: V, description: pkg.description, main: pkg.main }, null, 2)); for (const f of ['main.cjs', 'preload.cjs']) fs.copyFileSync(J(HERE, f), J(STAGE, f)); fs.copyFileSync(J(HERE, 'art/icon.png'), J(STAGE, 'icon.png'));
for (const f of ['index.html', 'style.css', 'src', 'fonts', 'vendor']) fs.cpSync(J(ROOT, f), J(STAGE, 'game', f), { recursive: true });

// 2. Electron 과 묶는다
const [app] = await packager({ dir: STAGE, out: OUT, name: 'Gwiseon', executableName: 'Gwiseon', platform: 'win32', arch: 'x64', electronVersion: pkg.devDependencies.electron, electronZipDir: process.env.ELECTRON_ZIPS || undefined, asar: true, prune: false, overwrite: true, quiet: true, icon: J(HERE, 'art/icon.ico'), appVersion: V, buildVersion: V, appCopyright: '귀선', win32metadata: { CompanyName: '귀선', ProductName: '귀선', FileDescription: '귀선', InternalName: 'Gwiseon', OriginalFilename: 'Gwiseon.exe' } });
for (const f of fs.readdirSync(J(app, 'locales'))) if (!/^(ko|en-US)\.pak$/.test(f)) fs.rmSync(J(app, 'locales', f));
fs.mkdirSync(J(app, 'licenses')); fs.renameSync(J(app, 'LICENSE'), J(app, 'licenses/electron.txt')); fs.renameSync(J(app, 'LICENSES.chromium.html'), J(app, 'licenses/chromium.html')); fs.copyFileSync(J(ROOT, 'fonts/OFL.txt'), J(app, 'licenses/fonts-OFL.txt')); fs.copyFileSync(J(ROOT, 'vendor/THREE-LICENSE'), J(app, 'licenses/three.txt'));
await flipFuses(J(app, 'Gwiseon.exe'), { version: FuseVersion.V1, [FuseV1Options.RunAsNode]: false, [FuseV1Options.EnableNodeOptionsEnvironmentVariable]: false, [FuseV1Options.EnableNodeCliInspectArguments]: false, [FuseV1Options.OnlyLoadAppFromAsar]: true });

// 3. 지울 때는 깐 파일만 하나씩 지운다. 폴더째 지우면 같은 곳에 있던 남의 파일까지 사라질 수 있다
const files = walk(app), dirs = [...new Set(files.flatMap((f) => { const d = []; for (let p = path.dirname(f); p !== '.'; p = path.dirname(p)) d.push(p); return d; }))].sort((a, b) => b.length - a.length), W = (p) => p.replaceAll('/', '\\').replaceAll('$', '$$');
fs.writeFileSync(J(OUT, 'files.nsh'), '\ufeff!macro RemoveFiles\n' + files.map((f) => `  Delete "$INSTDIR\\${W(f)}"\n`).join('') + dirs.map((d) => `  RMDir "$INSTDIR\\${W(d)}"\n`).join('') + '!macroend\n');

// 4. 설치 프로그램
const exe = J(OUT, `Gwiseon-Setup-${V}.exe`), size = files.reduce((s, f) => s + fs.statSync(J(app, f)).size, 0);
execFileSync(process.env.MAKENSIS || 'makensis', ['-V2', '-INPUTCHARSET', 'UTF8', `-DVERSION=${V}`, `-DAPP=${app}`, `-DOUT=${exe}`, `-DLIST=${J(OUT, 'files.nsh')}`, `-DKB=${Math.ceil(size / 1024)}`, J(HERE, 'installer.nsi')], { stdio: 'inherit', cwd: HERE, env: { SOURCE_DATE_EPOCH: '1766620800', ...process.env } });
const b = fs.readFileSync(exe); console.log(`${path.relative(process.cwd(), exe)}  ${(b.length / 1e6).toFixed(1)} MB  (깔면 ${(size / 1e6).toFixed(0)} MB, 파일 ${files.length}개)\nsha256 ${crypto.createHash('sha256').update(b).digest('hex')}`);
