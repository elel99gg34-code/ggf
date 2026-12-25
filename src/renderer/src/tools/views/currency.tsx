import { Plus, RefreshCw, X } from 'lucide-react'
import { useEffect, useState } from 'react'
import { ago, num } from '@shared/lib/format'
import { manUnit } from '@shared/lib/hangul'
import type { Rates } from '@shared/types'
import { Button, cx, Dialog, Empty, IconBtn, Input, Num, Panel, Select } from '../../kit'
import { api } from '../../lib/bridge'
import { useSaved } from '../../lib/hooks'
import { attempt, copy } from '../../lib/store'

const NAMES: Record<string, string> = {
  KRW: '대한민국 원', USD: '미국 달러', JPY: '일본 엔', EUR: '유로', CNY: '중국 위안', GBP: '영국 파운드', AUD: '호주 달러', CAD: '캐나다 달러', CHF: '스위스 프랑', HKD: '홍콩 달러', TWD: '대만 달러', SGD: '싱가포르 달러', THB: '태국 밧', VND: '베트남 동', PHP: '필리핀 페소',
  IDR: '인도네시아 루피아', MYR: '말레이시아 링깃', INR: '인도 루피', NZD: '뉴질랜드 달러', SEK: '스웨덴 크로나', NOK: '노르웨이 크로네', DKK: '덴마크 크로네', CZK: '체코 코루나', HUF: '헝가리 포린트', PLN: '폴란드 즈워티', TRY: '튀르키예 리라', AED: '아랍에미리트 디르함', SAR: '사우디 리얄', MXN: '멕시코 페소', BRL: '브라질 헤알', ZAR: '남아공 랜드', MNT: '몽골 투그릭', KHR: '캄보디아 리엘', LAK: '라오스 킵', MOP: '마카오 파타카', EGP: '이집트 파운드', ISK: '아이슬란드 크로나', ILS: '이스라엘 셰켈', RUB: '러시아 루블', KZT: '카자흐스탄 텡게', UZS: '우즈베키스탄 숨',
}
const label = (c: string) => NAMES[c] ?? c
const digits = (c: string, v: number) => (['KRW', 'JPY', 'VND', 'IDR', 'HUF', 'KHR', 'LAK', 'MNT', 'UZS'].includes(c) ? (v < 10 ? 2 : 0) : v < 1 ? 4 : 2)

export default function Currency() {
  const [r, setR] = useState<Rates | null>(null)
  const [busy, setBusy] = useState(false)
  const [failed, setFailed] = useState('')
  const [o, setO] = useSaved('currency', { base: 'USD', amount: 100, list: ['KRW', 'JPY', 'EUR', 'CNY', 'GBP', 'VND', 'THB'], fee: 0 })
  const [adding, setAdding] = useState(false)
  const [q, setQ] = useState('')
  const load = async (force = false) => { setBusy(true); setFailed(''); try { setR(await api.net.rates(force)) } catch (e) { setFailed((e as Error).message) } finally { setBusy(false) } }
  useEffect(() => { void load() }, [])
  if (!r) return <Empty title={busy ? '환율을 받아오는 중' : '환율이 없어요'}>{failed && <p>{failed}</p>}{!busy && <Button onClick={() => void load(true)}>다시 받기</Button>}</Empty>
  const conv = (to: string, amount = o.amount) => (amount / r.rates[o.base]) * r.rates[to]
  const known = Object.keys(r.rates).filter((c) => NAMES[c])
  const shown = o.list.filter((c) => c !== o.base && r.rates[c])
  const swap = (c: string) => setO({ ...o, base: c, amount: Number(conv(c).toFixed(digits(c, conv(c)))), list: [o.base, ...o.list.filter((x) => x !== c && x !== o.base)] })
  const krw = o.base === 'KRW' ? null : conv('KRW', 1)
  return (
    <div className="narrow wide stack h100">
      <div className="fx-in"><Num className="big-num" autoFocus aria-label="금액" value={o.amount} min={0} onChange={(amount) => setO({ ...o, amount })} /><Select aria-label="통화" value={o.base} onChange={(base) => setO({ ...o, base })} options={known.map((c) => ({ value: c, label: `${label(c)} ${c}` }))} /></div>
      <Panel flush className="fill" title={krw ? <span className="tnum">1 {o.base} = {num(krw, 2)}원</span> : '다른 통화로'} actions={<Button small icon={Plus} onClick={() => { setQ(''); setAdding(true) }}>통화 넣기</Button>}>
        <ul className="unitlist fx">{shown.map((c) => { const v = conv(c); const t = num(v, digits(c, v)); return <li key={c}><button type="button" title="눌러서 복사" onClick={() => void copy(t.replace(/,/g, ''))}><span>{label(c)}<small>{c}</small></span><strong>{t}{c === 'KRW' && v >= 100000 && <small>{manUnit(v)}원</small>}</strong></button><button type="button" className="chip" onClick={() => swap(c)}>기준으로</button><IconBtn icon={X} size={15} label={`${label(c)} 빼기`} onClick={() => setO({ ...o, list: o.list.filter((x) => x !== c) })} /></li> })}</ul>
      </Panel>
      <div className="row between muted small"><span>{new Date(r.at).toLocaleString('ko-KR', { month: 'long', day: 'numeric', hour: 'numeric' })} 고시, {ago(r.fetched)} 받음. 은행에서 살 때는 수수료가 더 붙어요.</span><Button small kind="ghost" icon={RefreshCw} busy={busy} onClick={() => void attempt(load(true))}>새로 받기</Button></div>
      <Dialog open={adding} onClose={() => setAdding(false)} title="통화 넣기" width={380}><Input autoFocus value={q} onChange={(e) => setQ(e.target.value)} placeholder="나라나 통화 이름" /><ul className="list" style={{ height: 300 }}>{known.filter((c) => c !== o.base && (c + label(c)).toLowerCase().includes(q.toLowerCase())).map((c) => { const has = o.list.includes(c); return <li key={c}><button type="button" className={cx('sniprow', has && 'on')} onClick={() => setO({ ...o, list: has ? o.list.filter((x) => x !== c) : [...o.list, c] })}><strong>{label(c)}</strong><span>{c}{has && ', 넣음'}</span></button></li> })}</ul></Dialog>
    </div>
  )
}
