import { FileImage } from 'lucide-react'
import type { PDFDocumentProxy } from 'pdfjs-dist'
import { useEffect, useRef, useState } from 'react'
import { baseName, num, stem } from '@shared/lib/format'
import { Bench, Button, Done, Drop, Field, Group, Input, Progress, Seg } from '../../kit'
import { api } from '../../lib/bridge'
import { useJob, usePayload, useSaved } from '../../lib/hooks'
import { attempt } from '../../lib/store'
import { NeedPassword, openPdf, parsePages, renderPage, toBytes } from '../parts/pdf'

export default function PdfImage() {
  const [doc, setDoc] = useState<PDFDocumentProxy | null>(null)
  const [path, setPath] = useState('')
  const [raw, setRaw] = useState<Uint8Array | null>(null)
  const [pw, setPw] = useState('')
  const [err, setErr] = useState('')
  const [o, setO] = useSaved('pdfimage', { type: 'png' as 'png' | 'jpg', dpi: 200, join: false })
  const [range, setRange] = useState('')
  const [done, setDone] = useState<{ title: string; path: string } | null>(null)
  const [first, setFirst] = useState('')
  const stop = useRef(false)
  const job = useJob()
  const load = (p: string) => attempt(async () => { setDone(null); setErr(''); setRange(''); setPath(p); setDoc(null); setFirst(''); const b = await api.files.read(p); setRaw(b); try { setDoc(await openPdf(b)) } catch (e) { if (e instanceof NeedPassword) setErr('비밀번호가 걸린 PDF예요'); else { setPath(''); throw e } } })
  const unlock = () => attempt(async () => { try { setDoc(await openPdf(raw!, pw)); setErr('') } catch (e) { setErr((e as Error).message) } })
  usePayload((p) => { if (p.paths?.[0]) void load(p.paths[0]) })
  const pages = doc ? parsePages(range, doc.numPages) : null
  useEffect(() => { let on = true; if (doc && pages?.length) void doc.getPage(pages[0]).then((p) => renderPage(p, 900 / Math.max(p.view[2], p.view[3]))).then((c) => on && setFirst(c.toDataURL('image/jpeg', 0.85))); return () => { on = false } }, [doc, pages?.[0]])
  const go = () => job.run(async () => {
    stop.current = false
    const type = o.type === 'png' ? 'image/png' : 'image/jpeg'
    const name = stem(path)
    const list = pages!
    const sub = !o.join && list.length > 1 ? `PDF 그림/${name.slice(0, 60)}` : 'PDF 그림'
    let out = ''
    const cs: HTMLCanvasElement[] = []
    let n = 0
    for (const [i, no] of list.entries()) {
      if (stop.current) break
      job.report({ ratio: i / list.length, text: `${no}쪽` })
      const c = await renderPage(await doc!.getPage(no), o.dpi / 72)
      n++
      if (o.join) cs.push(c)
      else { out = (await api.files.save({ name: `${name}_${String(no).padStart(String(doc!.numPages).length, '0')}.${o.type}`, data: await toBytes(c, type, 0.92), sub }))!; c.width = 0 }
    }
    if (o.join && cs.length) {
      const W = Math.max(...cs.map((c) => c.width))
      const H = cs.reduce((s, c) => s + c.height, 0)
      if (H > 32000 || W * H > 2.6e8) throw new Error('이어 붙인 그림이 너무 길어요. 쪽을 줄이거나 선명도를 낮춰 주세요')
      const all = document.createElement('canvas')
      all.width = W; all.height = H
      const g = all.getContext('2d')!
      g.fillStyle = '#fff'; g.fillRect(0, 0, W, H)
      let y = 0
      for (const c of cs) { g.drawImage(c, Math.round((W - c.width) / 2), y); y += c.height }
      out = (await api.files.save({ name: `${name}.${o.type}`, data: await toBytes(all, type, 0.92), sub }))!
    }
    if (out) setDone({ title: o.join ? `${num(n)}쪽을 한 장으로 이었어요` : `${num(n)}장을 저장했어요`, path: out })
  })
  if (!path) return <Drop multi={false} exts={['pdf']} onPaths={(p) => void load(p[0])} icon={FileImage} title="PDF를 놓으세요" hint="쪽마다 PNG나 JPG로 저장해요" />
  return (
    <Bench side={<><Group label="PDF"><div className="pathchip"><span className="clip" title={path}>{baseName(path)}</span><button type="button" className="chip" onClick={() => { setPath(''); setDoc(null) }}>닫기</button></div></Group>
      {err && <Field label="비밀번호" error={err}><Input type="password" autoFocus value={pw} onChange={(e) => setPw(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && void unlock()} /></Field>}
      {doc && <><Field label={`뽑을 쪽 (모두 ${num(doc.numPages)}쪽)`} hint="비워 두면 모두" error={pages ? undefined : '1-3, 5, 8- 처럼 적어 주세요'}><Input value={range} onChange={(e) => setRange(e.target.value)} placeholder="1-3, 5, 8-" /></Field>
        <Group label="형식"><Seg wide label="형식" value={o.type} onChange={(type) => setO({ ...o, type })} options={[{ value: 'png', label: 'PNG' }, { value: 'jpg', label: 'JPG' }]} /></Group>
        <Group label="선명도" hint={{ 100: '화면으로 볼 때', 200: '글자가 또렷해요', 300: '인쇄용' }[o.dpi]}><Seg wide label="선명도" value={o.dpi} onChange={(dpi) => setO({ ...o, dpi })} options={[100, 200, 300].map((value) => ({ value, label: `${value}dpi` }))} /></Group>
        <Group label="여러 쪽일 때"><Seg wide label="여러 쪽일 때" value={o.join ? 'one' : 'each'} onChange={(v) => setO({ ...o, join: v === 'one' })} options={[{ value: 'each', label: '한 장씩' }, { value: 'one', label: '길게 한 장' }]} /></Group></>}</>}
      foot={doc ? <Button kind="primary" wide busy={job.running} disabled={!pages?.length} onClick={() => void go()}>{num(pages?.length ?? 0)}쪽 뽑기</Button> : <Button kind="primary" wide disabled={!pw} onClick={() => void unlock()}>열기</Button>}>
      {done && <Done title={done.title} path={done.path} onClose={() => setDone(null)} />}{job.progress && <Progress p={job.progress} onCancel={() => { stop.current = true }} label="그리는 중" />}
      <div className="paper fill">{first && <img src={first} alt="미리보기" />}</div>
    </Bench>
  )
}
