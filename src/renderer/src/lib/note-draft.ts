import { useEffect, useRef, useState } from 'react'
import { api } from './bridge'

/**
 * 메모 글을 고치는 동안의 초안. 잠깐 쉬면 저장하고, 저장할 것이 남아 있지 않을 때만
 * 다른 창(바탕화면 메모, 메모 화면)에서 고친 내용을 받아들인다.
 */
export function useNoteDraft(id: string, saved: string | undefined) {
  const [draft, setDraft] = useState(saved ?? '')
  const pending = useRef<{ id: string; body: string } | null>(null)
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined)
  useEffect(() => { if (!pending.current && saved !== undefined) setDraft(saved) }, [id, saved])
  const flush = async () => {
    clearTimeout(timer.current)
    const p = pending.current
    if (!p) return
    await api.note.update(p.id, { body: p.body })
    if (pending.current === p) pending.current = null
  }
  /** 다른 메모로 옮기거나 지우기 전에 부른다 */
  const leave = (keep = true) => { if (keep) void flush(); else clearTimeout(timer.current); pending.current = null }
  const write = (body: string) => {
    pending.current = { id, body }
    setDraft(body)
    clearTimeout(timer.current)
    timer.current = setTimeout(() => void flush(), 300)
  }
  useEffect(() => () => { void flush() }, [])
  return { draft, write, flush, leave }
}
