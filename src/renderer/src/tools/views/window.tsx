import { AppWindow, Pin, PinOff, RefreshCw, X } from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'
import { baseName } from '@shared/lib/format'
import type { SnapSpot, WinInfo } from '@shared/types'
import { Bench, Button, cx, Empty, Group, IconBtn, Kbd, Range, Switch } from '../../kit'
import { api } from '../../lib/bridge'
import { useInterval, useTool } from '../../lib/hooks'
import { attempt, useApp } from '../../lib/store'

// 화면을 6×2로 나눴을 때 차지하는 칸 [x, y, w, h]
const SPOTS: [SnapSpot, string, [number, number, number, number]][] = [
  ['left', '왼쪽 절반', [0, 0, 3, 2]], ['right', '오른쪽 절반', [3, 0, 3, 2]], ['top', '위 절반', [0, 0, 6, 1]], ['bottom', '아래 절반', [0, 1, 6, 1]],
  ['tl', '왼쪽 위', [0, 0, 3, 1]], ['tr', '오른쪽 위', [3, 0, 3, 1]], ['bl', '왼쪽 아래', [0, 1, 3, 1]], ['br', '오른쪽 아래', [3, 1, 3, 1]],
  ['third1', '왼쪽 3분의 1', [0, 0, 2, 2]], ['third2', '가운데 3분의 1', [2, 0, 2, 2]], ['third3', '오른쪽 3분의 1', [4, 0, 2, 2]], ['twothird', '왼쪽 3분의 2', [0, 0, 4, 2]],
]
export default function WindowTool() {
  const { active } = useTool()
  const hot = useApp((s) => s.settings!.hotkeys.pinWindow)
  const [list, setList] = useState<WinInfo[] | null>(null)
  const [at, setAt] = useState('')
  const load = useCallback(() => void api.system.windows().then(setList, () => setList([])), [])
  useEffect(() => { if (active) load() }, [active, load])
  useInterval(load, active ? 2000 : null)
  const cur = list?.find((w) => w.hwnd === at)
  const act = (p: Promise<unknown>) => attempt(p).then(load)
  if (list && !list.length) return <Empty icon={AppWindow} title="다룰 수 있는 창이 없어요">다른 프로그램을 열면 여기에 나와요</Empty>
  return (
    <Bench side={cur ? <><p className="clip" title={cur.title}><b>{cur.title}</b></p><Switch on={cur.topmost} onChange={(v) => void act(api.system.setTopmost(cur.hwnd, v))} label="항상 위에" hint={hot ? <>어디서나 <Kbd keys={hot} /></> : undefined} />
      <Group label="투명도"><Range label="불투명한 정도" min={20} max={100} step={5} value={cur.opacity} show={(v) => (v === 100 ? '또렷' : `${v}%`)} onChange={(v) => { setList((l) => l!.map((w) => (w.hwnd === cur.hwnd ? { ...w, opacity: v } : w))); void attempt(api.system.setOpacity(cur.hwnd, v)) }} /></Group>
      <Group label="자리 잡기"><div className="spots">{SPOTS.map(([id, n, [x, y, w, h]]) => <button type="button" key={id} title={n} aria-label={n} onClick={() => void act(api.system.snapWindow(cur.hwnd, id))}><i style={{ left: `${(x / 6) * 100}%`, top: `${y * 50}%`, width: `${(w / 6) * 100}%`, height: `${h * 50}%` }} /></button>)}</div><div className="cols2 tight"><Button small onClick={() => void act(api.system.snapWindow(cur.hwnd, 'center'))}>가운데</Button><Button small onClick={() => void act(api.system.snapWindow(cur.hwnd, 'max'))}>꽉 차게</Button></div></Group>
      <div className="row wrap"><Button small onClick={() => void act(api.system.windowAction(cur.hwnd, 'focus'))}>앞으로</Button><Button small onClick={() => void act(api.system.windowAction(cur.hwnd, 'minimize'))}>내리기</Button><Button small kind="ghost" icon={X} onClick={() => void act(api.system.windowAction(cur.hwnd, 'close'))}>닫기</Button></div></> : <p className="muted">왼쪽에서 창을 고르면 항상 위, 투명도, 자리를 바꿀 수 있어요.</p>}>
      <div className="row between"><h3 className="sect">열려 있는 창</h3><IconBtn icon={RefreshCw} label="다시 살펴보기" onClick={load} /></div>
      <ul className="list">{list?.map((w) => <li key={w.hwnd} className={cx('winrow', at === w.hwnd && 'on')}><button type="button" onClick={() => setAt(w.hwnd)}><span className="clip">{w.title}</span><small>{baseName(w.exe) || '알 수 없는 프로그램'}{w.minimized && ', 내려가 있음'}{w.opacity < 100 && `, 투명도 ${w.opacity}%`}</small></button><IconBtn icon={w.topmost ? PinOff : Pin} on={w.topmost} label={w.topmost ? '항상 위 풀기' : '항상 위에'} onClick={() => void act(api.system.setTopmost(w.hwnd, !w.topmost))} /></li>)}</ul>
    </Bench>
  )
}
