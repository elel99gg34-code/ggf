import { Coffee, Power as PowerIcon } from 'lucide-react'
import { useEffect, useState } from 'react'
import { clock } from '@shared/lib/format'
import type { PowerAction, PowerState } from '@shared/types'
import { Button, cx, Group, Input, Num, Seg } from '../../kit'
import { api } from '../../lib/bridge'
import { useEvent, useNow } from '../../lib/hooks'
import { attempt, toast } from '../../lib/store'

const NAME: Record<PowerAction, string> = { shutdown: '끄기', restart: '다시 시작', sleep: '절전', lock: '잠금' }
const at = (t: number) => new Date(t).toLocaleTimeString('ko-KR', { hour: 'numeric', minute: '2-digit' })
export default function PowerTool() {
  const [s, setS] = useState<PowerState | null>(null)
  const [mins, setMins] = useState(0)
  const [act, setAct] = useState<PowerAction>('shutdown')
  const [by, setBy] = useState<'after' | 'at'>('after')
  const [after, setAfter] = useState(60)
  const [clk, setClk] = useState('23:30')
  useEffect(() => { void api.system.powerState().then(setS) }, [])
  useEvent('power', (p) => setS({ ...p }))
  const now = useNow(s?.plan || s?.awakeUntil ? 500 : 30000)
  const when = () => { if (by === 'after') return Date.now() + after * 60000; const [h, m] = clk.split(':').map(Number); const d = new Date(); d.setHours(h, m, 0, 0); if (d.getTime() <= Date.now()) d.setDate(d.getDate() + 1); return d.getTime() }
  const awake = (on: boolean, m = mins) => attempt(async () => setS({ ...(await api.system.setAwake(on, m || undefined)) }))
  if (!s) return null
  return (
    <div className="cols2 power">
      <section className={cx('bigcard', s.awake && 'on')}><Coffee size={34} strokeWidth={1.5} /><h3>{s.awake ? '깨어 있는 중' : '화면이 꺼지지 않게'}</h3><p>{s.awake ? (s.awakeUntil ? `${at(s.awakeUntil)}까지, ${clock(s.awakeUntil - now)} 남음` : '끌 때까지 화면이 꺼지거나 절전으로 넘어가지 않아요') : '발표, 내려받기, 영상 볼 때 켜 두세요. 윈도우 설정은 바꾸지 않아요.'}</p>
        <Group label="얼마 동안"><Seg wide label="얼마 동안" value={mins} onChange={(m) => { setMins(m); if (s.awake) void awake(true, m) }} options={[{ value: 0, label: '계속' }, { value: 30, label: '30분' }, { value: 60, label: '1시간' }, { value: 180, label: '3시간' }]} /></Group>
        <Button kind={s.awake ? 'plain' : 'primary'} wide onClick={() => void awake(!s.awake)}>{s.awake ? '이제 그만' : '깨어 있게 하기'}</Button></section>
      <section className={cx('bigcard', s.plan && 'warn')}><PowerIcon size={34} strokeWidth={1.5} />{s.plan ? <><h3>{NAME[s.plan.action]}까지</h3><strong className="big-num tnum" role="timer">{clock(s.plan.at - now)}</strong><p>{at(s.plan.at)}에 {NAME[s.plan.action]}. 1분 전에 한 번 알려 드려요.</p><Button kind="danger" wide onClick={() => void attempt(async () => { setS({ ...(await api.system.planPower(null)) }); toast('예약을 취소했어요') })}>예약 취소</Button></>
        : <><h3>시간 맞춰 끄기</h3><p>정한 시각이 되면 저장하지 않은 창이 있어도 꺼져요.</p><Seg wide label="할 일" value={act} onChange={setAct} options={(Object.keys(NAME) as PowerAction[]).map((value) => ({ value, label: NAME[value] }))} />
          <Group label="언제"><Seg wide label="언제" value={by} onChange={setBy} options={[{ value: 'after', label: '몇 분 뒤' }, { value: 'at', label: '정한 시각' }]} />{by === 'after' ? <><Num buttons value={after} min={1} max={1439} step={10} unit="분 뒤" aria-label="몇 분 뒤" onChange={setAfter} /><div className="row wrap">{[30, 60, 90, 120, 180].map((m) => <button type="button" className="chip" key={m} onClick={() => setAfter(m)}>{m < 60 ? `${m}분` : m % 60 ? `${Math.floor(m / 60)}시간 반` : `${m / 60}시간`}</button>)}</div></> : <Input type="time" aria-label="시각" value={clk} onChange={(e) => setClk(e.target.value || '00:00')} />}</Group>
          <Button kind="primary" wide onClick={() => void attempt(async () => setS({ ...(await api.system.planPower({ action: act, at: when() })) }))}>{at(when())}에 {NAME[act]} 예약</Button></>}</section>
    </div>
  )
}
