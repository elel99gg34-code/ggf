import { CircleCheck, CircleX, Fingerprint } from 'lucide-react'
import { useState } from 'react'
import { baseName, bytes, num } from '@shared/lib/format'
import { Bench, Button, CopyBtn, cx, Drop, Field, Group, Input, Panel, Progress, Tick } from '../../kit'
import { api } from '../../lib/bridge'
import { useJob, usePayload, useSaved } from '../../lib/hooks'

const ALGOS: [string, string][] = [['sha256', 'SHA-256'], ['sha1', 'SHA-1'], ['md5', 'MD5'], ['sha512', 'SHA-512']]
export default function HashTool() {
  const [algos, setAlgos] = useSaved('hash.algos', ['sha256', 'md5'])
  const [rows, setRows] = useState<{ path: string; size: number; values: Record<string, string> }[]>([])
  const [want, setWant] = useState('')
  const [paths, setPaths] = useState<string[]>([])
  const job = useJob()
  const run = async (p: string[], a = algos) => { const files = (await api.files.expand(p)).map((f) => f.path); setPaths(files); if (!files.length) return; const r = await job.run((id) => api.files.hashes(id, files, a)); if (r) setRows(r) }
  usePayload((p) => { if (p.paths) void run(p.paths) })
  const clean = want.trim().toLowerCase().split(/\s+/).find((x) => /^[0-9a-f]{32,128}$/.test(x)) ?? ''
  const hit = clean && rows.find((r) => Object.values(r.values).includes(clean))
  const need = { 32: 'md5', 40: 'sha1', 64: 'sha256', 128: 'sha512' }[clean.length]
  const missing = clean && need && rows.length > 0 && !rows[0].values[need]
  return (
    <Bench side={<><Group label="구할 값"><div className="stack tight">{ALGOS.map(([id, n]) => <Tick key={id} on={algos.includes(id)} onChange={(on) => { const next = on ? [...algos, id] : algos.filter((x) => x !== id); if (!next.length) return; setAlgos(next); if (paths.length) void run(paths, next) }} label={n} />)}</div></Group>
      <Field label="맞춰 볼 값" hint="내려받은 곳에 적힌 해시값을 붙여 넣으세요"><Input mono value={want} onChange={(e) => setWant(e.target.value)} placeholder="e3b0c442…" /></Field>
      {want && !clean && <p className="note warn">해시값 모양이 아니에요</p>}
      {rows.length > 0 && clean && (missing ? <Button onClick={() => { const next = [...algos, need!]; setAlgos(next); void run(paths, next) }}>{ALGOS.find((a) => a[0] === need)![1]} 값도 구해서 맞춰 보기</Button> : hit ? <p className="done"><CircleCheck size={18} /><span><strong>똑같아요</strong><br /><small className="clip">{baseName(hit.path)}</small></span></p> : <p className="note bad" role="alert"><CircleX size={18} />다른 파일이에요. 덜 받았거나 바뀐 파일일 수 있어요.</p>)}
    </>}>
      {job.progress && <Progress p={job.progress} onCancel={job.cancel} label="읽는 중" />}
      {rows.length ? <>{rows.map((r) => <Panel key={r.path} title={<span className="clip" title={r.path}>{baseName(r.path)}</span>} actions={<span className="muted small tnum">{bytes(r.size)}</span>} flush><div className="out">{ALGOS.filter(([id]) => r.values[id]).map(([id, n]) => <div className={cx('outrow', clean === r.values[id] && 'hit')} key={id}><span>{n}</span><strong className="mono sel small">{r.values[id]}</strong><CopyBtn text={r.values[id]} /></div>)}</div></Panel>)}
        <div className="row"><Drop compact onPaths={(p) => void run(p)} title="다른 파일 보기" />{rows.length > 1 && <CopyBtn label={`${num(rows.length)}개 모두 복사`} text={rows.map((r) => `${r.values[algos[0]]}  ${baseName(r.path)}`).join('\n')} />}</div></>
        : !job.running && <Drop onPaths={(p) => void run(p)} icon={Fingerprint} title="확인할 파일을 놓으세요" hint="큰 파일도 괜찮아요. 파일은 읽기만 해요" />}
    </Bench>
  )
}
