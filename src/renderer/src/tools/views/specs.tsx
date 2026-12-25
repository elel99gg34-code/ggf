import { RefreshCw } from 'lucide-react'
import { useEffect, useState } from 'react'
import { CopyBtn, Empty, IconBtn, Panel, Seg } from '../../kit'
import { api } from '../../lib/bridge'
import { attempt } from '../../lib/store'

export default function Specs() {
  const [rows, setRows] = useState<[string, string][] | null>(null)
  const [who, setWho] = useState<'sale' | 'all'>('all')
  const load = () => void attempt(api.system.specs()).then((r) => setRows(r ?? []))
  useEffect(load, [])
  // 중고 거래 글에는 컴퓨터 이름처럼 나를 알 수 있는 것과 배터리 잔량을 뺀다
  const shown = (rows ?? []).filter(([k]) => who === 'all' || !['컴퓨터 이름', '배터리'].includes(k)).map(([k, v]): [string, string] => [k, who === 'sale' ? v.replace(/ \(남은 공간[^)]*\)/, '').replace(/, 배율 \d+%/, '') : v])
  if (!rows) return <Empty title="사양을 읽는 중" />
  return (
    <div className="narrow wide stack"><div className="row between"><Seg label="쓰임새" value={who} onChange={setWho} options={[{ value: 'all', label: '모두 보기' }, { value: 'sale', label: '중고 거래용' }]} /><div className="row"><IconBtn icon={RefreshCw} label="다시 읽기" onClick={load} /><CopyBtn label="글로 복사" text={shown.map(([k, v]) => `${k}: ${v}`).join('\n')} /></div></div>
      <Panel flush><dl className="specs">{shown.map(([k, v]) => <div key={k}><dt>{k}</dt><dd className="sel">{v}</dd><CopyBtn text={v} /></div>)}</dl></Panel>
      {who === 'sale' && <p className="muted small">컴퓨터 이름, 남은 공간처럼 살 사람에게 필요 없는 정보는 뺐어요.</p>}</div>
  )
}
