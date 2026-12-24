import { createRoot } from 'react-dom/client'
import './base.css'
import './app.css'
import './tools/tools.css'
import { App } from './App'
import { api, on } from './lib/bridge'
import { openTool, toast, useApp } from './lib/store'
import { applyTheme } from './lib/theme'
import { chime } from './lib/chime'

useApp.subscribe((s, p) => { if (s.settings && s.settings !== p.settings) applyTheme(s.settings.theme) })
on('settings', (settings) => useApp.setState({ settings }))
on('toast', (t) => toast(t.text, t.tone))
on('chime', (c) => chime(c.kind))
on('open-tool', ({ id, payload }) => {
  if (id === 'drop') useApp.setState({ dropped: payload?.paths ?? null })
  else openTool(id, payload)
})
void (async () => {
  const [settings, info] = await Promise.all([api.app.settings(), api.app.info()])
  useApp.setState({ settings })
  if (info.platform === 'win32') document.documentElement.classList.add('has-overlay')
  createRoot(document.getElementById('root')!).render(<App info={info} />)
  await api.app.ready()
})()
