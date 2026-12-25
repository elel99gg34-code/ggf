import { FolderOpen, Save } from 'lucide-react'
import { useDeferredValue, useMemo, useState } from 'react'
import { dump, load as loadYaml } from 'js-yaml'
import { csvToJson, jsonError, jsonToCsv, jsonToTs, looseJson, parseCsv } from '@shared/lib/data'
import { bytes, num, stem } from '@shared/lib/format'
import { Area, Button, CopyBtn, cx, Input, Panel, Seg, Tick } from '../../kit'
import { api } from '../../lib/bridge'
import { usePayload, useSaved } from '../../lib/hooks'
import { attempt, copy, toast } from '../../lib/store'

type Out = 'pretty' | 'tree' | 'min' | 'csv' | 'yaml' | 'ts'
const sortKeys = (v: unknown): unknown => (Array.isArray(v) ? v.map(sortKeys) : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).sort(([a], [b]) => a.localeCompare(b)).map(([k, x]) => [k, sortKeys(x)])) : v)
function parse(text: string): { data?: unknown; kind?: string; error?: string; fixed?: boolean } {
  const t = text.trim()
  if (!t) return {}
  try { return { data: JSON.parse(t), kind: 'JSON' } } catch (e) {
    if (/^[[{"]/.test(t)) {
      try { return { data: looseJson(t), kind: 'JSON', fixed: true } } catch { return { error: jsonError(text, e as Error).message, kind: 'JSON' } }
    }
    const rows = parseCsv(t)
    if (rows.length > 1 && rows[0].length > 1 && rows.every((r) => Math.abs(r.length - rows[0].length) <= 1)) return { data: csvToJson(t), kind: '표(CSV)' }
    try { const y = loadYaml(t); if (y && typeof y === 'object') return { data: y, kind: 'YAML' } } catch (y) { return { error: `YAML을 읽을 수 없어요: ${(y as Error).message.split('\n')[0]}` } }
    return { error: 'JSON, CSV, YAML 가운데 무엇인지 알 수 없어요' }
  }
}
function Node({ k, v, path, depth }: { k?: string; v: unknown; path: string; depth: number }) {
  const [open, setOpen] = useState(depth < 2)
  const [more, setMore] = useState(200)
  const key = k !== undefined && <button type="button" className="jk" title={`경로 복사: ${path}`} onClick={() => void copy(path, '경로를 복사했어요')}>{k}</button>
  if (v === null || typeof v !== 'object') return <li>{key}<span className={cx('jv', v === null ? 'null' : typeof v)}>{JSON.stringify(v)}</span></li>
  const arr = Array.isArray(v)
  const list = Object.entries(v)
  return <li><button type="button" className="jt" aria-expanded={open} onClick={() => setOpen(!open)}>{open ? '▾' : '▸'}</button>{key}<span className="muted small">{arr ? `목록 ${num(list.length)}개` : `${num(list.length)}개 항목`}</span>{open && <ul>{list.slice(0, more).map(([kk, x]) => <Node key={kk} k={kk} v={x} depth={depth + 1} path={arr ? `${path}[${kk}]` : /^[A-Za-z_$][\w$]*$/.test(kk) ? `${path}.${kk}` : `${path}[${JSON.stringify(kk)}]`} />)}{list.length > more && <li><button type="button" className="chip" onClick={() => setMore(more + 1000)}>{num(list.length - more)}개 더 보기</button></li>}</ul>}</li>
}
const EXT: Record<Out, string> = { pretty: 'json', tree: 'json', min: 'json', csv: 'csv', yaml: 'yaml', ts: 'ts' }
export default function Json() {
  const [text, setText] = useState('')
  const [name, setName] = useState('데이터')
  const [out, setOut] = useSaved<Out>('json.out', 'pretty')
  const [o, setO] = useSaved('json.opt', { sort: false, tab: '2' })
  const [q, setQ] = useState('')
  const slow = useDeferredValue(text)
  const p = useMemo(() => parse(slow), [slow])
  const picked = useMemo(() => {
    if (!q.trim() || p.data === undefined) return { v: p.data }
    try {
      let v: unknown = p.data
      for (const m of q.replace(/^\$?\.?/, '.').matchAll(/\.([^.[\]]+)|\[(\d+|\*)\]|\["([^"]+)"\]/g)) {
        const k = m[1] ?? m[2] ?? m[3]
        v = k === '*' ? v : Array.isArray(v) && !/^\d+$/.test(k) ? v.map((x) => (x as Record<string, unknown>)?.[k]) : (v as Record<string, unknown>)?.[k]
      }
      return v === undefined ? { none: true } : { v }
    } catch { return { none: true } }
  }, [p, q])
  const result = useMemo(() => {
    if (picked.v === undefined) return ''
    const v = o.sort ? sortKeys(picked.v) : picked.v
    try { return out === 'min' ? JSON.stringify(v) : out === 'csv' ? jsonToCsv(v) : out === 'yaml' ? dump(v, { lineWidth: 120, noRefs: true }) : out === 'ts' ? jsonToTs(v) : JSON.stringify(v, null, o.tab === 't' ? '\t' : Number(o.tab)) } catch (e) { return `// ${(e as Error).message}` }
  }, [picked, out, o])
  const open = (path?: string) => attempt(async () => { const f = path ?? (await api.files.pick({ exts: ['json', 'csv', 'tsv', 'yml', 'yaml', 'txt'] }))[0]; if (!f) return; setText(await api.files.readText(f)); setName(stem(f)); setQ('') })
  usePayload((x) => { if (x.text) setText(x.text); else if (x.paths?.[0]) void open(x.paths[0]) })
  // 엑셀이 한글 CSV를 제대로 열려면 BOM이 있어야 한다
  const save = () => attempt(async () => { const f = await api.files.save({ name: `${name}.${EXT[out]}`, data: (out === 'csv' ? '\ufeff' : '') + result, ask: true, sub: '문서' }); if (f) toast('저장했어요', 'ok', { label: '열기', run: () => void attempt(api.files.open(f)) }) })
  return (
    <div className="stack h100">
      <div className="two-up fill plain">
        <Panel flush className="fill" title="원본" actions={<>{p.kind && !p.error && <span className="tag ok">{p.kind}{p.fixed && ' 고침'}</span>}<Button small kind="ghost" icon={FolderOpen} onClick={() => void open()}>열기</Button><Button small kind="ghost" disabled={!text} onClick={() => setText('')}>비우기</Button></>}>
          <Area mono autoFocus wrap="off" aria-label="원본" value={text} onChange={(e) => setText(e.target.value)} placeholder={'{"이름": "뚝딱"}\n\n엑셀에서 복사한 표나 YAML도 괜찮아요'} /></Panel>
        <Panel flush className="fill" title={<Seg label="바꿀 형식" value={out} onChange={setOut} options={[{ value: 'pretty', label: '정리' }, { value: 'tree', label: '나무' }, { value: 'min', label: '한 줄' }, { value: 'csv', label: 'CSV' }, { value: 'yaml', label: 'YAML' }, { value: 'ts', label: 'TS 타입' }]} />} actions={<CopyBtn text={result} />}>
          {out === 'tree' && picked.v !== undefined ? <ul className="tree mono"><Node v={picked.v} path="$" depth={0} /></ul> : <Area mono readOnly wrap="off" aria-label="결과" value={result.length > 2e6 ? result.slice(0, 2e6) + '\n… 너무 길어 여기까지만 보여요. 저장하면 전부 들어가요.' : result} />}</Panel>
      </div>
      {p.error && <p className="note bad" role="alert">{p.error}</p>}{p.fixed && <p className="note">주석, 끝 쉼표, 작은따옴표를 고쳐서 읽었어요</p>}{picked.none && <p className="note warn">그 경로에는 값이 없어요</p>}
      <div className="row between wrap"><div className="row"><Input mono className="path-in" value={q} onChange={(e) => setQ(e.target.value)} placeholder="골라 보기: items[0].name" aria-label="경로로 골라 보기" /><Tick on={o.sort} onChange={(sort) => setO({ ...o, sort })} label="이름순으로" /><Seg label="들여쓰기" value={o.tab} onChange={(tab) => setO({ ...o, tab })} options={[{ value: '2', label: '2칸' }, { value: '4', label: '4칸' }, { value: 't', label: '탭' }]} /></div><div className="row"><span className="muted small tnum">{result && `${num(result.split('\n').length)}줄, ${bytes(new Blob([result]).size)}`}</span><Button icon={Save} disabled={!result} onClick={() => void save()}>저장</Button></div></div>
    </div>
  )
}
