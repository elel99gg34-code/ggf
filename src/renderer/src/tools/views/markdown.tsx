import DOMPurify from 'dompurify'
import { Bold, CheckSquare, Code, FileDown, FolderOpen, Heading2, Italic, Link, List, ListOrdered, Quote, Save, Strikethrough, Table, type LucideIcon } from 'lucide-react'
import { marked } from 'marked'
import { useDeferredValue, useMemo, useRef, useState } from 'react'
import { stem } from '@shared/lib/format'
import { Area, Button, IconBtn, Panel, Seg } from '../../kit'
import { api } from '../../lib/bridge'
import { usePayload, useSaved } from '../../lib/hooks'
import { attempt, copy, toast } from '../../lib/store'

const SAMPLE = `# 회의록

**일시** 오후 2시, 3층 회의실

## 정한 것
- [x] 첫 화면 문구 바꾸기
- [ ] 다음 주까지 시안 두 개

| 할 일 | 맡은 사람 | 날짜 |
| --- | --- | --- |
| 시안 | 민지 | 금요일 |
| 견적 | 준호 | 월요일 |

> 작게 만들어 먼저 써 보기로 했어요.
`
const CSS = `body{font:16px/1.75 Pretendard,'Malgun Gothic',sans-serif;color:#17221d;max-width:760px;margin:40px auto;padding:0 20px;word-break:keep-all;overflow-wrap:anywhere}h1,h2,h3{line-height:1.35;margin:1.6em 0 .6em}h1{font-size:1.9em;margin-top:0}h2{font-size:1.4em;border-bottom:1px solid #dbe3de;padding-bottom:.25em}h3{font-size:1.15em}code{font-family:Consolas,monospace;background:#eef2ef;padding:.15em .35em;border-radius:4px;font-size:.9em}pre{background:#f0f4f1;padding:14px 16px;border-radius:8px;overflow:auto}pre code{background:none;padding:0}blockquote{margin:1em 0;padding:.6em 1em;background:#f0f4f1;border-radius:8px;color:#51605a}blockquote p{margin:0}table{border-collapse:collapse;width:100%}th,td{border:1px solid #c3cfc8;padding:7px 11px;text-align:left}th{background:#f0f4f1}img{max-width:100%}a{color:#0b6a50}hr{border:0;border-top:1px solid #dbe3de}li:has(>input){list-style:none;margin-left:-1.3em}`
const render = (s: string) => DOMPurify.sanitize(marked.parse(s, { gfm: true, breaks: true, async: false }), { ADD_ATTR: ['target'] })

