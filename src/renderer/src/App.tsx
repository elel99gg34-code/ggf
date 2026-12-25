import { flushSync } from 'react-dom'
import { House, Search, Settings as Gear, Star, X } from 'lucide-react'
import { memo, Suspense, useEffect, useRef, useState, type ReactNode } from 'react'
import { toolById } from '@shared/tools'
import type { MainApi } from '../../main/api'
import { Confirmer, cx, IconBtn, Kbd, pathsOf, ToolIcon, Toasts } from './kit'
import { api } from './lib/bridge'
import { ToolCtx } from './lib/hooks'
import { closeTool, openTool, toggleFavorite, useApp } from './lib/store'
import { DropSheet } from './pages/DropSheet'
import { Home } from './pages/Home'
import { SettingsPage } from './pages/Settings'
import { Welcome } from './pages/Welcome'
import { VIEWS } from './tools'

export type AppInfo = ReturnType<MainApi['app']['info']>

function NavItem({ id, icon, name, on, busy, onClose }: { id: string; icon: ReactNode; name: string; on: boolean; busy?: boolean; onClose?: () => void }) {
  return <li className={cx('navitem', on && 'on')} onAuxClick={(e) => { if (e.button === 1) onClose?.() }}><button type="button" title={name} aria-current={on ? 'page' : undefined} onClick={() => openTool(id)}>{icon}<span className="clip">{name}</span></button>{busy && <i className="dot" title="작업 중" />}{onClose && <IconBtn icon={X} size={14} label={`${name} 닫기`} onClick={onClose} />}</li>
}
function Sidebar() {
  const { settings, view, opened, busy } = useApp()
  const favs = settings!.favorites.map(toolById).filter((t) => !!t)
  const open = opened.map(toolById).filter((t) => !!t && !favs.includes(t)) as typeof favs
  return (
    <nav className="sidebar" aria-label="도구">
      <div className="brand"><img src="./icon.png" alt="" />뚝딱</div>
      <button type="button" className="find" aria-label="도구 찾기" title="도구 찾기 (Ctrl+K)" onClick={focusSearch}><Search size={16} aria-hidden /><span>도구 찾기</span><Kbd keys="Ctrl+K" /></button>
      <div className="nav">
        <ul><NavItem id="home" icon={<House size={18} strokeWidth={1.75} />} name="처음 화면" on={view === 'home'} /></ul>
        {favs.length > 0 && <><h2>즐겨찾기</h2><ul>{favs.map((t) => <NavItem key={t.id} id={t.id} icon={<ToolIcon name={t.icon} />} name={t.name} on={view === t.id} busy={busy[t.id]} onClose={opened.includes(t.id) ? () => closeTool(t.id) : undefined} />)}</ul></>}
        {open.length > 0 && <><h2>열어 둔 도구</h2><ul>{open.map((t) => <NavItem key={t.id} id={t.id} icon={<ToolIcon name={t.icon} />} name={t.name} on={view === t.id} busy={busy[t.id]} onClose={() => closeTool(t.id)} />)}</ul></>}
      </div>
      <ul className="side-foot"><NavItem id="settings" icon={<Gear size={18} strokeWidth={1.75} />} name="설정" on={view === 'settings'} /></ul>
    </nav>
  )
}
export function focusSearch() {
  flushSync(() => openTool('home')) // 바로 이어서 친 글자도 놓치지 않게 곧장 옮긴다
  const i = document.querySelector<HTMLInputElement>('#home-search')
  i?.focus(); i?.select()
}

const ToolView = memo(function ToolView({ id, active }: { id: string; active: boolean }) {
  const t = toolById(id)!
  const fav = useApp((s) => s.settings!.favorites.includes(id))
  const View = VIEWS[id]
  return (
    <ToolCtx value={{ id, active }}>
      <section className="view fade" hidden={!active} aria-label={t.name} data-tool={id}>
        <header className="view-head"><span className="badge"><ToolIcon name={t.icon} size={21} /></span><div className="grow"><h1>{t.name}</h1><p className="clip">{t.desc}</p></div><IconBtn icon={Star} label={fav ? '즐겨찾기에서 빼기' : '즐겨찾기에 넣기'} on={fav} onClick={() => toggleFavorite(id)} /></header>
        <div className="view-body"><Suspense>{View && <View />}</Suspense></div>
      </section>
    </ToolCtx>
  )
})

export function App({ info }: { info: AppInfo }) {
  const { view, opened, settings, dropped } = useApp()
  const [veil, setVeil] = useState(false)
  const depth = useRef(0)
  useEffect(() => {
    const isFile = (e: DragEvent) => !!e.dataTransfer?.types.includes('Files')
    const enter = (e: DragEvent) => { if (!isFile(e)) return; depth.current++; setVeil(true) }
    const leave = (e: DragEvent) => { if (isFile(e) && --depth.current <= 0) { depth.current = 0; setVeil(false) } }
    const over = (e: DragEvent) => { if (isFile(e)) e.preventDefault() }
    const end = () => { depth.current = 0; setVeil(false) }
    const drop = (e: DragEvent) => { if (!isFile(e)) return; e.preventDefault(); end(); const p = pathsOf(e.dataTransfer!.files); if (p.length) useApp.setState({ dropped: p }) }
    const key = (e: KeyboardEvent) => {
      if (e.ctrlKey && !e.shiftKey && !e.altKey && e.code === 'KeyK') { e.preventDefault(); focusSearch() }
      if (e.ctrlKey && e.code === 'KeyW') { e.preventDefault(); const v = useApp.getState().view; if (toolById(v)) closeTool(v) }
      if (e.ctrlKey && e.code === 'Comma') { e.preventDefault(); openTool('settings') }
      if (e.ctrlKey && e.code === 'Tab') { e.preventDefault(); const s = useApp.getState(); const all = ['home', ...s.opened]; openTool(all[(all.indexOf(s.view) + (e.shiftKey ? all.length - 1 : 1)) % all.length]) }
    }
    window.addEventListener('dragenter', enter); window.addEventListener('dragleave', leave); window.addEventListener('dragover', over); window.addEventListener('drop', drop, false); window.addEventListener('drop', end, true); window.addEventListener('keydown', key)
    return () => { window.removeEventListener('dragenter', enter); window.removeEventListener('dragleave', leave); window.removeEventListener('dragover', over); window.removeEventListener('drop', drop, false); window.removeEventListener('drop', end, true); window.removeEventListener('keydown', key) }
  }, [])
  useEffect(() => { void api.app.titleBar(view === 'home') }, [view === 'home'])
  if (!settings) return null
  return (
    <div className="app">
      <Sidebar />
      <main className="main">
        {view === 'home' && <Home />}
        {view === 'settings' && <SettingsPage info={info} />}
        {opened.map((id) => <ToolView key={id} id={id} active={view === id} />)}
      </main>
      {veil && (view === 'home' || view === 'settings') && <div className="dropveil"><strong>여기에 놓으세요</strong><span>이 파일로 할 수 있는 일을 보여 드려요</span></div>}
      {dropped && <DropSheet paths={dropped} onClose={() => useApp.setState({ dropped: null })} />}
      {!settings.welcomed && <Welcome info={info} />}
      <Confirmer />
      <Toasts />
    </div>
  )
}
