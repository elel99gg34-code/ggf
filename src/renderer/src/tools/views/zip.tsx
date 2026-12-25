import { FileArchive, Folder, Lock } from 'lucide-react'
import { useEffect, useState } from 'react'
import { baseName, bytes, num } from '@shared/lib/format'
import type { FileInfo, ZipEntry } from '@shared/types'
import { Bench, Button, Done, Drop, FileRow, Group, Panel, Progress, Seg } from '../../kit'
import { api } from '../../lib/bridge'
import { useJob, usePayload } from '../../lib/hooks'
import { attempt } from '../../lib/store'

type Enc = 'auto' | 'cp949' | 'utf8'
export default function Zip() {
  const [zip, setZip] = useState('')
  const [enc, setEnc] = useState<Enc>('auto')
  const [list, setList] = useState<ZipEntry[]>([])
  const [files, setFiles] = useState<FileInfo[]>([])
  const [done, setDone] = useState<{ title: string; path: string; note?: string } | null>(null)
  const job = useJob()
  const take = (paths: string[]) => attempt(async () => {
    setDone(null)
    if (paths.length === 1 && /\.zip$/i.test(paths[0]) && !files.length) { setZip(paths[0]); setEnc('auto'); return }
    const got = await api.files.info(paths)
    setZip('')
    setFiles((l) => [...l, ...got.filter((g) => !l.some((x) => x.path === g.path))])
  })
  usePayload((p) => { if (p.paths) { setFiles([]); void take(p.paths) } })
  useEffect(() => { if (zip) void attempt(api.files.zipList(zip, enc)).then((r) => { if (r) setList(r); else setZip('') }) }, [zip, enc])
  const reset = () => { setZip(''); setFiles([]); setList([]) }
  const locked = list.some((e) => e.encrypted)
  const total = list.reduce((n, e) => n + e.size, 0)
  if (zip) return (
    <Bench side={<><Group label="ZIP 파일"><div className="pathchip"><span className="clip" title={zip}>{baseName(zip)}</span><button type="button" className="chip" onClick={reset}>닫기</button></div></Group><Group label="파일 이름의 글자" hint="이름이 깨져 보이면 바꿔 보세요. 대부분은 알아서 맞아요."><Seg wide label="파일 이름의 글자" value={enc} onChange={setEnc} options={[{ value: 'auto', label: '알아서' }, { value: 'cp949', label: '한글 윈도우' }, { value: 'utf8', label: 'UTF-8' }]} /></Group><p className="muted small tnum">{num(list.filter((e) => !e.dir).length)}개, 풀면 {bytes(total)}</p></>}
      foot={<Button kind="primary" wide busy={job.running} disabled={!list.length || locked} onClick={() => void job.run((id) => api.files.unzip(id, zip, enc)).then((r) => { if (r) { setDone({ title: `${num(r.count)}개를 풀었어요`, path: r.dir }); reset() } })}>여기에 풀기</Button>}>
      {job.progress && <Progress p={job.progress} onCancel={job.cancel} label="푸는 중" />}{locked && <p className="note warn"><Lock size={15} />비밀번호가 걸린 ZIP은 아직 풀 수 없어요</p>}
      <Panel flush className="fill" title="들어 있는 것"><ul className="ziplist">{list.slice(0, 2000).map((e, i) => <li key={i}>{e.dir ? <Folder size={15} /> : <span className="ph" />}<span className="clip" title={e.name}>{e.name}</span><small>{e.dir ? '' : bytes(e.size)}</small></li>)}{list.length > 2000 && <li className="muted">그리고 {num(list.length - 2000)}개 더</li>}</ul></Panel>
    </Bench>
  )
  return (
    <div className="stack h100">
      {done && <Done title={done.title} path={done.path} onClose={() => setDone(null)}>{done.note && <small>{done.note}</small>}</Done>}
      {files.length ? <Bench side={<><Group label="ZIP으로 묶기"><p className="muted small">원본과 같은 폴더에 만들어요. 한글 이름은 어디서 풀어도 깨지지 않게 적어요.</p></Group><Drop compact onPaths={(p) => void take(p)} title="더 담기" /></>} foot={<Button kind="primary" wide icon={FileArchive} busy={job.running} onClick={() => void job.run((id) => api.files.zip(id, files.map((f) => f.path))).then((r) => { if (r) { setDone({ title: `${num(r.count)}개를 묶었어요`, path: r.path, note: `${bytes(r.original)} → ${bytes(r.size)}` }); reset() } })}>{num(files.length)}개 묶기</Button>}>
        {job.progress && <Progress p={job.progress} onCancel={job.cancel} label="묶는 중" />}
        <ul className="list fill">{files.map((f) => <FileRow key={f.path} path={f.path} sub={f.dir ? '폴더' : bytes(f.size)} onRemove={() => setFiles((l) => l.filter((x) => x.path !== f.path))} />)}</ul></Bench>
        : <Drop onPaths={(p) => void take(p)} icon={FileArchive} title="ZIP을 놓으면 풀고, 다른 파일을 놓으면 묶어요" hint="맥이나 옛날 프로그램으로 만든 ZIP의 한글 이름도 바로잡아요" />}
    </div>
  )
}
