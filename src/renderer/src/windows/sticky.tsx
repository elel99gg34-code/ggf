import { useEffect, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { Plus, X } from 'lucide-react'
import type { Note, NoteColor } from '@shared/types'
import { api, on } from '../lib/bridge'
import '../base.css'
import './sticky.css'

const id = new URLSearchParams(location.search).get('id')!
const COLORS: NoteColor[] = ['yellow', 'green', 'blue', 'pink', 'gray']
function Sticky() {
  const [note, set] = useState<Note | null>(null)
  const typing = useRef(0)
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined)
  useEffect(() => {
    const load = () => void api.note.get(id).then((n) => { if (n && Date.now() - typing.current > 1500) set(n) })
    load()
    return on('notes', load)
  }, [])
  if (!note) return null
  const write = (body: string) => {
    typing.current = Date.now()
    set({ ...note, body })
    clearTimeout(timer.current)
    timer.current = setTimeout(() => void api.note.update(id, { body }), 300)
  }
  return (
    <div className="sticky" data-c={note.color}>
      <header><button type="button" title="새 메모" aria-label="새 메모" onClick={() => void api.note.create('', note.color, true)}><Plus size={16} /></button>
        <div className="dots">{COLORS.map((c) => <button type="button" key={c} data-c={c} aria-label={`${c} 색`} aria-pressed={c === note.color} onClick={() => { set({ ...note, color: c }); void api.note.update(id, { color: c }) }} />)}</div>
        <button type="button" title="바탕화면에서 떼기" aria-label="바탕화면에서 떼기" onClick={() => void api.note.update(id, { body: note.body }).then(() => api.note.closeSelf())}><X size={16} /></button></header>
      <textarea autoFocus value={note.body} onChange={(e) => write(e.target.value)} placeholder="적어 두세요" spellCheck={false} onBlur={() => { clearTimeout(timer.current); void api.note.update(id, { body: note.body }) }} />
    </div>
  )
}
createRoot(document.getElementById('root')!).render(<Sticky />)
