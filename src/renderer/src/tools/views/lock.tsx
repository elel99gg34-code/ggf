import { Eye, EyeOff, FileLock2, KeyRound, LockOpen } from 'lucide-react'
import { useState } from 'react'
import { bytes, dirName, num } from '@shared/lib/format'
import { strength } from '@shared/lib/random'
import type { FileInfo } from '@shared/types'
import { Bench, Button, confirm, Done, Drop, Field, FileRow, IconBtn, Input, Progress, Tick } from '../../kit'
import { api } from '../../lib/bridge'
import { useJob, usePayload } from '../../lib/hooks'
import { attempt, toast } from '../../lib/store'

export default function LockTool() {
  const [files, setFiles] = useState<FileInfo[]>([])
  const [pw, setPw] = useState('')
  const [again, setAgain] = useState('')
  const [see, setSee] = useState(false)
  const [trash, setTrash] = useState(false)
  const [done, setDone] = useState<{ title: string; path: string } | null>(null)
  const job = useJob()
  const take = (p: string[]) => attempt(async () => { setDone(null); const got = await api.files.expand(p, undefined, true); setFiles((l) => { const all = [...l, ...got.filter((g) => !l.some((x) => x.path === g.path))]; const open = all.some((f) => /\.ttuk$/i.test(f.name)); if (open && all.some((f) => !/\.ttuk$/i.test(f.name))) { toast('잠근 파일과 안 잠근 파일은 따로 담아 주세요', 'bad'); return l } return all }) })
  usePayload((p) => { if (p.paths) void take(p.paths) })
  const open = files.length > 0 && files.every((f) => /\.ttuk$/i.test(f.name))
  const s = strength(pw)
  const ok = !!pw && (open || pw === again)
  const go = async () => {
    if (!open && s.level < 2 && !(await confirm('약한 비밀번호예요. 그래도 잠글까요?', { body: `마구잡이로 맞히는 데 ${s.crack}예요. 길이를 늘리면 훨씬 안전해요.`, ok: '그래도 잠그기' }))) return
    const paths = files.map((f) => f.path)
    const out = await job.run((id) => (open ? api.files.unlock(id, paths, pw) : api.files.lock(id, paths, pw)))
    if (!out?.length) return
    if (trash) { const r = await attempt(api.files.trash(paths)); if (r?.failed.length) toast(`원본 ${num(r.failed.length)}개는 휴지통으로 보내지 못했어요`, 'bad') }
    setDone({ title: open ? `${num(out.length)}개를 풀었어요` : `${num(out.length)}개를 잠갔어요`, path: out.length === 1 ? out[0] : dirName(out[0]) })
    setFiles([]); setPw(''); setAgain('')
  }
  return (
    <Bench side={files.length ? <><Field label="비밀번호"><div className="row"><Input autoFocus mono type={see ? 'text' : 'password'} value={pw} onChange={(e) => setPw(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && ok) void go() }} /><IconBtn icon={see ? EyeOff : Eye} label={see ? '가리기' : '보기'} onClick={() => setSee(!see)} /></div></Field>
      {!open && <><Field label="한 번 더" error={again && pw !== again ? '비밀번호가 서로 달라요' : undefined}><Input mono type={see ? 'text' : 'password'} value={again} onChange={(e) => setAgain(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && ok) void go() }} /></Field>{pw && <p className="small muted">강도: <b>{s.label}</b></p>}<p className="note warn">비밀번호를 잊으면 아무도 풀 수 없어요. 뚝딱도 되찾아 줄 방법이 없어요.</p></>}
      <Tick on={trash} onChange={setTrash} label={open ? '풀고 나서 잠긴 파일은 휴지통으로' : '잠그고 나서 원본은 휴지통으로'} />{!open && trash && <p className="muted small">휴지통을 비워야 원본이 사라져요.</p>}</> : undefined}
      foot={<Button kind="primary" wide icon={open ? LockOpen : FileLock2} busy={job.running} disabled={!ok} onClick={() => void go()}>{open ? `${num(files.length)}개 풀기` : `${num(files.length)}개 잠그기`}</Button>}>
      {done && <Done title={done.title} path={done.path} onClose={() => setDone(null)} />}
      {job.progress && <Progress p={job.progress} onCancel={job.cancel} label={open ? '푸는 중' : '잠그는 중'} />}
      {files.length ? <><ul className="list fill">{files.map((f) => <FileRow key={f.path} path={f.path} size={f.size} onRemove={() => setFiles((l) => l.filter((x) => x.path !== f.path))} />)}</ul><Drop compact onPaths={(p) => void take(p)} title="더 담기" hint={bytes(files.reduce((n, f) => n + f.size, 0))} /></>
        : <Drop onPaths={(p) => void take(p)} icon={KeyRound} title="잠그거나 풀 파일을 놓으세요" hint=".ttuk 파일을 놓으면 풀어요. AES-256으로 암호화하고 원본은 그대로 둬요" />}
    </Bench>
  )
}
