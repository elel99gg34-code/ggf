import { ArrowRight, FolderTree } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { baseName, bytes, num } from '@shared/lib/format'
import type { MovePlan } from '@shared/types'
import { Bench, Button, Done, Drop, Empty, Group, Panel, Seg, Tick } from '../../kit'
import { api } from '../../lib/bridge'
import { usePayload, useSaved } from '../../lib/hooks'
import { attempt, toast } from '../../lib/store'

export default function Organize() {
  const [dir, setDir] = useState('')
  const [by, setBy] = useSaved<'type' | 'month' | 'ext'>('organize.by', 'type')
  const [plan, setPlan] = useState<MovePlan[]>([])
  const [off, setOff] = useState<Set<string>>(new Set())
  const [busy, setBusy] = useState(false)
  const [done, setDone] = useState<{ count: number; undo?: string } | null>(null)
  const pick = (p: string) => attempt(async () => { const [i] = await api.files.info([p]); if (!i?.dir) return toast('폴더를 골라 주세요', 'bad'); setDone(null); setDir(p) })
  usePayload((p) => { if (p.paths?.[0]) void pick(p.paths[0]) })
  useEffect(() => { if (dir) void attempt(api.files.organizePlan(dir, by)).then((r) => { setPlan(r ?? []); setOff(new Set()) }) }, [dir, by, done])
  const groups = useMemo(() => { const m = new Map<string, MovePlan[]>(); for (const p of plan) m.set(p.group, [...(m.get(p.group) ?? []), p]); return [...m].sort((a, b) => (by === 'month' ? (a[0] < b[0] ? 1 : -1) : b[1].length - a[1].length)) }, [plan, by])
  const chosen = plan.filter((p) => !off.has(p.group))
  const go = () => attempt(async () => {
    setBusy(true)
    try { const r = await api.files.organize(chosen); const last = (await api.files.undoList())[0]; setDone({ count: r.done, undo: last?.id }); if (r.failed.length) toast(`${num(r.failed.length)}개는 쓰는 중이라 옮기지 못했어요`, 'bad') } finally { setBusy(false) }
  })
  if (!dir) return <Drop dir multi={false} onPaths={(p) => void pick(p[0])} icon={FolderTree} title="정리할 폴더를 놓으세요" hint="다운로드 폴더처럼 파일이 뒤섞인 곳에 좋아요. 먼저 어떻게 나뉘는지 보여 드려요" />
  return (
    <Bench side={<><Group label="정리할 폴더"><div className="pathchip"><span className="clip" title={dir}>{dir}</span><button type="button" className="chip" onClick={() => void attempt(async () => { const [p] = await api.files.pick({ dir: true }); if (p) await pick(p) })}>바꾸기</button></div></Group>
      <Group label="나누는 기준"><Seg wide label="나누는 기준" value={by} onChange={setBy} options={[{ value: 'type', label: '종류' }, { value: 'month', label: '달' }, { value: 'ext', label: '확장자' }]} /></Group>
      <p className="muted small">안에 있는 폴더는 그대로 두고 파일만 옮겨요. 같은 이름이 있으면 번호를 붙여요. 옮긴 뒤에도 되돌릴 수 있어요.</p></>} foot={<Button kind="primary" wide busy={busy} disabled={!chosen.length} onClick={() => void go()}>{num(chosen.length)}개 옮기기</Button>}>
      {done && <Done title={`${num(done.count)}개를 나눠 담았어요`} path={dir}>{done.undo && <div><Button small onClick={() => void attempt(async () => { const r = await api.files.undo(done.undo!); toast(`${num(r.done)}개를 제자리로 돌려놨어요`); setDone(null) })}>되돌리기</Button></div>}</Done>}
      {groups.length ? <div className="orggrid">{groups.map(([g, l]) => <Panel key={g} title={<Tick on={!off.has(g)} onChange={(v) => setOff((s) => { const n = new Set(s); if (v) n.delete(g); else n.add(g); return n })} label={<><ArrowRight size={14} /> {g}</>} />} actions={<span className="muted small tnum">{num(l.length)}개, {bytes(l.reduce((n, x) => n + x.size, 0))}</span>}><ul className="orgfiles">{l.slice(0, 6).map((p) => <li key={p.from} className="clip" title={baseName(p.from)}>{baseName(p.from)}</li>)}{l.length > 6 && <li className="muted">그리고 {num(l.length - 6)}개 더</li>}</ul></Panel>)}</div>
        : !done && <Empty icon={FolderTree} title="나눌 파일이 없어요">이 폴더에 바로 놓인 파일이 없네요</Empty>}
    </Bench>
  )
}
