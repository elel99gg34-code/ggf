import { Search, Star, X } from 'lucide-react'
import { useMemo, useRef, useState, type KeyboardEvent } from 'react'
import { matchScore } from '@shared/lib/hangul'
import { CATS, TOOLS, toolById, type ToolMeta } from '@shared/tools'
import { cx, Empty, IconBtn, Kbd, ToolIcon } from '../kit'
import { api } from '../lib/bridge'
import { attempt, openTool, toggleFavorite, useApp } from '../lib/store'

export const searchTools = (q: string) =>
  TOOLS.map((t) => ({ t, s: Math.max(matchScore(q, t.name) * 1.5, ...(t.words ?? '').split(' ').map((w) => matchScore(q, w)), matchScore(q, t.desc) * 0.5) })).filter((x) => x.s >= 12).sort((a, b) => b.s - a.s).map((x) => x.t)

function Row({ t, on }: { t: ToolMeta; on?: boolean }) {
  const fav = useApp((s) => s.settings!.favorites.includes(t.id))
  return <li data-id={t.id} className={cx('toolrow', on && 'on')}><button type="button" onClick={() => openTool(t.id)}><span className="badge"><ToolIcon name={t.icon} size={20} /></span><strong>{t.name}</strong><span className="d">{t.desc}</span></button><IconBtn icon={Star} size={15} label={fav ? '즐겨찾기에서 빼기' : '즐겨찾기에 넣기'} on={fav} onClick={() => toggleFavorite(t.id)} /></li>
}
export function Home() {
  const q = useApp((s) => s.homeQuery)
  const { recents, hotkeys } = useApp((s) => s.settings!)
  const [at, setAt] = useState(0)
  const input = useRef<HTMLInputElement>(null)
  const hits = useMemo(() => (q.trim() ? searchTools(q) : null), [q])
  const recent = recents.map(toolById).filter((t) => !!t).slice(0, 6)
  const set = (v: string) => { useApp.setState({ homeQuery: v }); setAt(0) }
  const key = (e: KeyboardEvent) => {
    if (!hits || e.nativeEvent.isComposing) return
    if (e.key === 'ArrowDown') { e.preventDefault(); setAt((i) => Math.min(i + 1, hits.length - 1)) }
    if (e.key === 'ArrowUp') { e.preventDefault(); setAt((i) => Math.max(i - 1, 0)) }
    if (e.key === 'Enter' && hits[at]) { openTool(hits[at].id); set('') }
    if (e.key === 'Escape') set('')
  }
  return (
    <div className="home view fade">
      <header className="mat">
        <h1>무엇을 뚝딱 해 볼까요?</h1>
        <div className="mat-search"><Search size={20} aria-hidden /><input id="home-search" ref={input} autoFocus value={q} onChange={(e) => set(e.target.value)} onKeyDown={key} placeholder="하고 싶은 일을 적어 보세요. ㅋㅊ처럼 초성도 돼요" aria-label="도구 찾기" spellCheck={false} />{q && <IconBtn icon={X} label="지우기" onClick={() => { set(''); input.current?.focus() }} />}</div>
        <p className="mat-tip">파일을 이 창에 끌어다 놓으면 할 수 있는 일을 보여 드려요. <button type="button" onClick={() => void attempt(async () => { const p = await api.files.pick({ multi: true }); if (p.length) useApp.setState({ dropped: p }) })}>파일 고르기</button></p>
        <div className="mat-ruler" />
      </header>
      <div className="catalog">
        {hits ? (hits.length ? <ul className="catalog-grid">{hits.map((t, i) => <Row key={t.id} t={t} on={i === at} />)}</ul> : <Empty icon={Search} title={`'${q}'에 맞는 도구가 없어요`}>다른 낱말로 찾아보세요. 예: 용량 줄이기, 와이파이, 월급</Empty>) : <>
          {recent.length > 0 && <section><h2>최근에 쓴 도구</h2><ul className="catalog-grid">{recent.map((t) => <Row key={t.id} t={t} />)}</ul></section>}
          {CATS.map((c) => <section key={c.id} id={`cat-${c.id}`}><h2>{c.name}</h2><ul className="catalog-grid">{TOOLS.filter((t) => t.cat === c.id).map((t) => <Row key={t.id} t={t} />)}</ul></section>)}
          {hotkeys.launcher && <p className="muted small row"><Kbd keys={hotkeys.launcher} /> 를 누르면 어느 화면에서든 실행기가 떠요.</p>}
        </>}
      </div>
    </div>
  )
}
