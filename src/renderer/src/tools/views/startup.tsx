import { RefreshCw, Rocket } from 'lucide-react'
import { useEffect, useState } from 'react'
import type { StartupItem } from '@shared/types'
import { cx, Empty, IconBtn, Panel } from '../../kit'
import { api } from '../../lib/bridge'
import { attempt, toast } from '../../lib/store'

const WHERE = { user: '나만', machine: '모든 사용자', folder: '시작 폴더' }
export default function Startup() {
  const [list, setList] = useState<StartupItem[] | null>(null)
  const load = () => void attempt(api.system.startup()).then((l) => setList(l ?? []))
  useEffect(load, [])
  const set = (i: StartupItem, on: boolean) => attempt(async () => { await api.system.setStartup(i.id, on); setList((l) => l!.map((x) => (x.id === i.id ? { ...x, enabled: on } : x))); toast(on ? `${i.name}, 다음부터 같이 켜져요` : `${i.name}, 다음부터 켜지지 않아요`) })
  if (!list) return <Empty title="살펴보는 중" />
  const on = list.filter((x) => x.enabled).length
  return (
    <div className="narrow wide stack"><p className="muted">윈도우를 켤 때 같이 뜨는 프로그램이에요. 많을수록 켜지는 데 오래 걸려요. 꺼도 프로그램은 지워지지 않아요.</p>
      {list.length ? <Panel flush title={`${on}개가 같이 켜져요`} actions={<IconBtn icon={RefreshCw} label="다시 살펴보기" onClick={load} />}><ul>{list.map((i) => <li key={i.id} className={cx('startrow', !i.enabled && 'off')}><div className="grow"><b>{i.name}</b> <span className="tag">{WHERE[i.scope]}</span><small className="clip" title={i.command}>{i.command}</small></div>{i.editable ? <label className="switch"><input type="checkbox" role="switch" aria-label={`${i.name} 같이 켜기`} checked={i.enabled} onChange={(e) => void set(i, e.target.checked)} /></label> : <span className="muted small" title="관리자 권한이 필요해서 작업 관리자의 시작 앱에서 바꿔야 해요">{i.enabled ? '켜짐' : '꺼짐'}, 작업 관리자에서 바꿔요</span>}</li>)}</ul></Panel>
        : <Empty icon={Rocket} title="같이 켜지는 프로그램이 없어요">가볍게 켜지겠네요</Empty>}</div>
  )
}
