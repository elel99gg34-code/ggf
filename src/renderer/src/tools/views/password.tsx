import { Eye, EyeOff, RefreshCw } from 'lucide-react'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { grade, passphrase, password, strength, WORD_COUNT } from '@shared/lib/random'
import { num } from '@shared/lib/format'
import { Bench, Button, CopyBtn, cx, Field, Group, IconBtn, Input, Num, Panel, Range, Seg, Tick } from '../../kit'
import { useSaved } from '../../lib/hooks'

const Bars = ({ level, label, crack }: { level: number; label: string; crack: string }) => <div className={cx('pw-bars', `lv${level}`)}><div>{[0, 1, 2, 3].map((i) => <i key={i} className={cx(level > i && 'on')} />)}</div><span><b>{label}</b> <small>마구잡이로 맞히는 데 {crack}</small></span></div>
/** 숫자와 기호를 다른 색으로 보여 헷갈리지 않게 한다 */
const Colored = ({ s }: { s: string }) => <>{[...s].map((c, i) => <span key={i} className={/\d/.test(c) ? 'n' : /[^A-Za-z가-힣]/.test(c) ? 's' : undefined}>{c}</span>)}</>
export default function Password() {
  const [tab, setTab] = useSaved<'pw' | 'words' | 'uuid' | 'check'>('pw.tab', 'pw')
  const [o, setO] = useSaved('pw.opt', { length: 16, upper: true, lower: true, digits: true, symbols: true, noLookalike: true })
  const [w, setW] = useSaved('pw.words', { count: 5, sep: '-', digits: true })
  const [n, setN] = useSaved('pw.count', 5)
  const [list, setList] = useState<string[]>([])
  const [mine, setMine] = useState('')
  const [see, setSee] = useState(false)
  const make = useCallback(() => setList(Array.from({ length: n }, () => (tab === 'pw' ? password(o) : tab === 'words' ? passphrase(w.count, w.sep, w.digits) : crypto.randomUUID()))), [tab, o, w, n])
  useEffect(make, [make])
  const g = useMemo(() => (tab === 'words' ? grade(w.count * Math.log2(WORD_COUNT) + (w.digits ? 6.5 : 0)) : list[0] ? strength(list[0]) : grade(0)), [tab, list, w])
  const none = tab === 'pw' && !o.upper && !o.lower && !o.digits && !o.symbols
  const tabs = <div><Seg label="종류" value={tab} onChange={setTab} options={[{ value: 'pw', label: '비밀번호' }, { value: 'words', label: '외우기 쉬운 암호' }, { value: 'uuid', label: 'UUID' }, { value: 'check', label: '강도 확인' }]} /></div>
  if (tab === 'check') return <div className="stack">{tabs}<div className="narrow stack"><Field label="확인할 비밀번호" hint="이 컴퓨터 밖으로 나가지 않아요. 저장하지도 않아요."><div className="row"><Input mono autoFocus type={see ? 'text' : 'password'} value={mine} onChange={(e) => setMine(e.target.value)} /><IconBtn icon={see ? EyeOff : Eye} label={see ? '가리기' : '보기'} onClick={() => setSee(!see)} /></div></Field>{mine && <Bars {...strength(mine)} />}<p className="muted small">길이가 가장 중요해요. 같은 비밀번호를 여러 곳에 쓰지 마세요. 이미 새어 나간 비밀번호인지는 여기서 알 수 없어요.</p></div></div>
  return (
    <div className="stack h100">{tabs}<div className="fill"><Bench side={<>
      {tab === 'pw' && <><Group label="길이"><Range label="길이" min={6} max={64} value={o.length} onChange={(length) => setO({ ...o, length })} show={(v) => `${v}자`} /></Group><Group label="넣을 글자"><div className="stack tight"><Tick on={o.lower} onChange={(lower) => setO({ ...o, lower })} label="소문자 abc" /><Tick on={o.upper} onChange={(upper) => setO({ ...o, upper })} label="대문자 ABC" /><Tick on={o.digits} onChange={(digits) => setO({ ...o, digits })} label="숫자 123" /><Tick on={o.symbols} onChange={(symbols) => setO({ ...o, symbols })} label="기호 !@#" /><Tick on={o.noLookalike} onChange={(noLookalike) => setO({ ...o, noLookalike })} label="헷갈리는 글자 빼기(l, I, 1, O, 0)" /></div></Group></>}
      {tab === 'words' && <><Group label="낱말 수" hint={`한글 낱말 ${num(WORD_COUNT)}개에서 무작위로 골라요`}><Range label="낱말 수" min={3} max={10} value={w.count} onChange={(count) => setW({ ...w, count })} show={(v) => `${v}개`} /></Group><Group label="사이에 넣을 것"><Seg wide label="사이에 넣을 것" value={w.sep} onChange={(sep) => setW({ ...w, sep })} options={[{ value: '-', label: '-' }, { value: '.', label: '.' }, { value: ' ', label: '띄어쓰기' }, { value: '', label: '없음' }]} /></Group><Tick on={w.digits} onChange={(digits) => setW({ ...w, digits })} label="끝에 숫자 두 자리" /></>}
      <Field label="몇 개"><Num buttons value={n} min={1} max={200} onChange={(v) => setN(Math.round(v))} /></Field></>} foot={<Button kind="primary" wide icon={RefreshCw} disabled={none} onClick={make}>새로 만들기</Button>}>
      {tab !== 'uuid' && !none && <Bars {...g} />}{none && <p className="note warn">넣을 글자를 하나 이상 골라 주세요</p>}
      <Panel flush className="fill" title={`${num(list.length)}개`} actions={<CopyBtn label="모두 복사" text={list.join('\n')} />}><ul className="pwlist mono">{!none && list.map((p, i) => <li key={i}><span className="sel"><Colored s={p} /></span><CopyBtn text={p} /></li>)}</ul></Panel></Bench></div></div>
  )
}
