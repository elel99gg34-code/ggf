import { Redo2, Undo2 } from 'lucide-react'
import { useRef, useState } from 'react'
import { num } from '@shared/lib/format'
import { CLEAN, type CleanStep } from '@shared/lib/text'
import { Area, Bench, Button, CopyBtn, IconBtn, Input, Panel, Tick } from '../../kit'
import { api } from '../../lib/bridge'
import { SLOW, useGuarded } from '../../lib/guard'
import { usePayload } from '../../lib/hooks'
import { attempt, toast } from '../../lib/store'

const GROUPS: [string, CleanStep[]][] = [
  ['줄', ['join', 'noBlank', 'oneBlank', 'trim', 'dedupe', 'sortAsc', 'sortDesc', 'reverse', 'shuffle', 'number', 'bullet', 'unbullet']],
  ['글자', ['squeeze', 'noSpace', 'noEmoji', 'noHtml', 'digits', 'quotes', 'nfc', 'half', 'full', 'tab2space']],
  ['영문', ['upper', 'lower', 'title', 'sentence', 'camel', 'pascal', 'snake', 'kebab']],
]
export default function Clean() {
  const [text, setText] = useState('')
  const [past, setPast] = useState<string[]>([])
  const [ahead, setAhead] = useState<string[]>([])
  const [find, setFind] = useState('')
  const [to, setTo] = useState('')
  const [regex, setRegex] = useState(false)
  const typing = useRef(false)
  const commit = (next: string, what?: string) => {
    if (next === text) return void (what && toast('바뀔 곳이 없어요', 'plain'))
    setPast((p) => [...p, text].slice(-100)); setAhead([]); setText(next); typing.current = false
  }
  const back = () => { const p = past.at(-1); if (p === undefined) return; setAhead((a) => [...a, text]); setPast((l) => l.slice(0, -1)); setText(p) }
  const fwd = () => { const p = ahead.at(-1); if (p === undefined) return; setPast((a) => [...a, text]); setAhead((l) => l.slice(0, -1)); setText(p) }
  usePayload((p) => { if (p.text) commit(p.text); else if (p.paths?.[0]) void attempt(api.files.readText(p.paths[0])).then((t) => t && commit(t.replace(/\r\n?/g, '\n'))) })
  const g = useGuarded('regex', find ? { src: regex ? find : find.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), flags: 'gmu', text, to: regex ? to : to.replace(/\$/g, '$$$$') } : null, [find, regex, text, to])
  const hits = find ? (g.value?.count ?? 0) : 0
  const lines = text ? text.split('\n').length : 0
  return (
    <Bench side={<>{GROUPS.map(([name, steps]) => <section key={name} className="steps"><h4>{name}</h4>{steps.map((s) => <button type="button" key={s} disabled={!text} onClick={() => commit(CLEAN[s].run(text), CLEAN[s].name)}><b>{CLEAN[s].name}</b><small>{CLEAN[s].hint}</small></button>)}</section>)}</>}>
      <Panel flush className="fill" title={<span className="tnum">{text ? `${num(lines)}줄, ${num(text.length)}자` : '글'}</span>} actions={<><IconBtn icon={Undo2} label="되돌리기 (Ctrl+Z)" disabled={!past.length} onClick={back} /><IconBtn icon={Redo2} label="다시 하기" disabled={!ahead.length} onClick={fwd} /><CopyBtn label="복사" text={text} /></>}>
        <Area autoFocus aria-label="정리할 글" value={text} placeholder="정리할 글을 붙여 넣고 오른쪽에서 할 일을 고르세요. 여러 개를 이어서 눌러도 돼요."
          onKeyDown={(e) => { if (e.ctrlKey && e.code === 'KeyZ' && !e.shiftKey && !typing.current && past.length) { e.preventDefault(); back() } }}
          onChange={(e) => { if (!typing.current) { setPast((p) => [...p, text].slice(-100)); setAhead([]); typing.current = true } setText(e.target.value) }} />
      </Panel>
      <div className="row findbar"><Input value={find} onChange={(e) => setFind(e.target.value)} placeholder="찾을 말" aria-label="찾을 말" /><Input value={to} onChange={(e) => setTo(e.target.value)} placeholder="바꿀 말" aria-label="바꿀 말" /><Tick on={regex} onChange={setRegex} label="정규식" /><Button disabled={!hits || g.busy} onClick={() => { commit(g.value!.replaced); toast(`${num(hits)}곳을 바꿨어요`) }}>{find && !g.error ? `${num(hits)}곳 바꾸기` : '모두 바꾸기'}</Button></div>
      {g.slow && find && <p className="note warn">{SLOW}</p>}
    </Bench>
  )
}
