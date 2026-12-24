import { contextBridge, ipcRenderer, webUtils } from 'electron'

const listeners = new Map<string, Set<(data: unknown) => void>>()
ipcRenderer.on('event', (_e, name: string, data: unknown) => listeners.get(name)?.forEach((f) => f(data)))

contextBridge.exposeInMainWorld('bridge', {
  call: (group: string, method: string, args: unknown[]) => ipcRenderer.invoke('rpc', group, method, args),
  on: (name: string, fn: (data: unknown) => void) => {
    if (!listeners.has(name)) listeners.set(name, new Set())
    listeners.get(name)!.add(fn)
    return () => { listeners.get(name)?.delete(fn) }
  },
  overlayReady: () => ipcRenderer.send('overlay-ready'),
  pathOf: (file: File) => webUtils.getPathForFile(file),
})
