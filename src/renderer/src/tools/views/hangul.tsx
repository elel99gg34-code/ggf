import { ArrowDownUp } from 'lucide-react'
import { useState } from 'react'
import { engToKor, korToEng, looksKorean, manUnit, readNumber, romanize, romanizeName } from '@shared/lib/hangul'
import { Area, Button, CopyBtn, Field, Input, Panel, Seg } from '../../kit'
import { usePayload, useSaved } from '../../lib/hooks'

function Row({ label, value }: { label: string; value: string }) {
  return <div className="outrow"><span>{label}</span><strong className="sel">{value || '-'}</strong><CopyBtn text={value} /></div>
}
export default function Hangul() {
  const [tab, setTab] = useSaved<'typo' | 'name' | 'money'>('hangul.tab', 'typo')
  const [text, setText] = useState('')
  const [dir, setDir] = useState<'auto' | 'ko' | 'en'>('auto')
  const [name, setName] = useState('')
  const [sentence, setSentence] = useState('')
  const [money, setMoney] = useState('')
  usePayload((p) => { if (p.text) { setTab('typo'); setText(p.text) } })
  const toKor = dir === 'ko' || (dir === 'auto' && !/[ㄱ-ㅎㅏ-ㅣ가-힣]/.test(text))
  const out = !text ? '' : toKor ? engToKor(text) : korToEng(text)
  const n = romanizeName(name.trim())
  const digits = money.replace(/[^\d]/g, '').slice(0, 19)
  const big = digits ? BigInt(digits) : 0n
  return (
    <div className="stack h100">
      <div className="row between"><Seg label="할 일" value={tab} onChange={setTab} options={[{ value: 'typo', label: '한/영 바로잡기' }, { value: 'name', label: '로마자' }, { value: 'money', label: '금액 한글로' }]} />
        {tab === 'typo' && <Seg label="방향" value={dir} onChange={setDir} options={[{ value: 'auto', label: '알아서' }, { value: 'ko', label: '영타 → 한글' }, { value: 'en', label: '한글 → 영타' }]} />}</div>
      {tab === 'typo' && <div className="two-up fill">
        <Panel flush title="잘못 친 글" actions={<Button small kind="ghost" disabled={!text} onClick={() => setText('')}>비우기</Button>}><Area autoFocus aria-label="잘못 친 글" value={text} onChange={(e) => setText(e.target.value)} placeholder="dkssudgktpdy" /></Panel>
        <Button className="swap" icon={ArrowDownUp} aria-label="결과를 다시 넣기" title="결과를 다시 넣기" disabled={!out} onClick={() => setText(out)} />
        <Panel flush title="바로잡은 글" actions={<CopyBtn label="복사" text={out} />}><Area readOnly aria-label="바로잡은 글" value={out} placeholder="안녕하세요" />{!!text && toKor && dir === 'auto' && !looksKorean(text) && <p className="note underarea">원래 영어 문장으로 보여요. 그대로 두어도 괜찮을 수 있어요.</p>}</Panel>
      </div>}
      {tab === 'name' && <div className="narrow stack">
        <Field label="한글 이름"><Input autoFocus value={name} maxLength={12} onChange={(e) => setName(e.target.value)} placeholder="홍길동" /></Field>
        <div className="list out"><Row label="여권에서 흔한 표기" value={name && n.common} /><Row label="붙임표로 나누기" value={name && n.hyphen} /><Row label="로마자 표기법 그대로" value={name && n.rr} /></div>
        <p className="muted small">여권을 이미 만들었다면 여권의 철자를 그대로 쓰세요. 나중에 바꾸기 어려워요.</p>
        <Field label="지명이나 문장"><Area value={sentence} onChange={(e) => setSentence(e.target.value)} placeholder="종로구 독립문" /></Field>
        {sentence && <div className="list out"><Row label="로마자" value={romanize(sentence)} /></div>}
      </div>}
      {tab === 'money' && <div className="narrow stack">
        <Field label="금액"><Input autoFocus className="big-input" inputMode="numeric" value={digits ? big.toLocaleString('ko-KR') : ''} onChange={(e) => setMoney(e.target.value)} placeholder="1,250,000" /></Field>
        {digits && <div className="list out"><Row label="계약서·영수증" value={`금 ${readNumber(big, true)}원정`} /><Row label="읽는 대로" value={`${readNumber(big)} 원`} /><Row label="만 단위로" value={`${manUnit(Number(big))}원`} /><Row label="원화 기호" value={`₩${big.toLocaleString('ko-KR')}`} /></div>}
      </div>}
    </div>
  )
}