export default function Markdown() {
  const [text, setText] = useSaved('markdown.text', SAMPLE)
  const [path, setPath] = useSaved<string | null>('markdown.path', null)
  const [saved, setSaved] = useState(text)
  const [mode, setMode] = useSaved<'both' | 'edit' | 'view'>('markdown.mode', 'both')
  const [busy, setBusy] = useState(false)
  const area = useRef<HTMLTextAreaElement>(null)
  const view = useRef<HTMLDivElement>(null)
  const shown = useDeferredValue(text)
  const html = useMemo(() => render(shown), [shown])
  const title = path ? stem(path) : /^#\s+(.+)/m.exec(text)?.[1].trim() || '문서'
  const page = () => `<!doctype html><html lang="ko"><meta charset="utf-8"><title>${title.replace(/[<&]/g, '')}</title><style>${CSS}</style><body>${html}</body></html>`
  const open = (p?: string) => attempt(async () => { const f = p ?? (await api.files.pick({ exts: ['md', 'txt', 'markdown'] }))[0]; if (!f) return; const t = (await api.files.readText(f)).replace(/\r\n?/g, '\n'); setText(t); setSaved(t); setPath(f) })
  const save = () => attempt(async () => { const p = await api.files.save({ name: `${title}.md`, data: text, ask: true, sub: '문서' }); if (p) { setPath(p); setSaved(text); toast('저장했어요') } })
  usePayload((p) => { if (p.text) setText(p.text); else if (p.paths?.[0]) void open(p.paths[0]) })

  /** 고른 글을 감싸거나 줄 앞에 붙인다. execCommand를 써야 Ctrl+Z가 살아 있다. */
  const wrap = (before: string, after = before, sample = '글') => {
    const t = area.current!
    t.focus()
    const cut = t.value.slice(t.selectionStart, t.selectionEnd) || sample
    const at = t.selectionStart
    document.execCommand('insertText', false, before + cut + after)
    t.setSelectionRange(at + before.length, at + before.length + cut.length)
  }
  const prefix = (f: (i: number) => string) => {
    const t = area.current!
    t.focus()
    const from = t.value.lastIndexOf('\n', t.selectionStart - 1) + 1
    const end = t.value.indexOf('\n', t.selectionEnd)
    t.setSelectionRange(from, end < 0 ? t.value.length : end)
    document.execCommand('insertText', false, t.value.slice(from, end < 0 ? undefined : end).split('\n').map((l, i) => f(i) + l).join('\n'))
  }
  const bar: [LucideIcon, string, () => void][] = [
    [Heading2, '제목', () => prefix(() => '## ')], [Bold, '굵게 (Ctrl+B)', () => wrap('**')], [Italic, '기울임 (Ctrl+I)', () => wrap('*')], [Strikethrough, '취소선', () => wrap('~~')], [Link, '링크', () => wrap('[', '](https://)', '보일 글')], [Code, '코드', () => (area.current!.value.slice(area.current!.selectionStart, area.current!.selectionEnd).includes('\n') ? wrap('```\n', '\n```') : wrap('`'))],
    [List, '목록', () => prefix(() => '- ')], [ListOrdered, '번호 목록', () => prefix((i) => `${i + 1}. `)], [CheckSquare, '할 일', () => prefix(() => '- [ ] ')], [Quote, '인용', () => prefix(() => '> ')], [Table, '표', () => wrap('\n| 이름 | 값 |\n| --- | --- |\n| ', ' |  |\n', '가')],
  ]
  return (
    <div className="stack h100" onKeyDown={(e) => { if (!e.ctrlKey) return; if (e.code === 'KeyS') { e.preventDefault(); void save() } if (e.target === area.current) { if (e.code === 'KeyB') { e.preventDefault(); wrap('**') } if (e.code === 'KeyI') { e.preventDefault(); wrap('*') } } }}>
      <div className="row between wrap">
        <div className="row"><Seg label="보기" value={mode} onChange={setMode} options={[{ value: 'edit', label: '쓰기' }, { value: 'both', label: '같이 보기' }, { value: 'view', label: '보기' }]} /><span className="muted small clip">{title}{text !== saved && ' (저장 안 됨)'}</span></div>
        <div className="row"><Button small kind="ghost" icon={FolderOpen} onClick={() => void open()}>열기</Button><Button small icon={Save} onClick={() => void save()}>저장</Button>
          <Button small onClick={() => void attempt(async () => { const p = await api.files.save({ name: `${title}.html`, data: page(), ask: true, sub: '문서' }); if (p) toast('HTML로 저장했어요', 'ok', { label: '열기', run: () => void attempt(api.files.open(p)) }) })}>HTML</Button>
          <Button small kind="primary" icon={FileDown} busy={busy} onClick={() => void attempt(async () => { setBusy(true); try { const pdf = await api.app.printPdf(page()); const p = await api.files.save({ name: `${title}.pdf`, data: pdf, ask: true, sub: '문서' }); if (p) toast('PDF로 저장했어요', 'ok', { label: '열기', run: () => void attempt(api.files.open(p)) }) } finally { setBusy(false) } })}>PDF</Button></div>
      </div>
      <div className={mode === 'both' ? 'two-up fill plain' : 'fill flexcol'}>
        {mode !== 'view' && <Panel flush className="fill" title={<div className="mdbar">{bar.map(([i, l, f]) => <IconBtn key={l} icon={i} label={l} size={16} onMouseDown={(e) => e.preventDefault()} onClick={f} />)}</div>}>
          <Area ref={area} mono aria-label="마크다운" value={text} onChange={(e) => setText(e.target.value)} onScroll={(e) => { const t = e.currentTarget; const v = view.current; if (v) v.scrollTop = (t.scrollTop / Math.max(1, t.scrollHeight - t.clientHeight)) * (v.scrollHeight - v.clientHeight) }}
            onKeyDown={(e) => { if (e.key === 'Tab') { e.preventDefault(); document.execCommand('insertText', false, '  ') } if (e.key === 'Enter' && !e.nativeEvent.isComposing) { const t = e.currentTarget; const line = t.value.slice(t.value.lastIndexOf('\n', t.selectionStart - 1) + 1, t.selectionStart); const m = /^(\s*)([-*]|\d+\.)( \[[ x]\])? (.*)$/.exec(line); if (m) { e.preventDefault(); if (!m[4]) { t.setSelectionRange(t.selectionStart - line.length, t.selectionStart); document.execCommand('insertText', false, '') ; if (t.value) document.execCommand('insertText', false, '\n') } else document.execCommand('insertText', false, `\n${m[1]}${/\d/.test(m[2]) ? `${parseInt(m[2]) + 1}.` : m[2]}${m[3] ? ' [ ]' : ''} `) } } }} />
        </Panel>}
        {mode !== 'edit' && <Panel flush className="fill" title="미리보기" actions={<Button small kind="ghost" onClick={() => void copy(html, 'HTML을 복사했어요')}>HTML 복사</Button>}><div ref={view} className="md sel" onClick={(e) => { const a = (e.target as HTMLElement).closest('a'); if (a) { e.preventDefault(); void attempt(api.net.openUrl(a.href)) } }} dangerouslySetInnerHTML={{ __html: html }} /></Panel>}
      </div>
    </div>
  )
}
