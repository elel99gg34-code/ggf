import { app, nativeTheme, session } from 'electron'
import { stat } from 'node:fs/promises'
import { extname, isAbsolute, join } from 'node:path'
import { toolsFor } from '@shared/tools'
import { apiShape, initSettings } from './api'
import { cancelAllJobs } from './jobs'
import { serve } from './rpc'
import { setupRecorder } from './services/capture'
import { registerSchemes, serveProtocols } from './services/media-protocol'
import { freezeStickies, restoreStickies, resumeTimers, sweepClips, tickAlarms } from './services/notebook'
import { stopClicker, watchPower } from './services/system'
import { settings } from './settings'
import { prepareLauncher, setupTray } from './shell'
import { flushAll } from './store'
import { createMain, openTool, refreshTitleBar, setQuitting, setupMenu, showMain, trusted } from './windows'

app.setName('Ttukttak')
if (process.env.TTUK_DATA) app.setPath('userData', process.env.TTUK_DATA)
app.setAppUserModelId('app.ttukttak.toolbox')
registerSchemes()

/** 탐색기에서 '뚝딱으로 열기'를 누르면 파일 경로가 인자로 온다 */
async function openFromArgs(argv: string[]) {
  const paths: string[] = []
  for (const a of argv.slice(1)) if (!a.startsWith('-') && isAbsolute(a) && a !== app.getAppPath() && (await stat(a).catch(() => null))) paths.push(a)
  if (!paths.length) return false
  const st = await stat(paths[0])
  openTool(toolsFor(extname(paths[0]).slice(1).toLowerCase(), st.isDirectory()).length ? 'drop' : 'home', { paths })
  return true
}

if (!app.requestSingleInstanceLock()) app.quit()
else {
  app.on('second-instance', (_e, argv) => { void openFromArgs(argv).then((ok) => { if (!ok) showMain() }) })
  app.on('window-all-closed', () => { /* 트레이에 남는다 */ })
  app.on('before-quit', () => { setQuitting(); freezeStickies(); cancelAllJobs(); stopClicker(); flushAll() })
  app.on('will-quit', flushAll)
  app.on('activate', showMain)
  process.on('uncaughtException', (e) => console.error('처리하지 못한 오류', e))
  process.on('unhandledRejection', (e) => console.error('처리하지 못한 오류', e))

  void app.whenReady().then(async () => {
    // 맞춤법 검사를 쓰지 않으니 사전을 내려받으러 나가지 않게 한다
    session.defaultSession.setSpellCheckerEnabled(false)
    if (process.platform !== 'darwin') session.defaultSession.setSpellCheckerLanguages([])
    serveProtocols(join(__dirname, '../renderer'))
    serve(apiShape, trusted)
    setupMenu()
    setupTray()
    setupRecorder()
    initSettings()
    nativeTheme.on('updated', refreshTitleBar)
    const hidden = process.argv.includes('--hidden')
    createMain(!hidden)
    await openFromArgs(app.isPackaged ? process.argv : process.argv.slice(1))
    restoreStickies()
    resumeTimers()
    watchPower()
    setInterval(() => tickAlarms(), 5000)
    setTimeout(() => { prepareLauncher(); void sweepClips() }, 1500)
    if (process.env.TTUK_TEST) console.log('ready', settings.get().theme)
  })
}
