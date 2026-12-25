// 화면이 쓸 수 있는 기능만 좁게 열어 준다
import { contextBridge, ipcRenderer, webUtils } from 'electron';

contextBridge.exposeInMainWorld('ggf', {
  version: __VERSION__,
  pathOf: (file) => { try { return webUtils.getPathForFile(file) || null; } catch { return null; } },
  save: (f) => ipcRenderer.invoke('save', f),
  saveMany: (files) => ipcRenderer.invoke('save-many', files),
  reveal: (path) => ipcRenderer.send('reveal', path),
  theme: (dark) => ipcRenderer.send('theme', dark),
  onOpen: (fn) => { ipcRenderer.on('open-file', (_e, f) => fn(f)); ipcRenderer.send('ready'); },
  onClose: (fn) => { ipcRenderer.on('closing', async () => { let ok = true; try { ok = (await fn(false)) !== false; } catch { /* 저장에 실패해도 창은 닫혀야 한다 */ } ipcRenderer.send('close-answer', ok); }); },
});
