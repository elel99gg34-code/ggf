import { ChevronRight, FolderOpen, Trash2 } from 'lucide-react'
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { baseName, bytes, dirName, num } from '@shared/lib/format'
import type { DiskNode, DiskReport, DriveInfo } from '@shared/types'
import { Button, confirm, cx, Drop, IconBtn, Panel, Progress, Seg } from '../../kit'
import { api } from '../../lib/bridge'
import { useJob, usePayload } from '../../lib/hooks'
import { attempt, toast } from '../../lib/store'
import { squarify } from '../parts/treemap'

function Map2({ node, onOpen, hover, setHover }: { node: DiskNode; onOpen: (n: DiskNode) => void; hover: string; setHover: (p: string) => void }) {
  const box = useRef<HTMLDivElement>(null)
  const [s, setS] = useState({ w: 0, h: 0 })
  useLayoutEffect(() => { const o = new ResizeObserver(([e]) => setS({ w: e.contentRect.width, h: e.contentRect.height })); o.observe(box.current!); return () => o.disconnect() }, [])
  const kids = useMemo(() => { const l = node.children ?? []; const top = l.slice(0, 40); const rest = l.slice(40); return rest.length ? [...top, { name: `그 밖 ${num(rest.length)}개`, size: rest.reduce((n, r) => n + r.size, 0), files: 0, dir: false, path: '' }] : top }, [node])
  const cells = useMemo(() => squarify(kids, s.w, s.h), [kids, s])
  const max = kids[0]?.size || 1
  return <div ref={box} className="treemap" onMouseLeave={() => setHover('')}>{cells.map(({ item, x, y, w, h }) => <button type="button" key={item.path || item.name} className={cx(hover === item.path && item.path && 'on', !item.dir && 'file')} disabled={!item.dir || !item.children?.length} style={{ left: x, top: y, width: Math.max(0, w - 2), height: Math.max(0, h - 2), '--t': `${Math.round(18 + 70 * Math.sqrt(item.size / max))}%` } as React.CSSProperties} title={`${item.name}\n${bytes(item.size)} (${((item.size / (node.size || 1)) * 100).toFixed(1)}%)`} onMouseEnter={() => setHover(item.path)} onFocus={() => setHover(item.path)} onClick={() => onOpen(item)}>{w > 62 && h > 34 && <><b className="clip">{item.name}</b><small>{bytes(item.size)}</small></>}</button>)}</div>
}
export default function Disk() {
  const [drives, setDrives] = useState<DriveInfo[]>([])
  const [rep, setRep] = useState<DiskReport | null>(null)
  const [trail, setTrail] = useState<DiskNode[]>([])
  const [hover, setHover] = useState('')
  const [tab, setTab] = useState<'here' | 'big' | 'ext'>('here')
  const job = useJob()
  useEffect(() => { void api.system.drives().then(setDrives) }, [])
  const scan = async (root: string) => { setRep(null); const r = await job.run((id) => api.files.disk(id, root)); if (r) { setRep(r); setTrail([r.root]); setTab('here') } }
  usePayload((p) => { if (p.paths?.[0]) void scan(p.paths[0]) })
  const cur = trail.at(-1)
  const open = (n: DiskNode) => { if (n.dir && n.children?.length) { setTrail([...trail, n]); setTab('here') } }
  const remove = async (path: string, size: number) => {
    if (!(await confirm(`'${baseName(path)}'을 휴지통으로 보낼까요?`, { body: `${bytes(size)}. 휴지통에서 되살릴 수 있어요.`, ok: '휴지통으로', danger: true }))) return
    await attempt(async () => { const r = await api.files.trash([path]); if (r.failed.length) return toast('쓰는 중이라 보내지 못했어요', 'bad'); setRep((x) => x && { ...x, big: x.big.filter((b) => b.path !== path) }); toast('휴지통으로 보냈어요') })
  }
  if (!rep || !cur) return (
    <div className="stack">{job.progress ? <Panel><Progress p={job.progress} onCancel={job.cancel} label="살펴보는 중" /></Panel> : <>
      <div className="drives">{drives.map((d) => { const used = d.total - d.free; const full = d.free / d.total < 0.1; return <button type="button" key={d.mount} onClick={() => void scan(d.mount)}><span><b>{d.label || '디스크'} {d.mount.replace('\\', '')}</b><small>{bytes(d.free)} 남음</small></span><div className={cx('tape', full && 'low')}><i style={{ width: `${(used / d.total) * 100}%` }} /></div><small className="tnum">{bytes(d.total)} 가운데 {bytes(used)} 사용{full && ', 자리가 거의 없어요'}</small></button> })}</div>
      <Drop dir multi={false} onPaths={(p) => void scan(p[0])} title="또는 폴더를 골라 보세요" hint="그 안에서 무엇이 자리를 차지하는지 보여 드려요" /></>}</div>
  )
  const kids = cur.children ?? []
  return (
    <div className="stack h100">
      <div className="row between"><nav className="crumbs" aria-label="경로">{trail.map((n, i) => <span key={n.path}>{i > 0 && <ChevronRight size={14} />}<button type="button" disabled={i === trail.length - 1} onClick={() => setTrail(trail.slice(0, i + 1))}>{i ? n.name : n.path}</button></span>)}</nav><div className="row"><b className="tnum">{bytes(cur.size)}</b><IconBtn icon={FolderOpen} label="탐색기에서 보기" onClick={() => void attempt(api.files.reveal(cur.path))} /><Button small onClick={() => setRep(null)}>다른 곳 보기</Button></div></div>
      <div className="diskgrid fill">
        <Map2 node={cur} onOpen={open} hover={hover} setHover={setHover} />
        <Panel flush title={<Seg label="목록" value={tab} onChange={setTab} options={[{ value: 'here', label: '이 폴더' }, { value: 'big', label: '큰 파일' }, { value: 'ext', label: '종류' }]} />}>
          {tab === 'here' ? <ul className="disklist">{kids.slice(0, 300).map((k) => <li key={k.path} className={cx(hover === k.path && 'on')} onMouseEnter={() => setHover(k.path)}><button type="button" disabled={!k.dir || !k.children?.length} onClick={() => open(k)}><span className="clip" title={k.path}>{k.name}</span><b>{bytes(k.size)}</b><i style={{ width: `${(k.size / (kids[0]?.size || 1)) * 100}%` }} /></button></li>)}</ul>
            : tab === 'big' ? <ul>{rep.big.map((b) => <li key={b.path} className="filerow"><div className="filerow-main"><span className="clip" title={b.path}>{baseName(b.path)}</span><small className="clip" title={dirName(b.path)}>{bytes(b.size)}, {dirName(b.path)}</small></div><IconBtn icon={FolderOpen} size={15} label="위치 보기" onClick={() => void attempt(api.files.reveal(b.path))} /><IconBtn icon={Trash2} size={15} label="휴지통으로" onClick={() => void remove(b.path, b.size)} /></li>)}</ul>
            : <table><thead><tr><th>확장자</th><th className="r">개수</th><th className="r">크기</th></tr></thead><tbody>{rep.exts.map((e) => <tr key={e.ext}><td>{e.ext || '없음'}</td><td className="r">{num(e.count)}</td><td className="r">{bytes(e.size)}</td></tr>)}</tbody></table>}
        </Panel>
      </div>
      <p className="muted small tnum">파일 {num(rep.root.files)}개를 봤어요.{rep.skipped > 0 && ` 권한이 없는 ${num(rep.skipped)}곳은 건너뛰었어요.`}</p>
    </div>
  )
}
