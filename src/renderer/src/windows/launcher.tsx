import { AppWindow, Calculator, ClipboardList, CornerDownLeft, Globe, Power, Search, TextQuote } from 'lucide-react'
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { createRoot } from 'react-dom/client'
import { evaluate, formatValue } from '@shared/lib/calc'
import { matchScore } from '@shared/lib/hangul'
import { TOOLS, type HotkeyId } from '@shared/tools'
import type { AppEntry, ClipItem, Snippet } from '@shared/types'
import { ToolIcon } from '../kit/icon'
import { api, on } from '../lib/bridge'
import { applyTheme } from '../lib/theme'
import '../base.css'
import './launcher.css'

interface Item { key: string; title: string; sub: string; icon: ReactNode; score: number; run: () => Promise<unknown>; hint?: string }
const I = { size: 18, strokeWidth: 1.75 }
const COMMANDS: { id: HotkeyId; name: string; words: string }[] = [
  { id: 'capture', name: '영역 캡처하기', words: '캡처 스크린샷 screenshot' }, { id: 'captureFull', name: '전체 화면 캡처하기', words: '전체 캡처' }, { id: 'ocr', name: '화면 글자 추출하기', words: '글자 추출 ocr' },
  { id: 'picker', name: '화면 색 뽑기', words: '색 컬러 color' }, { id: 'note', name: '새 메모 붙이기', words: '메모 스티커 memo' },
]
function calcOf(q: string) {
  if (!/\d/.test(q) || /^\d[\d,.]*$/.test(q.trim())) return null
  try { return formatValue(evaluate(q)) } catch { return null }
}
function Launcher() {
  const [q, setQ] = useState('')
  const [at, setAt] = useState(0)
  const [apps, setApps] = useState<AppEntry[]>([])
  const [snips, setSnips] = useState<Snippet[]>([])
  const [clips, setClips] = useState<ClipItem[]>([])
  const [recents, setRecents] = useState<string[]>([])
  const [err, setErr] = useState('')
  const input = useRef<HTMLInputElement>(null)
  const list = useRef<HTMLUListElement>(null)
  const refresh = () => {
    void api.app.settings().then((s) => { applyTheme(s.theme); setRecents(s.recents) })
    void api.snippet.list().then(setSnips)
    void api.clip.list('', 60).then(setClips)
    void api.apps.list().then(setApps, () => {})
  }
  useEffect(() => {
    refresh()
    const a = on('launcher', () => { setQ(''); setAt(0); setErr(''); refresh(); input.current?.focus() })
    const b = on('settings', (s) => applyTheme(s.theme))
    return () => { a(); b() }
  }, [])

  const items = useMemo((): Item[] => {
    const hide = () => api.app.hideSelf()
    const tool = (t: (typeof TOOLS)[number], score: number): Item => ({ key: `t-${t.id}`, title: t.name, sub: t.desc, icon: <ToolIcon name={t.icon} />, score, run: () => api.app.open(t.id) })
    if (!q.trim()) {
      const ids = [...new Set([...recents, 'capture', 'image', 'pdf', 'calc', 'notes', 'timer'])].slice(0, 7)
      return ids.map((id) => TOOLS.find((t) => t.id === id)).filter((t) => !!t).map((t) => tool(t, 0))
    }
    const out: Item[] = []
    const c = calcOf(q)
    if (c) out.push({ key: 'calc', title: c, sub: 'Enter를 누르면 답을 복사해요', icon: <Calculator {...I} />, score: 500, run: async () => { await api.files.copyText(c.replace(/,(?=\d{3})/g, '')); await hide() } })
    for (const t of TOOLS) { const s = Math.max(matchScore(q, t.name) * 1.4, ...(t.words ?? '').split(' ').map((w) => matchScore(q, w) * 0.9)); if (s >= 14) out.push(tool(t, s + (recents.includes(t.id) ? 6 : 0))) }
    for (const x of COMMANDS) { const s = Math.max(matchScore(q, x.name) * 1.3, ...x.words.split(' ').map((w) => matchScore(q, w))); if (s >= 14) out.push({ key: `c-${x.id}`, title: x.name, sub: '바로 실행', icon: <CornerDownLeft {...I} />, score: s + 4, run: async () => { await hide(); await new Promise((r) => setTimeout(r, 150)); await api.app.run(x.id) } }) }
    for (const a of apps) { const s = matchScore(q, a.name) * 1.25; if (s >= 20) out.push({ key: `a-${a.target}`, title: a.name, sub: '프로그램', icon: <AppWindow {...I} />, score: s, run: async () => { await hide(); await api.apps.launch(a) } }) }
    for (const x of snips) { const s = matchScore(q, x.name) * 1.3; if (s >= 20) out.push({ key: `s-${x.id}`, title: x.name, sub: x.body.replace(/\s+/g, ' ').slice(0, 80), icon: <TextQuote {...I} />, score: s + 3, hint: '붙여넣기', run: () => api.snippet.paste(x.id) }) }
    if (q.trim().length >= 2) for (const x of clips.filter((c) => c.kind === 'text' && c.text.toLowerCase().includes(q.trim().toLowerCase())).slice(0, 4)) out.push({ key: `p-${x.id}`, title: x.text.replace(/\s+/g, ' ').slice(0, 90), sub: '클립보드 기록', icon: <ClipboardList {...I} />, score: 12, hint: '붙여넣기', run: () => api.clip.paste(x.id) })
    for (const [name, action, words] of [['PC 잠그기', 'lock', '잠금 lock'], ['절전 모드로', 'sleep', '절전 잠자기 sleep']] as const) { const s = Math.max(matchScore(q, name), ...words.split(' ').map((w) => matchScore(q, w))); if (s >= 40) out.push({ key: action, title: name, sub: '3초 뒤 실행', icon: <Power {...I} />, score: s, run: async () => { await api.system.planPower({ action, at: Date.now() + 3000 }); await hide() } }) }
    out.sort((a, b) => b.score - a.score)
    const url = /^(https?:\/\/)?[\w-]+(\.[\w-]+)+(\/\S*)?$/i.test(q.trim()) && !c
    out.splice(url ? 0 : Math.min(out.length, 7), 0, url
      ? { key: 'url', title: q.trim(), sub: '브라우저에서 열기', icon: <Globe {...I} />, score: 0, run: async () => { await api.net.openUrl(/^https?:/i.test(q.trim()) ? q.trim() : `https://${q.trim()}`); await hide() } }
      : { key: 'web', title: `'${q.trim()}' 검색`, sub: '네이버에서 찾기', icon: <Globe {...I} />, score: 0, run: async () => { await api.net.openUrl(`https://search.naver.com/search.naver?query=${encodeURIComponent(q.trim())}`); await hide() } })
    return out.slice(0, 8)
  }, [q, apps, snips, clips, recents])
  useEffect(() => { list.current?.children[at]?.scrollIntoView({ block: 'nearest' }) }, [at])
  const run = (i?: Item) => { if (i) void i.run().catch((e: Error) => setErr(e.message)) }
  return (
    <div className="lc">
      <label className="lc-top"><Search size={20} /><input ref={input} autoFocus value={q} spellCheck={false} placeholder="도구, 프로그램, 계산식, 상용구" onChange={(e) => { setQ(e.target.value); setAt(0); setErr('') }} onKeyDown={(e) => {
        if (e.key === 'Escape') return void (q ? setQ('') : api.app.hideSelf())
        if (e.nativeEvent.isComposing) return
        if (e.key === 'ArrowDown') { e.preventDefault(); setAt((i) => (i + 1) % items.length) }
        if (e.key === 'ArrowUp') { e.preventDefault(); setAt((i) => (i + items.length - 1) % items.length) }
        if (e.key === 'Enter') { e.preventDefault(); run(items[at]) }
      }} /></label>
      {err && <p className="lc-err">{err}</p>}
      <ul ref={list} role="listbox">{items.map((x, i) => <li key={x.key} role="option" aria-selected={i === at} onMouseMove={() => i !== at && setAt(i)} onClick={() => run(x)}><span className="lc-ic">{x.icon}</span><span className="lc-t"><b className="clip">{x.title}</b><small className="clip">{x.sub}</small></span>{i === at && <span className="lc-h">{x.hint ?? (x.key === 'calc' ? '복사' : '열기')} ↵</span>}</li>)}</ul>
    </div>
  )
}
createRoot(document.getElementById('root')!).render(<Launcher />)
