import { FilePlus2, Hash, RotateCw, Scissors, Trash2 } from 'lucide-react'
import type { PDFDocumentProxy } from 'pdfjs-dist'
import { memo, useEffect, useRef, useState } from 'react'
import { baseName, extName, num, stem } from '@shared/lib/format'
import { IMAGE_EXT } from '@shared/tools'
import { Bench, Button, cx, Dialog, Done, Drop, Field, Group, Input, Num, Progress, Select, Tick } from '../../kit'
import { api } from '../../lib/bridge'
import { useJob, usePayload } from '../../lib/hooks'
import { attempt, toast } from '../../lib/store'
import { encodeImage, readImage } from '../parts/image'
import { NeedPassword, openPdf, renderPage, toBytes } from '../parts/pdf'

interface Src { id: string; name: string; path: string; bytes: Uint8Array; doc: PDFDocumentProxy | null; locked?: boolean; image?: { w: number; h: number; url: string } }
interface Page { id: string; src: string; index: number; rotate: number }
const thumbs = new Map<string, string>()

const Thumb = memo(function Thumb({ page, src }: { page: Page; src: Src }) {
  const box = useRef<HTMLDivElement>(null)
  const key = `${src.id}:${page.index}`
  const [url, set] = useState(src.image?.url ?? thumbs.get(key) ?? '')
  useEffect(() => {
    if (url || !src.doc) return
    // 화면에 보일 때만 그린다. 수백 쪽짜리도 바로 열린다.
    const io = new IntersectionObserver(([e]) => {
      if (!e.isIntersecting) return
      io.disconnect()
      void src.doc!.getPage(page.index + 1).then(async (p) => { const c = await renderPage(p, 300 / Math.max(p.view[2] - p.view[0], p.view[3] - p.view[1])); const u = c.toDataURL('image/jpeg', 0.8); thumbs.set(key, u); set(u) }).catch(() => {})
    }, { rootMargin: '300px' })
    io.observe(box.current!)
    return () => io.disconnect()
  }, [url, src, page.index, key])
  return <div ref={box} className="pgthumb">{url ? <img src={url} alt="" draggable={false} style={{ rotate: `${page.rotate}deg`, scale: page.rotate % 180 ? '.75' : undefined }} /> : <span className="ph" />}</div>
})
export default function Pdf() {
  const [srcs, setSrcs] = useState<Record<string, Src>>({})
  const [pages, setPages] = useState<Page[]>([])
  const [sel, setSel] = useState<Set<string>>(new Set())
  const last = useRef(-1)
  const [drag, setDrag] = useState<string | null>(null)
  const [over, setOver] = useState(-1)
  const [ask, setAsk] = useState<{ path: string; bytes: Uint8Array; wrong: boolean; done: () => void } | null>(null)
  const [pw, setPw] = useState('')
  const [number, setNumber] = useState(false)
  const [split, setSplit] = useState<{ how: 'each' | 'every'; n: number } | null>(null)
  const [done, setDone] = useState<{ title: string; path: string } | null>(null)
  const job = useJob()

  const put = (s: Src, count: number) => { setSrcs((x) => ({ ...x, [s.id]: s })); setPages((l) => [...l, ...Array.from({ length: count }, (_, index) => ({ id: crypto.randomUUID(), src: s.id, index, rotate: 0 }))]) }
  const loadPdf = async (path: string, bytes: Uint8Array, password?: string): Promise<void> => {
    try { const doc = await openPdf(bytes, password); put({ id: crypto.randomUUID(), name: baseName(path), path, bytes, doc, locked: !!password }, doc.numPages) } catch (e) {
      if (e instanceof NeedPassword) { setPw(''); return new Promise((ok) => setAsk({ path, bytes, wrong: e.wrong, done: ok })) }
      throw e
    }
  }
  const add = (paths: string[]) => attempt(async () => {
    setDone(null)
    for (const f of await api.files.expand(paths, ['pdf', ...IMAGE_EXT])) {
      const ext = extName(f.name)
      if (ext === 'pdf') await loadPdf(f.path, await api.files.read(f.path))
      else {
        const bmp = await readImage(f.path)
        const out = await encodeImage({ bitmap: bmp, format: 'jpg', quality: 90, resize: { mode: 'long', value: 3500, w: 0, h: 0 }, rotate: 0, background: '#ffffff', targetKB: 0 })
        put({ id: crypto.randomUUID(), name: f.name, path: f.path, bytes: out.data, doc: null, image: { w: out.w, h: out.h, url: URL.createObjectURL(new Blob([out.data as BlobPart], { type: 'image/jpeg' })) } }, 1)
      }
    }
  })
  usePayload((p) => { if (p.paths) void add(p.paths) })
  const click = (i: number, e: React.MouseEvent) => {
    const id = pages[i].id
    if (e.shiftKey && last.current >= 0) { const [a, b] = [Math.min(last.current, i), Math.max(last.current, i)]; setSel(new Set([...sel, ...pages.slice(a, b + 1).map((p) => p.id)])) } else setSel((s) => { const n = new Set(s); if (!n.delete(id)) n.add(id); return n })
    last.current = i
  }
  const turn = () => setPages((l) => l.map((p) => (!sel.size || sel.has(p.id) ? { ...p, rotate: (p.rotate + 90) % 360 } : p)))
  const cut = () => { const old = pages; setPages((l) => l.filter((p) => !sel.has(p.id))); setSel(new Set()); toast(`${num(sel.size)}쪽을 뺐어요`, 'plain', { label: '되돌리기', run: () => setPages(old) }) }
  const drop = (to: number) => {
    const moving = drag && sel.has(drag) ? pages.filter((p) => sel.has(p.id)) : pages.filter((p) => p.id === drag)
    const ids = new Set(moving.map((p) => p.id))
    const before = pages.slice(0, to).filter((p) => !ids.has(p.id))
    setPages([...before, ...moving, ...pages.slice(to).filter((p) => !ids.has(p.id))])
    setDrag(null); setOver(-1)
  }
  const build = async (list: Page[], from = 0) => {
    const { PDFDocument, degrees, StandardFonts, rgb } = await import('pdf-lib')
    const out = await PDFDocument.create()
    const docs = new Map<string, Awaited<ReturnType<typeof PDFDocument.load>>>()
    const font = number ? await out.embedFont(StandardFonts.Helvetica) : null
    for (const [k, p] of list.entries()) {
      job.report({ ratio: k / list.length, text: `${num(k + 1)}쪽` })
      const s = srcs[p.src]
      let page
      if (s.image) {
        const img = await out.embedJpg(s.bytes)
        // A4 안에 여백 없이 맞춘다
        const [W, H] = s.image.w > s.image.h ? [841.89, 595.28] : [595.28, 841.89]
        const z = Math.min(W / img.width, H / img.height)
        page = out.addPage([W, H])
        page.drawImage(img, { x: (W - img.width * z) / 2, y: (H - img.height * z) / 2, width: img.width * z, height: img.height * z })
        if (p.rotate) page.setRotation(degrees(p.rotate))
      } else if (s.locked) {
        // 비밀번호로 연 문서는 그대로 옮길 수 없어 고화질 그림으로 담는다
        const src = await s.doc!.getPage(p.index + 1)
        const c = await renderPage(src, 200 / 72, p.rotate)
        const img = await out.embedJpg(await toBytes(c, 'image/jpeg', 0.92))
        page = out.addPage([c.width * 0.36, c.height * 0.36])
        page.drawImage(img, { x: 0, y: 0, width: c.width * 0.36, height: c.height * 0.36 })
      } else {
        if (!docs.has(s.id)) docs.set(s.id, await PDFDocument.load(s.bytes, { ignoreEncryption: true, updateMetadata: false }))
        const [c] = await out.copyPages(docs.get(s.id)!, [p.index])
        c.setRotation(degrees((c.getRotation().angle + p.rotate) % 360))
        page = out.addPage(c)
      }
      if (font && !page.getRotation().angle) { const t = `${from + k + 1}`; page.drawText(t, { x: page.getWidth() / 2 - font.widthOfTextAtSize(t, 10) / 2, y: 22, size: 10, font, color: rgb(0.25, 0.3, 0.28) }) }
    }
    out.setProducer('Ttukttak')
    return out.save()
  }
  const first = pages[0] && srcs[pages[0].src]
  const save = (list: Page[], name: string) => job.run(async () => { const data = await build(list); const path = await api.files.save({ name, data, ask: true, sub: 'PDF', dir: undefined }); if (path) setDone({ title: `${num(list.length)}쪽을 저장했어요`, path }) })
  const doSplit = () => job.run(async () => {
    const n = split!.how === 'each' ? 1 : Math.max(1, split!.n)
    const chunks = Array.from({ length: Math.ceil(pages.length / n) }, (_, i) => pages.slice(i * n, i * n + n))
    setSplit(null)
    let path = ''
    for (const [i, c] of chunks.entries()) path = (await api.files.save({ name: `${stem(first.name)}_${String(i + 1).padStart(String(chunks.length).length, '0')}.pdf`, data: await build(c, i * n), sub: `PDF/${stem(first.name).slice(0, 60)}` }))!
    setDone({ title: `${num(chunks.length)}개로 나눴어요`, path })
  })
  return (
    <Bench side={pages.length ? <>
      <Group label={sel.size ? `고른 ${num(sel.size)}쪽` : '쪽 고르기'} hint={sel.size ? undefined : '누르면 골라지고, Shift를 누르면 이어서 골라요. 끌면 순서가 바뀌어요.'}><div className="row wrap"><Button small icon={RotateCw} onClick={turn}>{sel.size ? '돌리기' : '모두 돌리기'}</Button><Button small icon={Trash2} disabled={!sel.size} onClick={cut}>빼기</Button><Button small icon={Scissors} disabled={!sel.size || job.running} onClick={() => void save(pages.filter((p) => sel.has(p.id)), `${stem(first.name)}_고른 쪽.pdf`)}>따로 저장</Button></div><div className="row wrap"><button type="button" className="chip" onClick={() => setSel(new Set(pages.map((p) => p.id)))}>모두</button><button type="button" className="chip" onClick={() => setSel(new Set(pages.filter((_, i) => i % 2 === 0).map((p) => p.id)))}>홀수 쪽</button><button type="button" className="chip" onClick={() => setSel(new Set(pages.filter((_, i) => i % 2 === 1).map((p) => p.id)))}>짝수 쪽</button><button type="button" className="chip" disabled={!sel.size} onClick={() => setSel(new Set())}>고르기 풀기</button></div></Group>
      <Tick on={number} onChange={setNumber} label={<><Hash size={14} /> 아래에 쪽 번호 넣기</>} />
      <Drop compact icon={FilePlus2} exts={['pdf', ...IMAGE_EXT]} onPaths={(p) => void add(p)} title="PDF나 그림 더하기" />
      {Object.values(srcs).some((s) => s.locked) && <p className="note">비밀번호가 걸린 문서는 그림으로 담겨서 글자를 고르거나 찾을 수 없어요.</p>}</> : undefined}
      foot={<><Button kind="primary" wide busy={job.running} onClick={() => void save(pages, Object.keys(srcs).length > 1 ? `${stem(first.name)} 외 합침.pdf` : `${stem(first.name)}_편집.pdf`)}>{num(pages.length)}쪽 PDF로 저장</Button><Button wide disabled={pages.length < 2 || job.running} onClick={() => setSplit({ how: 'each', n: 10 })}>여러 파일로 나누기</Button></>}>
      {done && <Done title={done.title} path={done.path} onClose={() => setDone(null)} />}{job.progress && <Progress p={job.progress} label="PDF를 만드는 중" />}
      {!pages.length ? <Drop exts={['pdf', ...IMAGE_EXT]} onPaths={(p) => void add(p)} title="PDF를 놓으세요" hint="여러 개를 놓으면 이어 붙여요. 그림을 놓으면 PDF로 만들어요" />
        : <><div className="row between"><span className="muted small">{Object.values(srcs).filter((s) => pages.some((p) => p.src === s.id)).map((s) => s.name).join(', ').slice(0, 90)}</span><Button small kind="ghost" onClick={() => { setPages([]); setSrcs({}); setSel(new Set()); thumbs.clear() }}>비우기</Button></div>
          <div className="pages" onDragOver={(e) => drag && e.preventDefault()}>{pages.map((p, i) => <div key={p.id} role="checkbox" aria-checked={sel.has(p.id)} aria-label={`${i + 1}쪽`} tabIndex={0} draggable className={cx('pg', sel.has(p.id) && 'on', drag === p.id && 'drag', over === i && drag && 'over')} onClick={(e) => click(i, e)} onKeyDown={(e) => { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); click(i, e as unknown as React.MouseEvent) } if (e.key === 'Delete' && sel.size) cut() }}
            onDragStart={(e) => { setDrag(p.id); e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', p.id) }} onDragEnd={() => { setDrag(null); setOver(-1) }} onDragOver={(e) => { if (!drag) return; e.preventDefault(); const b = e.currentTarget.getBoundingClientRect(); setOver(e.clientX > b.left + b.width / 2 ? i + 1 : i) }} onDrop={(e) => { if (!drag) return; e.preventDefault(); e.stopPropagation(); drop(over < 0 ? i : over) }}><Thumb page={p} src={srcs[p.src]} /><small>{i + 1}</small></div>)}</div></>}
      <Dialog open={!!ask} onClose={() => { ask?.done(); setAsk(null) }} title="비밀번호가 필요해요" width={380} foot={<Button kind="primary" disabled={!pw} onClick={() => { const a = ask!; setAsk(null); void attempt(loadPdf(a.path, a.bytes, pw)).then(a.done) }}>열기</Button>}><Field label={ask ? baseName(ask.path) : ''} error={ask?.wrong ? '비밀번호가 달라요' : undefined}><Input type="password" autoFocus value={pw} onChange={(e) => setPw(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && pw) { const a = ask!; setAsk(null); void attempt(loadPdf(a.path, a.bytes, pw)).then(a.done) } }} /></Field></Dialog>
      <Dialog open={!!split} onClose={() => setSplit(null)} title="여러 파일로 나누기" width={380} foot={<Button kind="primary" onClick={() => void doSplit()}>{split && `${num(split.how === 'each' ? pages.length : Math.ceil(pages.length / Math.max(1, split.n)))}개로 나누기`}</Button>}>{split && <div className="row"><Select value={split.how} aria-label="나누는 방법" onChange={(how) => setSplit({ ...split, how })} options={[{ value: 'each', label: '한 쪽씩' }, { value: 'every', label: '몇 쪽씩' }]} />{split.how === 'every' && <Num className="grow" buttons value={split.n} min={1} max={pages.length} unit="쪽" aria-label="쪽 수" onChange={(n) => setSplit({ ...split, n })} />}</div>}<p className="muted small">뚝딱 폴더의 PDF 폴더에 차례로 저장해요.</p></Dialog>
    </Bench>
  )
}
