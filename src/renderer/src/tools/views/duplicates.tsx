import { FolderPlus, Search, X } from 'lucide-react'
import { useMemo, useState } from 'react'
import { baseName, bytes, dirName, num } from '@shared/lib/format'
import { IMAGE_EXT } from '@shared/tools'
import type { DupGroup } from '@shared/types'
import { Bench, Button, confirm, cx, Drop, Empty, Group, IconBtn, Progress, Select, Switch } from '../../kit'
import { api } from '../../lib/bridge'
import { useJob, usePayload } from '../../lib/hooks'
import { attempt, toast } from '../../lib/store'
import { FileThumb } from '../parts/thumb'

type Keep = 'old' | 'new' | 'short'
const chooseKeep = (g: DupGroup, how: Keep) => [...g.files].sort((a, b) => (how === 'old' ? a.mtime - b.mtime : how === 'new' ? b.mtime - a.mtime : a.path.length - b.path.length) || a.path.length - b.path.length)[0].path
export default function Duplicates() {
  const [roots, setRoots] = useState<string[]>([])
  const [min, setMin] = useState(1024)
  const [skipDev, setSkipDev] = useState(true)
  const [groups, setGroups] = useState<DupGroup[] | null>(null)
  const [sel, setSel] = useState<Set<string>>(new Set())
  const [shown, setShown] = useState(80)
  const job = useJob()
  const add = (p: string[]) => attempt(async () => { const dirs = (await api.files.info(p)).filter((x) => x.dir).map((x) => x.path); if (!dirs.length) return toast('폴더를 골라 주세요', 'bad'); setRoots((r) => [...new Set([...r, ...dirs])]); setGroups(null) })
  usePayload((p) => { if (p.paths) void add(p.paths) })
  const mark = (g: DupGroup[], how: Keep) => setSel(new Set(g.flatMap((x) => { const k = chooseKeep(x, how); return x.files.filter((f) => f.path !== k).map((f) => f.path) })))
  const go = async () => { const g = await job.run((id) => api.files.duplicates(id, { roots, minSize: min, skipDev })); if (g) { g.sort((a, b) => b.size * (b.files.length - 1) - a.size * (a.files.length - 1)); setGroups(g); setShown(80); mark(g, 'old') } }
  const total = useMemo(() => (groups ?? []).reduce((n, g) => n + g.files.filter((f) => sel.has(f.path)).length * g.size, 0), [groups, sel])
  const wasted = (groups ?? []).reduce((n, g) => n + g.size * (g.files.length - 1), 0)
  const trash = async () => {
    const all = groups!.filter((g) => g.files.every((f) => sel.has(f.path))).length
    if (!(await confirm(`${num(sel.size)}개를 휴지통으로 보낼까요?`, { body: `${bytes(total)}가 비워져요. 휴지통에서 되살릴 수 있어요.${all ? `\n\n주의: ${num(all)}묶음은 한 개도 남지 않아요.` : ''}`, ok: '휴지통으로', danger: true }))) return
    await job.run(async () => {
      const r = await api.files.trash([...sel])
      const failed = new Set(r.failed)
      setGroups((g) => g!.map((x) => ({ ...x, files: x.files.filter((f) => !sel.has(f.path) || failed.has(f.path)) })).filter((x) => x.files.length > 1))
      setSel(new Set())
      toast(failed.size ? `${num(r.done)}개를 보냈고, ${num(failed.size)}개는 쓰는 중이라 남았어요` : `${num(r.done)}개를 휴지통으로 보냈어요`, failed.size ? 'bad' : 'ok')
    })
  }
  const toggle = (p: string) => setSel((s) => { const n = new Set(s); if (!n.delete(p)) n.add(p); return n })
  return (
    <Bench side={<><Group label="찾을 폴더" action={<IconBtn icon={FolderPlus} label="폴더 넣기" onClick={() => void attempt(async () => { const p = await api.files.pick({ dir: true, multi: true }); if (p.length) await add(p) })} />}>{roots.length ? <ul className="stack tight">{roots.map((r) => <li key={r} className="pathchip"><span className="clip" title={r}>{r}</span><IconBtn icon={X} size={14} label="빼기" onClick={() => { setRoots(roots.filter((x) => x !== r)); setGroups(null) }} /></li>)}</ul> : <span className="muted small">아직 없어요</span>}</Group>
      <Group label="크기"><Select value={min} aria-label="크기" onChange={setMin} options={[{ value: 1, label: '모든 파일' }, { value: 1024, label: '1KB보다 큰 것' }, { value: 1048576, label: '1MB보다 큰 것' }, { value: 104857600, label: '100MB보다 큰 것' }]} /></Group>
      <Switch on={skipDev} onChange={setSkipDev} label="개발 폴더 건너뛰기" hint="node_modules, .git 등" />
      {groups && groups.length > 0 && <Group label="남길 파일" hint="나머지에 표시해 둬요. 하나씩 바꿀 수도 있어요."><div className="row wrap"><button type="button" className="chip" onClick={() => mark(groups, 'old')}>가장 오래된 것</button><button type="button" className="chip" onClick={() => mark(groups, 'new')}>가장 최근 것</button><button type="button" className="chip" onClick={() => mark(groups, 'short')}>경로가 짧은 것</button><button type="button" className="chip" onClick={() => setSel(new Set())}>표시 모두 지우기</button></div></Group>}
    </>} foot={groups?.length ? <><p className="small tnum">{num(sel.size)}개, {bytes(total)}</p><Button kind="danger" wide disabled={!sel.size || job.running} onClick={() => void trash()}>휴지통으로 보내기</Button><Button wide disabled={job.running} onClick={() => void go()}>다시 찾기</Button></> : <Button kind="primary" wide icon={Search} busy={job.running} disabled={!roots.length} onClick={() => void go()}>찾기</Button>}>
      {job.progress && <Progress p={job.progress} onCancel={job.cancel} label="파일을 견주는 중" />}
      {!roots.length ? <Drop dir onPaths={(p) => void add(p)} title="살펴볼 폴더를 놓으세요" hint="이름이 달라도 내용이 똑같으면 찾아내요" />
        : groups && !groups.length ? <Empty title="중복 파일이 없어요">깔끔하네요</Empty>
        : groups ? <><p className="muted tnum">{num(groups.length)}묶음, 겹쳐서 쓰는 공간 {bytes(wasted)}</p><div className="stack tight">{groups.slice(0, shown).map((g) => <section key={g.files[0].path} className="dup">{IMAGE_EXT.includes(baseName(g.files[0].path).split('.').pop()!.toLowerCase()) && <FileThumb path={g.files[0].path} size={56} />}<div className="grow"><header><b>{bytes(g.size)}</b><span className="muted small">같은 파일 {g.files.length}개</span></header><ul>{g.files.map((f) => <li key={f.path} className={cx(sel.has(f.path) && 'sel-del')}><label className="tick"><input type="checkbox" checked={sel.has(f.path)} onChange={() => toggle(f.path)} /><span className="clip" title={f.path}><b>{baseName(f.path)}</b> <small>{dirName(f.path)}</small></span></label><small className="tnum">{new Date(f.mtime).toLocaleDateString('ko-KR')}</small><button type="button" className="chip" onClick={() => void attempt(api.files.reveal(f.path))}>위치</button></li>)}</ul></div></section>)}{groups.length > shown && <Button onClick={() => setShown(shown + 200)}>{num(groups.length - shown)}묶음 더 보기</Button>}</div></>
        : !job.running && <Empty icon={Search} title="준비됐어요">오른쪽 아래의 찾기를 누르세요. 찾기만 하고 지우지는 않아요.</Empty>}
    </Bench>
  )
}
