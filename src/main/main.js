// 메인 프로세스: 창, 파일 저장, .ggf 파일 열기.  화면은 app:// 로만 읽고 인터넷은 전혀 쓰지 않는다.
import { BrowserWindow, Menu, app, dialog, ipcMain, net, protocol, session, shell } from 'electron';
import fs from 'node:fs/promises';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const WEB = path.join(__dirname, 'renderer'); const HOST = 'app://studio/'; const TITLE = 48;
const COLORS = { dark: { color: '#1b1b1d', symbolColor: '#f2f2f3' }, light: { color: '#ffffff', symbolColor: '#1c1c1f' } };
protocol.registerSchemesAsPrivileged([{ scheme: 'app', privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true, codeCache: true } }]);
app.setName('GGF Studio'); if (process.platform === 'win32') app.setAppUserModelId('com.ggf.studio');

let win = null; let ready = false; let closing = false; let waiting = null; // waiting: 화면이 준비되기 전에 열라고 한 파일
const allowed = new Set(); // 저장 창에서 고르거나 직접 연 파일만 묻지 않고 다시 쓸 수 있다
const memory = () => path.join(app.getPath('userData'), 'files.json');
const allow = (file) => { allowed.delete(file); allowed.add(file); fs.writeFile(memory(), JSON.stringify([...allowed].slice(-300))).catch(() => {}); };
const projectIn = (argv) => argv.slice(1).find((a) => /\.ggf$/i.test(a) && !a.startsWith('-'));

async function openPath(file) {
  if (!file) return; if (!ready) { waiting = file; return; }
  try { const full = path.resolve(file); const data = await fs.readFile(full); allow(full); win.webContents.send('open-file', { name: path.basename(full), path: full, data }); } catch { dialog.showMessageBox(win, { type: 'warning', message: '파일을 열지 못했어요', detail: file, buttons: ['확인'] }); }
}
const lastBounds = async () => { try { return JSON.parse(await fs.readFile(path.join(app.getPath('userData'), 'window.json'), 'utf8')); } catch { return {}; } };

