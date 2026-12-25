import { Brush, Search } from 'lucide-react'
import { useState } from 'react'
import { bytes, num } from '@shared/lib/format'
import type { CleanTarget } from '@shared/types'
import { Button, confirm, cx, Done, Empty, Progress } from '../../kit'
import { api } from '../../lib/bridge'
import { useJob } from '../../lib/hooks'

export default function Cleaner() {
  const [list, setList] = useState<CleanTarget[] | null>(null)
  const [sel, setSel] = useState<Set<string>>(new Set())
  const [done, setDone] = useState<{ size: number; files: number; kept: number } | null>(null)
  const job = useJob()
  const scan = async () => { const r = await job.run((id) => api.files.cleanScan(id)); if (r) { setList(r); setSel(new Set(r.filter((t) => t.id !== 'recycle').map((t) => t.id))) } }
  const sum = (list ?? []).filter((t) => sel.has(t.id)).reduce((n, t) => n + t.size, 0)
  const go = async () => {
    if (!(await confirm(`${bytes(sum)}를 지울까요?`, { body: `되돌릴 수 없어요.${sel.has('recycle') ? '\n휴지통도 비워요. 필요한 파일이 없는지 먼저 살펴보세요.' : ''}`, ok: '지우기', danger: true }))) return
    const r = await job.run((id) => api.files.clean(id, [...sel]))
    if (r) { setDone(r); await scan() }
  }
  const max = Math.max(1, ...(list ?? []).map((t) => t.size))
  return (
    <div className="narrow wide stack">
      {done && <Done title={`${bytes(done.size)}를 비웠어요`} onClose={() => setDone(null)}><small>파일 {num(done.files)}개{done.kept > 0 && `. ${num(done.kept)}개는 쓰는 중이라 남겨 뒀어요`}</small></Done>}
      {job.progress && <Progress p={job.progress} onCancel={job.cancel} label="살펴보는 중" />}
      {!list ? !job.running && <Empty icon={Brush} title="지워도 되는 파일만 골라 드려요"><p>임시 폴더, 오류 기록, 브라우저 캐시, 휴지통을 살펴봐요.<br />문서나 사진, 레지스트리는 건드리지 않아요.</p><Button kind="primary" icon={Search} onClick={() => void scan()}>살펴보기</Button></Empty>
        : !list.length ? <Empty icon={Brush} title="비울 것이 없어요">이미 깨끗해요</Empty>
        : <><ul className="list">{list.map((t) => <li key={t.id}><label className="cleanrow"><input type="checkbox" className="checkbox" checked={sel.has(t.id)} onChange={() => setSel((s) => { const n = new Set(s); if (!n.delete(t.id)) n.add(t.id); return n })} /><span className="grow"><b>{t.name}</b><small>{t.desc}{t.note && ` · ${t.note}`}</small><i className={cx('bar', !sel.has(t.id) && 'off')} style={{ width: `${Math.max(1, (t.size / max) * 100)}%` }} /></span><span className="r tnum"><b>{bytes(t.size)}</b><small>{num(t.files)}개</small></span></label></li>)}</ul>
          <div className="row between"><Button kind="ghost" disabled={job.running} onClick={() => void scan()}>다시 살펴보기</Button><Button kind="primary" icon={Brush} disabled={!sel.size || job.running} onClick={() => void go()}>{bytes(sum)} 비우기</Button></div></>}
    </div>
  )
}
