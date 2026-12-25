import { useMemo, useRef } from 'react'
import { evaluateSheet } from '@shared/lib/calc'
import { Bench, Button, cx, Panel } from '../../kit'
import { usePayload, useSaved } from '../../lib/hooks'
import { copy } from '../../lib/store'

const EXAMPLES: [string, [src: string, note: string][]][] = [
  ['할인·비율', [['48,000 - 15%', '15% 깎은 값'], ['1,250만의 3.3%', '프리랜서 원천징수'], ['36 / 120 in %', '몇 퍼센트인지']]],
  ['단위', [['32평 in ㎡', '아파트 넓이'], ['6ft 2in in cm', '키'], ['350°F in °C', '오븐 온도']]],
  ['큰 수', [['3억 5천만 * 4.2% / 12', '한 달 이자'], ['1만 2천 * 23', '']]],
  ['함수', [['sqrt(144) + 2^10', ''], ['round(10/3, 2)', '소수 둘째 자리'], ['max(3, 8, 5)', '']]],
]
const START = `점심값 = 11,000
근무일 = 21일
점심값 * 21

월세 = 65만
관리비 = 8만 5천
합계`
const plain = (t: string) => t.replace(/(?<=\d),(?=\d{3})/g, '')

export default function Calc() {
  const [text, setText] = useSaved('calc.sheet', START)
  const lines = useMemo(() => evaluateSheet(text), [text])
  const area = useRef<HTMLTextAreaElement>(null)
  const out = useRef<HTMLDivElement>(null)
  const add = (src: string) => {
    const t = area.current!
    t.focus()
    t.setSelectionRange(t.value.length, t.value.length)
    document.execCommand('insertText', false, `${t.value && !t.value.endsWith('\n') ? '\n' : ''}${src}\n`)
    t.scrollTop = t.scrollHeight
  }
  usePayload((p) => { if (p.text) add(p.text) })
  const last = lines.findLast((l) => l.text)
  return (
    <Bench side={<>
      {EXAMPLES.map(([name, rows]) => <section key={name} className="steps"><h4>{name}</h4>{rows.map(([src, note]) => <button type="button" key={src} onMouseDown={(e) => e.preventDefault()} onClick={() => add(src)}><b className="tnum">{src}</b>{note && <small>{note}</small>}</button>)}</section>)}
      <p className="muted small"><b>이름 = 값</b>으로 적으면 아래 줄에서 그 이름을 쓸 수 있어요. <b>합계</b>와 <b>평균</b>은 빈 줄 위까지, <b>이전</b>은 바로 윗줄 값이에요.</p>
    </>}>
      <Panel flush className="fill" title="계산" actions={<><Button small disabled={!last} onClick={() => void copy(plain(last!.text!))}>마지막 답 복사</Button><Button small kind="ghost" disabled={!text} onClick={() => { setText(''); area.current?.focus() }}>비우기</Button></>}>
        <div className="sheet">
          <textarea ref={area} autoFocus wrap="off" spellCheck={false} aria-label="계산식" value={text} onChange={(e) => setText(e.target.value)} onScroll={(e) => { out.current!.scrollTop = e.currentTarget.scrollTop }} placeholder="1200 * 3 + 500" />
          <div ref={out} className="sheet-out" aria-live="polite" onWheel={(e) => { area.current!.scrollTop += e.deltaY }}>{lines.map((l, i) => <div key={i} className={cx(l.error && 'err')}>{l.text ? <button type="button" title="눌러서 복사" onClick={() => void copy(plain(l.text!))}>{l.text}</button> : l.error ? <span title={l.error}>{l.error}</span> : ''}</div>)}</div>
        </div>
      </Panel>
    </Bench>
  )
}
