import { FolderOpen, Monitor, Moon, Settings as Gear, Sun, TriangleAlert } from 'lucide-react'
import { useEffect, useState } from 'react'
import { HOTKEYS, type HotkeyId } from '@shared/tools'
import type { AppInfo } from '../App'
import { Button, confirm, cx, Dialog, Input, Kbd, Num, Panel, Seg, Switch } from '../kit'
import { api } from '../lib/bridge'
import { attempt, patchSettings, toast, useApp } from '../lib/store'

function comboOf(e: KeyboardEvent): string | null {
  const mods = [e.ctrlKey && 'Ctrl', e.altKey && 'Alt', e.shiftKey && 'Shift', e.metaKey && 'Super'].filter(Boolean) as string[]
  const c = e.code
  const key = /^Key[A-Z]$/.test(c) ? c.slice(3) : /^Digit\d$/.test(c) ? c.slice(5) : /^F\d{1,2}$/.test(c) ? c : ({ Space: 'Space', ArrowUp: 'Up', ArrowDown: 'Down', ArrowLeft: 'Left', ArrowRight: 'Right', PrintScreen: 'PrintScreen', Insert: 'Insert', Home: 'Home', End: 'End', Backquote: '`' } as Record<string, string>)[c]
  if (!key || (!mods.length && !/^F\d|PrintScreen/.test(key)) || (mods.join() === 'Shift' && key.length === 1)) return null
  return [...mods, key].join('+')
}
function Hotkey({ id, name, failed }: { id: HotkeyId; name: string; failed: boolean }) {
  const value = useApp((s) => s.settings!.hotkeys[id])
  const [rec, set] = useState(false)
  useEffect(() => {
    if (!rec) return
    void api.app.pauseHotkeys(true)
    const down = (e: KeyboardEvent) => {
      e.preventDefault()
      e.stopPropagation()
      if (e.code === 'Escape') return set(false)
      const v = e.code === 'Backspace' || e.code === 'Delete' ? '' : comboOf(e)
      if (v === null) return
      set(false)
      void attempt(api.app.setHotkey(id, v))
    }
    window.addEventListener('keydown', down, true)
    return () => { window.removeEventListener('keydown', down, true); void api.app.pauseHotkeys(false) }
  }, [rec, id])
  return <div className="hotkey"><span>{name}{failed && !rec && <small className="bad"> 다른 프로그램이 쓰는 중</small>}</span><button type="button" className={cx('hotkey-btn', rec && 'rec')} onClick={() => set(!rec)} onBlur={() => set(false)}>{rec ? '키를 누르세요' : value ? <Kbd keys={value} /> : <span className="muted">없음</span>}</button></div>
}

