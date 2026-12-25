import { Monitor, Pin, PinOff, Plus, StickyNote, Trash2 } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { ago } from '@shared/lib/format'
import type { Note, NoteColor } from '@shared/types'
import { Button, cx, Empty, IconBtn, Input, Kbd } from '../../kit'
import { api } from '../../lib/bridge'
import { useEvent, usePayload } from '../../lib/hooks'
import { attempt, toast, useApp } from '../../lib/store'

export const NOTE_COLORS: { id: NoteColor; name: string }[] = [{ id: 'yellow', name: '노랑' }, { id: 'green', name: '초록' }, { id: 'blue', name: '파랑' }, { id: 'pink', name: '분홍' }, { id: 'gray', name: '회색' }]
export default function Notes() {
  const hot = useApp((s) => s.settings!.hotkeys.note)
  const [list, setList] = useState<Note[]>([])
  const [q, setQ] = useState('')
  const [id, setId] = useState('')
  const [draft, setDraft] = useState('')
  const typed = useRef(0)
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined)
  const load = () => void api.note.list().then(setList)
  useEffect(load, [])
  useEvent('notes', load)
  const cur = list.find((n) => n.id === id)
  useEffect(() => { if (cur && Date.now() - typed.current > 1200) setDraft(cur.body) }, [cur?.id, cur?.body])
  const flush = () => { clearTimeout(timer.current); if (cur && draft !== cur.body) void api.note.update(cur.id, { body: draft }) }
  const pick = (n: Note) => { flush(); typed.current = 0; setId(n.id); setDraft(n.body) }
  const add = (body = '') => attempt(async () => { flush(); const n = await api.note.create(body); typed.current = 0; setId(n.id); setDraft(body); load() })
  usePayload((p) => { if (p.text) void add(p.text) })
  const write = (body: string) => { typed.current = Date.now(); setDraft(body); clearTimeout(timer.current); const target = id; timer.current = setTimeout(() => void api.note.update(target, { body }), 350) }
  const shown = useMemo(() => list.filter((n) => !q || n.body.toLowerCase().includes(q.toLowerCase())), [list, q])
  const remove = (n: Note) => attempt(async () => { clearTimeout(timer.current); const old = await api.note.remove(n.id); if (id === n.id) setId(''); if (old) toast('메모를 지웠어요', 'plain', { label: '되돌리기', run: () => void api.note.restore(old) }) })
  return (
    <div className="notes h100">
      <div className="notes-side"><div className="row"><Input className="grow" value={q} onChange={(e) => setQ(e.target.value)} placeholder="메모 찾기" aria-label="메모 찾기" /><Button kind="primary" icon={Plus} onClick={() => void add()}>새 메모</Button></div>
        <ul className="notelist">{shown.map((n) => { const [first, ...rest] = (n.id === id ? draft : n.body).trim().split('\n'); return <li key={n.id}><button type="button" className={cx('notecard', n.id === id && 'on')} data-c={n.color} onClick={() => pick(n)}><strong className="clip">{first || '빈 메모'}</strong><span>{rest.join(' ').trim().slice(0, 90)}</span><small>{ago(n.updated)}{n.pinned && ' · 고정'}{n.sticky?.open && ' · 바탕화면'}</small></button></li> })}</ul></div>
      {cur ? <div className="noteedit" data-c={cur.color}>
        <header><div className="row dots">{NOTE_COLORS.map((c) => <button type="button" key={c.id} data-c={c.id} aria-label={c.name} title={c.name} aria-pressed={c.id === cur.color} onClick={() => void api.note.update(cur.id, { color: c.id })} />)}</div>
          <div className="row"><Button small kind="ghost" icon={Monitor} onClick={() => { flush(); void attempt(cur.sticky?.open ? api.note.unstick(cur.id) : api.note.stick(cur.id)) }}>{cur.sticky?.open ? '바탕화면에서 떼기' : '바탕화면에 붙이기'}</Button><IconBtn icon={cur.pinned ? PinOff : Pin} label={cur.pinned ? '고정 풀기' : '위에 고정'} onClick={() => void api.note.update(cur.id, { pinned: !cur.pinned })} /><IconBtn icon={Trash2} label="지우기" onClick={() => void remove(cur)} /></div></header>
        <textarea key={cur.id} autoFocus aria-label="메모 내용" value={draft} onChange={(e) => write(e.target.value)} onBlur={flush} placeholder="무엇이든 적어 두세요" spellCheck={false} />
      </div> : <Empty icon={StickyNote} title={list.length ? '메모를 고르세요' : '첫 메모를 적어 볼까요?'}>{hot && <>어디서든 <Kbd keys={hot} />를 누르면 바탕화면에 새 메모가 붙어요</>}</Empty>}
    </div>
  )
}
