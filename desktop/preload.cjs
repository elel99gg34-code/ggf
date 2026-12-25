// 게임 쪽에 건네는 손잡이는 이것뿐이다
const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('desktop', {
  quit: () => ipcRenderer.send('quit'), reload: () => ipcRenderer.send('again'), awake: (v) => ipcRenderer.send('awake', !!v),
  full: (v) => ipcRenderer.send('full', !!v), isFull: () => ipcRenderer.invoke('full?'), onFull: (f) => ipcRenderer.on('full', (_, v) => f(v)),
});