export function SettingsPage({ info }: { info: AppInfo }) {
  const s = useApp((x) => x.settings!)
  const [failed, setFailed] = useState<HotkeyId[]>([])
  const [menu, setMenu] = useState(false)
  const [lic, setLic] = useState('')
  const win = info.platform === 'win32'
  useEffect(() => { void api.app.failedHotkeys().then(setFailed) }, [s.hotkeys])
  useEffect(() => { void api.system.contextMenu().then(setMenu) }, [])
  return (
    <section className="view fade">
      <header className="view-head"><span className="badge"><Gear size={21} strokeWidth={1.75} /></span><div className="grow"><h1>설정</h1></div></header>
      <div className="view-body"><div className="setting-page">
        <Panel title="모양과 시작">
          <div className="row between"><span>화면 밝기</span><Seg label="화면 밝기" value={s.theme} onChange={(theme) => void patchSettings({ theme })} options={[{ value: 'system', label: <><Monitor size={15} />윈도우 따라</> }, { value: 'light', label: <><Sun size={15} />밝게</> }, { value: 'dark', label: <><Moon size={15} />어둡게</> }]} /></div>
          <Switch on={s.launchAtLogin} onChange={(launchAtLogin) => void patchSettings({ launchAtLogin })} label="윈도우를 켤 때 함께 시작" hint="창은 띄우지 않고 알림 영역에서 기다려요" />
          <Switch on={s.closeToTray} onChange={(closeToTray) => void patchSettings({ closeToTray })} label="창을 닫아도 알림 영역에 남기" hint="끄면 단축키, 알림, 클립보드 기록도 함께 멈춰요" />
          {win && <Switch on={menu} onChange={(v) => void attempt(async () => setMenu(await api.system.setContextMenu(v)))} label="파일 오른쪽 클릭 메뉴에 '뚝딱으로 열기' 넣기" hint="윈도우 11에서는 '추가 옵션 표시' 안에 있어요" />}
        </Panel>
        <Panel title="단축키">
          <p className="muted small">단추를 누르고 새 키를 누르세요. 지우려면 백스페이스를 누르세요.</p>
          {HOTKEYS.map((h) => <Hotkey key={h.id} id={h.id} name={h.name} failed={failed.includes(h.id)} />)}
        </Panel>
        <Panel title="저장과 기록">
          <div className="field"><span className="field-label">결과를 저장할 폴더</span><div className="row"><Input readOnly value={s.saveDir} aria-label="저장 폴더" /><Button icon={FolderOpen} onClick={() => void attempt(async () => useApp.setState({ settings: await api.app.chooseSaveDir() }))}>바꾸기</Button></div></div>
          <Switch on={s.clipboard.enabled} onChange={(enabled) => void patchSettings({ clipboard: { ...s.clipboard, enabled } })} label="클립보드 기록" hint="윈도우 계정으로 암호화해 이 PC에만 저장해요" />
          <Switch on={s.clipboard.images} disabled={!s.clipboard.enabled} onChange={(images) => void patchSettings({ clipboard: { ...s.clipboard, images } })} label="그림도 기록" />
          <div className="row between"><span>기록 개수</span><Num className="w-num" value={s.clipboard.max} min={10} max={2000} step={10} unit="개" onChange={(max) => void patchSettings({ clipboard: { ...s.clipboard, max } })} /></div>
        </Panel>
        <Panel title="데이터">
          <p className="muted small">메모, 상용구, 알림을 파일 하나로 옮길 수 있어요. 클립보드 기록은 들어가지 않아요.</p>
          <div className="row wrap"><Button onClick={() => void attempt(async () => { const p = await api.app.exportData(); if (p) toast('백업 파일을 만들었어요') })}>백업 만들기</Button><Button onClick={() => void attempt(async () => { const n = await api.app.importData(); if (n !== null) toast(`${n}개를 읽어 들였어요`) })}>백업 불러오기</Button><Button kind="ghost" onClick={() => void api.app.openData()}>데이터 폴더 열기</Button></div>
        </Panel>
        <Panel title="정보">
          <div className="row between"><span>뚝딱 {info.version}</span><span className="muted small">Electron {info.electron} · Chromium {info.chrome}</span></div>
          <div className="note"><TriangleAlert size={16} /><span>모든 작업은 이 PC 안에서 해요. 인터넷을 쓰는 도구는 환율, 네트워크 점검, API 요청뿐이에요.</span></div>
          <div className="row"><Button onClick={() => void api.app.licenses().then((t) => setLic(t || '고지 파일을 찾을 수 없어요'))}>오픈소스 고지</Button><Button kind="ghost" onClick={() => void confirm('뚝딱을 끝낼까요?', { body: '단축키, 타이머, 알림이 모두 멈춰요.', ok: '끝내기' }).then((y) => { if (y) void api.app.quit() })}>프로그램 끝내기</Button></div>
        </Panel>
      </div></div>
      <Dialog open={!!lic} onClose={() => setLic('')} title="오픈소스 고지" width={720}><pre className="mono small pre sel">{lic}</pre></Dialog>
    </section>
  )
}
