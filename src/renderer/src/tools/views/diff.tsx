import { ArrowLeftRight, FolderOpen } from 'lucide-react'
import { useDeferredValue, useMemo, useState, type ReactNode } from 'react'
import { num } from '@shared/lib/format'
import { diffSeq, splitWords } from '@shared/lib/text'
import { TEXT_EXT } from '@shared/tools'
import { Area, Button, cx, Panel, Seg, Tick } from '../../kit'
import { api } from '../../lib/bridge'
import { usePayload, useSaved } from '../../lib/hooks'
import { attempt } from '../../lib/store'

interface Line { type: 'same' | 'add' | 'del' | 'gap'; a?: number; b?: number; text: string; other?: string; hidden?: number }
function build(a: string, b: string, loose: boolean): Line[] {
  const [la, lb] = [a.split('\n'), b.split('\n')]
  const key = (s: string) => (loose ? s.replace(/\s+/g, ' ').trim() : s)
  const parts = diffSeq(la.map(key), lb.map(key))
  const out: Line[] = []
  let [i, j] = [0, 0]
  for (let p = 0; p < parts.length; p++) {
    const { type, items } = parts[p]
    if (type === 'same') { for (const _ of items) out.push({ type, a: ++i, b: ++j, text: lb[j - 1] }); continue }
    const next = parts[p + 1]
    // 지운 줄과 넣은 줄이 붙어 있으면 짝을 지어 낱말까지 견준다
    if (next && next.type !== 'same' && next.type !== type) {
      const [d, n] = type === 'del' ? [items.length, next.items.length] : [next.items.length, items.length]
      const [da, db] = [la.slice(i, i + d), lb.slice(j, j + n)]
      da.forEach((t, k) => out.push({ type: 'del', a: i + k + 1, text: t, other: db[k] }))
      db.forEach((t, k) => out.push({ type: 'add', b: j + k + 1, text: t, other: da[k] }))
      i += d; j += n; p++
    } else if (type === 'del') items.forEach(() => out.push({ type, a: ++i, text: la[i - 1] }))
    else items.forEach(() => out.push({ type, b: ++j, text: lb[j - 1] }))
  }
  return out
}
function Words({ line }: { line: Line }): ReactNode {
  if (line.other === undefined || line.text.length + line.other.length > 6000) return line.text || ' '
  const add = line.type === 'add'
  const parts = add ? diffSeq(splitWords(line.other), splitWords(line.text)) : diffSeq(splitWords(line.text), splitWords(line.other))
  const same = parts.filter((p) => p.type === 'same').reduce((n, p) => n + p.items.join('').trim().length, 0)
  if (same < Math.min(line.text.length, line.other.length) * 0.25) return line.text || ' '
  return parts.filter((p) => p.type === 'same' || p.type === line.type).map((p, i) => (p.type === 'same' ? <span key={i}>{p.items.join('')}</span> : <mark key={i}>{p.items.join('')}</mark>))
}
export default function Diff() {
  const [a, setA] = useState('')
  const [b, setB] = useState('')
  const [names, setNames] = useState<[string, string]>(['처음 글', '바뀐 글'])
  const [o, setO] = useSaved('diff', { loose: false, only: true })
  const [show, setShow] = useState<'edit' | 'result'>('edit')
  const [da, db] = [useDeferredValue(a), useDeferredValue(b)]
  const lines = useMemo(() => (da || db ? build(da, db, o.loose) : []), [da, db, o.loose])
  const add = lines.filter((l) => l.type === 'add').length
  const del = lines.filter((l) => l.type === 'del').length
  const view = useMemo(() => {
    if (!o.only) return lines
    const keep = lines.map((_, i) => lines.slice(Math.max(0, i - 2), i + 3).some((l) => l.type !== 'same'))
    const out: Line[] = []
    lines.forEach((l, i) => { if (keep[i]) out.push(l); else if (out.at(-1)?.type === 'gap') out.at(-1)!.hidden!++; else out.push({ type: 'gap', text: '', hidden: 1 }) })
    return out
  }, [lines, o.only])
  const read = async (p: string) => (await api.files.readText(p)).replace(/\r\n?/g, '\n')
  const open = (side: 0 | 1, p?: string) => attempt(async () => { const path = p ?? (await api.files.pick({ exts: TEXT_EXT }))[0]; if (!path) return; (side ? setB : setA)(await read(path)); setNames((n) => (side ? [n[0], path.split(/[\\/]/).pop()!] : [path.split(/[\\/]/).pop()!, n[1]])) })
  usePayload((p) => { if (p.paths?.[0]) { void open(0, p.paths[0]); if (p.paths[1]) void open(1, p.paths[1]).then(() => setShow('result')) } else if (p.text) setA(p.text) })
  const ready = !!(a || b)
  const pane = (side: 0 | 1, v: string, set: (s: string) => void) => <Panel flush title={<span className="clip">{names[side]}</span>} actions={<Button small kind="ghost" icon={FolderOpen} onClick={() => void open(side)}>파일 열기</Button>}><Area mono aria-label={names[side]} value={v} onChange={(e) => set(e.target.value)} placeholder="붙여 넣거나 파일을 여세요" /></Panel>
  return (
    <div className="stack h100">
      <div className="row between"><Seg label="보기" value={show} onChange={setShow} options={[{ value: 'edit', label: '글 넣기' }, { value: 'result', label: ready ? `달라진 곳 ${num(add + del)}` : '달라진 곳' }]} />
        <div className="row">{show === 'result' ? <><Tick on={o.only} onChange={(only) => setO({ ...o, only })} label="달라진 곳만" /><Tick on={o.loose} onChange={(loose) => setO({ ...o, loose })} label="띄어쓰기 차이는 무시" /></> : <Button small icon={ArrowLeftRight} disabled={!ready} onClick={() => { setA(b); setB(a); setNames([names[1], names[0]]) }}>맞바꾸기</Button>}</div></div>
      {show === 'edit' ? <div className="two-up fill plain">{pane(0, a, setA)}{pane(1, b, setB)}</div>
        : <Panel flush className="fill" title={<span className="row"><span className="tag no">지운 줄 {num(del)}</span><span className="tag ok">넣은 줄 {num(add)}</span></span>}>
            {!ready || !(add + del) ? <p className="empty"><strong>{ready ? '두 글이 똑같아요' : '비교할 글을 먼저 넣으세요'}</strong></p>
              : <div className="difflines mono">{view.slice(0, 5000).map((l, i) => (l.type === 'gap' ? <button type="button" className="gap" key={i} onClick={() => setO({ ...o, only: false })}>같은 줄 {num(l.hidden!)}개</button> : <div key={i} className={cx('dl', l.type)}><i>{l.a}</i><i>{l.b}</i><b aria-label={l.type === 'add' ? '넣음' : l.type === 'del' ? '지움' : undefined}>{l.type === 'add' ? '+' : l.type === 'del' ? '−' : ''}</b><span><Words line={l} /></span></div>))}</div>}
          </Panel>}
    </div>
  )
}
