// 데스크톱 껍데기: 게임 폴더를 창 하나에 띄운다. 인터넷은 쓰지 않는다.
const { app, BrowserWindow, Menu, ipcMain, powerSaveBlocker, protocol, screen, session, shell } = require('electron');
const fs = require('node:fs'), path = require('node:path');

const GAME = fs.existsSync(path.join(__dirname, 'game')) ? path.join(__dirname, 'game') : path.join(__dirname, '..'), ORIGIN = 'gwiseon://game';
const TYPES = { '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.woff2': 'font/woff2', '.txt': 'text/plain; charset=utf-8' };
const CSP = "default-src 'self'; script-src 'self'; worker-src 'self' blob:; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self'; connect-src 'self' data: blob:; media-src 'self' data: blob:";

app.setName('Gwiseon'); app.setPath('userData', path.join(app.getPath('appData'), 'Gwiseon'));
app.commandLine.appendSwitch('autoplay-policy', 'no-user-gesture-required');
app.commandLine.appendSwitch('force_high_performance_gpu'); // 노트북에서도 외장 그래픽으로
app.commandLine.appendSwitch('ignore-gpu-blocklist'); app.commandLine.appendSwitch('enable-unsafe-swiftshader'); // 드라이버가 낡아도 일단 열리게
app.commandLine.appendSwitch('disable-domain-blocking-for-3d-apis'); // 그래픽 장치가 한 번 끊겨도 다시 열 수 있게
for (const k of ['disable-background-networking', 'disable-component-update', 'disable-domain-reliability', 'no-pings']) app.commandLine.appendSwitch(k); // 밖으로 나가는 통신은 하나도 없다
protocol.registerSchemesAsPrivileged([{ scheme: 'gwiseon', privileges: { standard: true, secure: true, supportFetchAPI: true, corsEnabled: true, codeCache: true } }]);

// 창의 크기와 전체 화면 여부를 기억한다
const memo = path.join(app.getPath('userData'), 'window.json');
const recall = () => { try { return JSON.parse(fs.readFileSync(memo, 'utf8')); } catch { return {}; } };
const keep = (o) => { try { fs.mkdirSync(path.dirname(memo), { recursive: true }); fs.writeFileSync(memo, JSON.stringify(o)); } catch { /* 못 적어도 게임은 돈다 */ } };

let win = null, born = Date.now(), awake = -1;
const full = (v) => { if (!win) return; win.setFullScreen(v); keep({ ...recall(), full: v }); };

const rouse = (v) => { if (v && awake < 0) awake = powerSaveBlocker.start('prevent-display-sleep'); else if (!v && awake >= 0) { powerSaveBlocker.stop(awake); awake = -1; } };

function open() {
  const m = recall(), area = screen.getPrimaryDisplay().workAreaSize, fit = Math.min(1, (area.width - 40) / 1600, (area.height - 80) / 900), size = Array.isArray(m.size) && m.size.every(Number.isFinite) ? m.size : [Math.round(1600 * fit), Math.round(900 * fit)];
  const least = process.env.GWISEON_QUERY ? [320, 200] : [800, 450]; // 시험할 때만 더 작게
  win = new BrowserWindow({ width: size[0], height: size[1], minWidth: least[0], minHeight: least[1], useContentSize: true, show: false, fullscreen: m.full !== false, backgroundColor: '#17110e', title: '귀선', icon: process.platform === 'linux' ? path.join(__dirname, 'icon.png') : undefined, autoHideMenuBar: true, webPreferences: { preload: path.join(__dirname, 'preload.cjs'), contextIsolation: true, nodeIntegration: false, sandbox: true, spellcheck: false, devTools: !app.isPackaged } });
  win.once('ready-to-show', () => { win.show(); win.focus(); });
  win.on('page-title-updated', (e) => e.preventDefault());
  win.on('resized', () => { if (!win.isFullScreen() && !win.isMaximized()) keep({ ...recall(), size: win.getContentSize() }); });
  for (const [ev, v] of [['enter-full-screen', true], ['leave-full-screen', false]]) win.on(ev, () => win.webContents.send('full', v));
  win.webContents.on('before-input-event', (e, k) => { if (k.type === 'keyDown' && !k.isAutoRepeat && (k.key === 'F11' || (k.key === 'Enter' && k.alt))) { e.preventDefault(); full(!win.isFullScreen()); } });
  win.webContents.setWindowOpenHandler(({ url }) => { if (/^https:\/\//.test(url)) shell.openExternal(url); return { action: 'deny' }; });
  win.webContents.on('will-navigate', (e, url) => { if (!url.startsWith(ORIGIN + '/')) e.preventDefault(); });
  win.webContents.on('did-navigate', () => rouse(false));
  win.on('close', () => session.defaultSession.flushStorageData()); win.on('closed', () => { win = null; });
  win.webContents.on('render-process-gone', (_, d) => { if (d.reason !== 'clean-exit' && win && Date.now() - born > 20000) { born = Date.now(); win.webContents.reload(); } });
  win.loadURL(ORIGIN + '/index.html' + (process.env.GWISEON_QUERY || ''));
}

if (!app.requestSingleInstanceLock()) app.quit();
else {
  app.on('second-instance', () => { if (win) { if (win.isMinimized()) win.restore(); win.focus(); } });
  app.whenReady().then(() => {
    Menu.setApplicationMenu(null); const S = session.defaultSession; S.setPermissionRequestHandler((_, __, ok) => ok(false)); S.setSpellCheckerLanguages([]); S.setSpellCheckerEnabled(false); S.setSpellCheckerDictionaryDownloadURL(ORIGIN + '/none/'); /* 맞춤법 사전을 받으러 나가지 않게 */ S.webRequest.onBeforeRequest((d, ok) => ok({ cancel: !/^(gwiseon|blob|data|devtools):/.test(d.url) }));
    protocol.handle('gwiseon', async (req) => {
      const file = path.normalize(path.join(GAME, decodeURIComponent(new URL(req.url).pathname))); if (!file.startsWith(GAME + path.sep)) return new Response('', { status: 403 });
      try { return new Response(await fs.promises.readFile(file), { headers: { 'content-type': TYPES[path.extname(file)] || 'application/octet-stream', 'content-security-policy': CSP, 'cache-control': 'no-cache' } }); } catch { return new Response('', { status: 404 }); }
    });
    // 싸우는 동안 모니터가 잠들지 않게
    ipcMain.on('awake', (_, v) => rouse(!!v));
    ipcMain.on('quit', () => app.quit()); ipcMain.on('full', (_, v) => full(!!v)); ipcMain.handle('full?', () => !!win && win.isFullScreen()); ipcMain.on('again', () => win && win.webContents.reload());
    open();
  });
  app.on('window-all-closed', () => app.quit());
}