async function createWindow() {
  const saved = await lastBounds(); const mac = process.platform === 'darwin';
  win = new BrowserWindow({ width: saved.width || 1440, height: saved.height || 900, x: saved.x, y: saved.y, minWidth: 1024, minHeight: 640, show: false, backgroundColor: COLORS.dark.color, title: 'GGF 스튜디오', titleBarStyle: 'hidden', ...(!mac && { titleBarOverlay: { ...COLORS.dark, height: TITLE } }), webPreferences: { preload: path.join(__dirname, 'preload.cjs'), contextIsolation: true, sandbox: true, nodeIntegration: false, spellcheck: false, backgroundThrottling: false } });
  if (saved.max) win.maximize(); win.once('ready-to-show', () => win.show());
  win.webContents.setWindowOpenHandler(({ url }) => { if (/^https:\/\//.test(url)) shell.openExternal(url); return { action: 'deny' }; }); win.webContents.on('will-navigate', (e, url) => { if (!url.startsWith(HOST)) e.preventDefault(); });
  win.on('close', (e) => { if (closing) return; e.preventDefault(); if (!ready) { closing = true; win.close(); return; } win.webContents.send('closing'); });
  win.on('closed', () => { win = null; ready = false; }); win.webContents.on('render-process-gone', () => { ready = false; closing = true; });
  await win.loadURL(`${HOST}index.html${process.argv.includes('--test') ? '?test=1' : ''}`);
}

const TYPES = { ggf: 'GGF 작업 파일', png: 'PNG 그림', jpg: 'JPG 그림', webp: 'WebP 그림', svg: 'SVG 그림', pdf: 'PDF 문서', gif: 'GIF 그림', mp4: 'MP4 영상', webm: 'WebM 영상' };
const start = (name) => path.join(app.getPath(/\.ggf$/i.test(name) ? 'documents' : 'pictures'), path.basename(name));
/** 저장하다 멈춰도 원래 파일이 깨지지 않게 옆에 쓰고 바꿔 끼운다 */
async function writeSafe(file, data) { const tmp = `${file}.${process.pid}.tmp`; try { await fs.writeFile(tmp, data); await fs.rename(tmp, file); } catch (e) { await fs.rm(tmp, { force: true }).catch(() => {}); throw e; } }
const fail = (e) => new Error({ EACCES: '이 폴더에는 저장할 권한이 없어요. 다른 폴더를 골라 주세요', EPERM: '이 파일에 쓸 수 없어요. 다른 프로그램에서 열려 있는지 확인해 주세요', EBUSY: '파일이 다른 프로그램에서 열려 있어요. 닫고 다시 저장해 주세요', ENOSPC: '디스크에 남은 공간이 없어요' }[e.code] || '파일을 저장하지 못했어요');

function wire() {
  ipcMain.handle('save', async (_e, { name, path: known, data }) => {
    let file = known && allowed.has(path.resolve(known)) ? path.resolve(known) : null; const ext = path.extname(name).slice(1).toLowerCase();
    if (!file) { const r = await dialog.showSaveDialog(win, { defaultPath: known || start(name), filters: [{ name: TYPES[ext] || '파일', extensions: [ext] }] }); if (r.canceled || !r.filePath) return null; file = r.filePath; }
    try { await writeSafe(file, data); } catch (e) { return { error: fail(e).message }; } if (ext === 'ggf') allow(path.resolve(file)); if (ext === 'ggf') app.addRecentDocument(file); return { path: file };
  });
  ipcMain.handle('save-many', async (_e, files) => {
    const r = await dialog.showOpenDialog(win, { title: '저장할 폴더 고르기', buttonLabel: '이 폴더에 저장', defaultPath: app.getPath('pictures'), properties: ['openDirectory', 'createDirectory'] }); if (r.canceled || !r.filePaths[0]) return null; const dir = r.filePaths[0]; const names = files.map((f) => path.basename(f.name));
    const old = []; for (const n of names) if (await fs.access(path.join(dir, n)).then(() => true, () => false)) old.push(n);
    if (old.length) { const a = await dialog.showMessageBox(win, { type: 'question', message: `같은 이름의 파일이 ${old.length}개 있어요. 바꿀까요?`, detail: old.slice(0, 5).join('\n'), buttons: ['바꾸기', '취소'], defaultId: 0, cancelId: 1 }); if (a.response) return null; }
    try { for (const [i, f] of files.entries()) await writeSafe(path.join(dir, names[i]), f.data); } catch (e) { return { error: fail(e).message }; } return { path: path.join(dir, names[0]) };
  });
  ipcMain.on('reveal', (_e, p) => { if (typeof p === 'string') shell.showItemInFolder(path.resolve(p)); });
  ipcMain.on('theme', (_e, dark) => { const c = dark ? COLORS.dark : COLORS.light; win?.setBackgroundColor(c.color); try { win?.setTitleBarOverlay({ ...c, height: TITLE }); } catch { /* 맥에는 없다 */ } });
  ipcMain.on('ready', () => { ready = true; const f = waiting; waiting = null; openPath(f); });
  ipcMain.on('close-answer', async (_e, ok) => { if (!ok || !win) return; const b = win.getNormalBounds(); await fs.writeFile(path.join(app.getPath('userData'), 'window.json'), JSON.stringify({ ...b, max: win.isMaximized() })).catch(() => {}); closing = true; win?.close(); });
}

if (!app.requestSingleInstanceLock()) app.quit();
else {
  app.on('second-instance', (_e, argv) => { if (!win) return; if (win.isMinimized()) win.restore(); win.focus(); openPath(projectIn(argv)); });
  app.on('open-file', (e, file) => { e.preventDefault(); openPath(file); });
  app.on('window-all-closed', () => app.quit());
  app.whenReady().then(async () => {
    protocol.handle('app', (req) => { const file = path.normalize(path.join(WEB, decodeURIComponent(new URL(req.url).pathname))); if (!file.startsWith(WEB + path.sep)) return new Response('', { status: 404 }); return net.fetch(pathToFileURL(file).toString()); });
    session.defaultSession.setPermissionRequestHandler((_w, perm, done) => done(['clipboard-read', 'clipboard-sanitized-write', 'fullscreen', 'local-fonts'].includes(perm))); session.defaultSession.webRequest.onBeforeRequest({ urls: ['http://*/*', 'https://*/*', 'ws://*/*', 'wss://*/*'] }, (_d, done) => done({ cancel: true }));
    try { JSON.parse(await fs.readFile(memory(), 'utf8')).forEach((f) => allowed.add(f)); } catch { /* 처음 켰다 */ }
    Menu.setApplicationMenu(null); wire(); waiting = projectIn(process.argv); await createWindow();
  });
}
