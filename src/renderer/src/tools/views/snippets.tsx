import { Plus, TextQuote, Trash2 } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { fillSnippet } from '@shared/lib/text'
import type { Snippet } from '@shared/types'
import { Area, Button, confirm, cx, Empty, Field, Input, Kbd } from '../../kit'
import { api } from '../../lib/bridge'
import { usePayload } from '../../lib/hooks'
import { attempt, toast, useApp } from '../../lib/store'

const VARS = ['날짜', '날짜한글', '시간', '요일', '클립보드']
const NEW: Snippet = { id: '', name: '', body: '', used: 0 }
const EXAMPLES: Omit<Snippet, 'id' | 'used'>[] = [
  { name: '메일 인사', body: '안녕하세요, OOO입니다.\n\n확인 부탁드립니다.\n감사합니다.' }, { name: '회의록 틀', body: '# {날짜} 회의록\n\n- 참석:\n- 안건:\n- 정한 것:\n- 할 일:' }, { name: '오늘 날짜', body: '{날짜한글} {요일}' },
]
export default function Snippets() {
  const hot = useApp((s) => s.settings!.hotkeys.launcher)
  const [list, setList] = useState<Snippet[]>([])
  const [d, setD] = useState<Snippet | null>(null)
  const body = useRef<HTMLTextAreaElement>(null)
  const load = async () => { const l = await api.snippet.list(); setList(l.sort((a, b) => a.name.localeCompare(b.name, 'ko'))); return l }
  useEffect(() => { void load() }, [])
  usePayload((p) => { if (p.text) setD({ ...NEW, body: p.text }) })
  const origin = list.find((x) => x.id === d?.id)
  const dirty = !!d && (origin ? origin.name !== d.name || origin.body !== d.body : !!(d.name || d.body))
  const leave = async () => !dirty || confirm('저장하지 않고 넘어갈까요?', { body: '바꾼 내용이 사라져요.', ok: '넘어가기' })
  const save = () => attempt(async () => { const s = await api.snippet.save(d!); await load(); setD(s); toast('저장했어요') })
  const put = (v: string) => { const t = body.current!; t.focus(); document.execCommand('insertText', false, `{${v}}`) }
  return (
    <div className="notes h100">
      <div className="notes-side"><Button kind="primary" wide icon={Plus} onClick={() => void leave().then((ok) => ok && setD({ ...NEW }))}>새 상용구</Button>
        <ul className="list fill">{list.map((s) => <li key={s.id}><button type="button" className={cx('sniprow', d?.id === s.id && 'on')} onClick={() => void leave().then((ok) => ok && setD(s))} onDoubleClick={() => void attempt(async () => { await api.snippet.paste(s.id, true); toast('복사했어요') })}><strong className="clip">{s.name}</strong><span className="clip">{s.body.replace(/\s+/g, ' ')}</span></button></li>)}
          {!list.length && <li className="pad stack tight"><p className="muted small">이런 것을 넣어 두면 편해요</p>{EXAMPLES.map((e) => <Button key={e.name} small onClick={() => setD({ ...NEW, ...e })}>{e.name}</Button>)}</li>}</ul></div>
      {d ? <form className="panel snipform" onSubmit={(e) => { e.preventDefault(); void save() }}>
        <Field label="이름" hint={hot ? <>실행기(<Kbd keys={hot} />)에서 이 이름으로 찾아요. 초성만 쳐도 돼요.</> : undefined}><Input key={d.id || 'new'} autoFocus={!d.id} value={d.name} onChange={(e) => setD({ ...d, name: e.target.value })} placeholder="메일 인사" /></Field>
        <div className="field fill flexcol"><span className="field-label">내용<span className="row">{VARS.map((v) => <button type="button" className="chip" key={v} onClick={() => put(v)}>{v}</button>)}</span></span><Area ref={body} className="fill" aria-label="내용" value={d.body} onChange={(e) => setD({ ...d, body: e.target.value })} placeholder="붙여 넣을 글" /></div>
        {/\{[^}]+\}/.test(d.body) && <div className="note"><p className="pre">{fillSnippet(d.body, { clipboard: '(클립보드 내용)' }).slice(0, 400)}</p></div>}
        <div className="row between">{d.id ? <Button kind="ghost" icon={Trash2} onClick={() => void confirm(`'${d.name}'을 지울까요?`, { ok: '지우기', danger: true }).then(async (ok) => { if (ok) { await attempt(api.snippet.remove(d.id)); setD(null); void load() } })}>지우기</Button> : <span />}
          <div className="row">{d.id && <Button onClick={() => void attempt(async () => { await api.snippet.paste(d.id, true); toast('복사했어요') })}>복사</Button>}<Button kind="primary" type="submit" disabled={!dirty}>저장</Button></div></div>
      </form> : <Empty icon={TextQuote} title="자주 쓰는 글을 넣어 두세요">{hot && <>쓰던 창에서 <Kbd keys={hot} />를 누르고 이름을 치면 그 자리에 붙어요</>}</Empty>}
    </div>
  )
}
