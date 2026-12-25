import { FilePlus2, RotateCw, X } from 'lucide-react'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { baseName, bytes, extName, num, stem } from '@shared/lib/format'
import { IMAGE_EXT } from '@shared/tools'
import type { FileInfo } from '@shared/types'
import { Bench, Button, cx, Done, Drop, Empty, Field, Group, IconBtn, Num, Progress, Range, Seg, Select, Tick } from '../../kit'
import { api, AppError } from '../../lib/bridge'
import { useJob, useObjectUrl, usePaste, usePayload, useSaved } from '../../lib/hooks'
import { attempt, toast } from '../../lib/store'
import { decode, encodeImage, LANES, MIME, readImage, stopImages, type ImageFormat, type ImageOut, type Resize } from '../parts/image'
import { FileThumb } from '../parts/thumb'

interface Item extends FileInfo { rotate: number; blob?: Blob }
type Fmt = 'same' | ImageFormat
const FORMATS: { value: Fmt; label: string }[] = [{ value: 'same', label: '원래 형식 그대로' }, { value: 'jpg', label: 'JPG (사진)' }, { value: 'png', label: 'PNG (글자·투명)' }, { value: 'webp', label: 'WebP (웹용, 작음)' }, { value: 'avif', label: 'AVIF (가장 작음, 느림)' }, { value: 'ico', label: 'ICO (아이콘)' }]
const PHOTO: { value: string; label: string; w: number; h: number }[] = [
  { value: 'pass', label: '여권 3.5×4.5cm', w: 413, h: 531 }, { value: 'proof', label: '증명 3×4cm', w: 354, h: 472 }, { value: 'half', label: '반명함 3×4cm(작게)', w: 300, h: 400 }, { value: 'visa', label: '미국 비자 5×5cm', w: 600, h: 600 }, { value: 'insta', label: '인스타 세로 4:5', w: 1080, h: 1350 }, { value: 'square', label: '정사각형', w: 1080, h: 1080 }, { value: 'thumb', label: '유튜브 섬네일', w: 1280, h: 720 },
]
const DEF = { format: 'jpg' as Fmt, quality: 82, resize: { mode: 'none', value: 1920, w: 413, h: 531 } as Resize, target: 0, bg: '#FFFFFF', where: 'beside' as 'beside' | 'folder' }
const formatOf = (f: Fmt, name: string): ImageFormat => { if (f !== 'same') return f; const e = extName(name); return e === 'jpeg' || e === 'heic' || e === 'heif' ? 'jpg' : (['jpg', 'png', 'webp', 'avif', 'ico'] as string[]).includes(e) ? (e as ImageFormat) : 'png' }

function Compare({ before, after, out, size }: { before: string; after: string; out: ImageOut | null; size: number }) {
  const [x, setX] = useState(50)
  const box = useRef<HTMLDivElement>(null)
  const move = (cx0: number) => { const b = box.current!.getBoundingClientRect(); setX(Math.min(100, Math.max(0, ((cx0 - b.left) / b.width) * 100))) }
  return <div className="cmp"><div ref={box} className="cmp-box" style={{ '--x': `${x}%` } as React.CSSProperties} onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); move(e.clientX) }} onPointerMove={(e) => e.buttons && move(e.clientX)}>{after && <img src={after} alt="바꾼 그림" draggable={false} />}{before && <img src={before} alt="원본" className="old" draggable={false} />}<input type="range" aria-label="원본과 견주기" min={0} max={100} value={x} onChange={(e) => setX(Number(e.target.value))} /><i /></div>
    <div className="row between small"><span>원본 <b className="tnum">{bytes(size)}</b></span>{out && <span>바꾼 그림 <b className="tnum">{bytes(out.data.length)}</b> {out.w}×{out.h}{size > 0 && <span className={cx('tag', out.data.length < size ? 'ok' : 'warn')}>{out.data.length < size ? `${Math.round((1 - out.data.length / size) * 100)}% 줄어요` : `${Math.round((out.data.length / size - 1) * 100)}% 커져요`}</span>}</span>}</div></div>
}
export default function ImageTool() {
  const [items, setItems] = useState<Item[]>([])
  const [o, setO] = useSaved('image', DEF)
  const [at, setAt] = useState('')
  const [prev, setPrev] = useState<{ before: Blob; out: ImageOut; fmt: ImageFormat; size: number } | null>(null)
  const [wait, setWait] = useState(false)
  const [done, setDone] = useState<{ count: number; before: number; after: number; path: string; missed: number } | null>(null)
  const job = useJob()
  const set = (p: Partial<typeof o>) => setO((x) => ({ ...x, ...p }))
  const add = (paths: string[]) => attempt(async () => { setDone(null); const got = await api.files.expand(paths, IMAGE_EXT); if (!got.length) return toast('그림 파일이 없어요', 'bad'); setItems((l) => { const next = [...l, ...got.filter((g) => !l.some((x) => x.path === g.path)).map((g) => ({ ...g, rotate: 0 }))]; return next }); setAt((a) => a || got[0].path) })
  const addBlob = (b: Blob) => { const path = `붙여넣은 그림 ${items.length + 1}.png`; setItems((l) => [...l, { path, name: path, size: b.size, mtime: Date.now(), dir: false, rotate: 0, blob: b }]); setAt(path) }
  usePayload((p) => { if (p.paths) void add(p.paths); else if (p.png) addBlob(new Blob([p.png as BlobPart], { type: 'image/png' })) })
  usePaste((f) => { const paths = f.map((x) => window.bridge.pathOf(x)).filter(Boolean); if (paths.length) void add(paths); else f.filter((x) => x.type.startsWith('image/')).forEach(addBlob) })
  const cur = items.find((i) => i.path === at)
  const load = (i: Item) => (i.blob ? decode(i.blob, 'png') : readImage(i.path))
  const convert = useCallback(async (i: Item) => { const format = formatOf(o.format, i.name); return { format, out: await encodeImage({ bitmap: await load(i), format, quality: o.quality, resize: o.resize, rotate: i.rotate, background: o.bg, targetKB: o.target }) } }, [o])

  // 고른 그림 하나는 설정을 바꿀 때마다 진짜로 압축해서 보여 준다
  const turn = useRef(0)
  useEffect(() => {
    if (!cur || job.running) return
    const me = ++turn.current
    setWait(true)
    const t = setTimeout(() => void (async () => {
      try {
        const [r, original] = await Promise.all([convert(cur), load(cur)])
        // 원본도 같은 모양으로 잘라야 나란히 견줄 수 있다
        const full = await encodeImage({ bitmap: original, format: 'png', quality: 100, resize: { ...o.resize, ...(o.resize.mode === 'exact' ? {} : { mode: 'long', value: 1600 }) } as Resize, rotate: cur.rotate, background: o.bg, targetKB: 0, fast: true })
        if (me === turn.current) setPrev({ before: new Blob([full.data as BlobPart], { type: 'image/png' }), out: r.out, fmt: r.format, size: cur.size })
      } catch (e) { if (me === turn.current && (e as Error).name !== 'AbortError') { setPrev(null); toast(`${cur.name}: ${(e as Error).message}`, 'bad') } } finally { if (me === turn.current) setWait(false) }
    })(), 250)
    return () => clearTimeout(t)
  }, [cur?.path, cur?.rotate, convert, job.running])
  const after = useMemo(() => prev && new Blob([prev.out.data as BlobPart], { type: MIME[prev.fmt] }), [prev])
  const [u1, u2] = [useObjectUrl(prev?.before), useObjectUrl(after)]

  const stop = useRef(false)
  const go = () => job.run(async () => {
    stop.current = false
    const sum = { count: 0, before: 0, after: 0, path: '', missed: 0 }
    const failed: string[] = []
    const queue = [...items]
    let k = 0
    stopImages() // 돌고 있던 미리보기는 그만두고 자리를 비운다
    const lane = async () => {
      for (let i = queue.shift(); i && !stop.current; i = queue.shift()) {
        try {
          const { format, out } = await convert(i)
          const name = `${stem(i.name)}${o.where === 'beside' && extName(i.name) === format ? '_변환' : ''}.${format}`
          const path = o.where === 'beside' && !i.blob ? await api.files.saveBeside(i.path, name, out.data) : (await api.files.save({ name, data: out.data, sub: '이미지' }))!
          sum.count++; sum.before += i.size; sum.after += out.data.length; sum.path = path; if (out.missed) sum.missed++
        } catch (e) { if ((e as Error).name === 'AbortError' || (e instanceof AppError && e.aborted)) return; failed.push(i.name) }
        job.report({ ratio: ++k / items.length, text: `${num(k)} / ${num(items.length)}장` })
      }
    }
    job.report({ ratio: 0, text: `0 / ${num(items.length)}장` })
    await Promise.all(Array.from({ length: Math.min(LANES, items.length) }, lane))
    if (sum.count) setDone(sum)
    if (failed.length) toast(`${num(failed.length)}개는 바꾸지 못했어요: ${failed.slice(0, 2).join(', ')}`, 'bad')
  })
  const r = o.resize
  const setR = (p: Partial<Resize>) => set({ resize: { ...r, ...p } })
  const lossy = o.format === 'jpg' || o.format === 'webp' || o.format === 'avif' || (o.format === 'same' && items.some((i) => ['jpg', 'webp', 'avif'].includes(formatOf('same', i.name))))
  return (
    <Bench side={<>
      <Field label="형식"><Select value={o.format} onChange={(format) => set({ format })} options={FORMATS} /></Field>
      {o.format !== 'ico' && <Group label="크기"><Select value={r.mode} aria-label="크기" onChange={(mode) => setR({ mode, value: mode === 'percent' ? 50 : r.mode === 'percent' ? 1920 : r.value })} options={[{ value: 'none', label: '그대로' }, { value: 'long', label: '긴 쪽을 맞추기' }, { value: 'width', label: '가로를 맞추기' }, { value: 'height', label: '세로를 맞추기' }, { value: 'percent', label: '몇 %로' }, { value: 'exact', label: '정한 크기로 자르기' }]} />
        {['long', 'width', 'height', 'percent'].includes(r.mode) && <Num value={r.value} min={1} max={r.mode === 'percent' ? 400 : 20000} step={r.mode === 'percent' ? 5 : 10} unit={r.mode === 'percent' ? '%' : 'px'} aria-label="크기 값" onChange={(value) => setR({ value })} />}
        {r.mode === 'exact' && <><Select value={PHOTO.find((p) => p.w === r.w && p.h === r.h)?.value ?? 'me'} aria-label="정해진 크기" onChange={(v) => { const p = PHOTO.find((x) => x.value === v); if (p) setR({ w: p.w, h: p.h }) }} options={[{ value: 'me', label: '직접 적기' }, ...PHOTO]} /><div className="row"><Num value={r.w} min={1} max={20000} unit="px" aria-label="가로" onChange={(w) => setR({ w })} /><span className="muted">×</span><Num value={r.h} min={1} max={20000} unit="px" aria-label="세로" onChange={(h) => setR({ h })} /></div></>}</Group>}
      {lossy && <Group label="화질" hint={o.quality >= 90 ? '눈으로는 차이가 거의 없어요' : o.quality < 55 ? '글자나 경계가 뭉개질 수 있어요' : undefined}><Range label="화질" min={20} max={100} value={o.quality} onChange={(quality) => set({ quality })} /></Group>}
      {o.format !== 'ico' && <Group label="용량"><Tick on={o.target > 0} onChange={(v) => set({ target: v ? 500 : 0 })} label="이 크기보다 작게" />{o.target > 0 && <Num value={o.target} min={5} max={100000} step={50} unit="KB" aria-label="용량" onChange={(target) => set({ target })} />}</Group>}
      {(o.format === 'jpg' || o.format === 'same') && <Field label="투명한 곳 채울 색" inline><input type="color" className="colorbox" value={o.bg} onChange={(e) => set({ bg: e.target.value })} /></Field>}
      <Group label="저장할 곳"><Seg wide label="저장할 곳" value={o.where} onChange={(where) => set({ where })} options={[{ value: 'beside', label: '원본 옆' }, { value: 'folder', label: '뚝딱 폴더' }]} /></Group>
      <p className="muted small">찍은 곳과 기종 같은 사진 정보는 모두 지워져요.</p>
    </>} foot={<Button kind="primary" wide busy={job.running} disabled={!items.length} onClick={() => void go()}>{items.length ? `${num(items.length)}장 바꾸기` : '바꾸기'}</Button>}>
      {done && <Done title={`${num(done.count)}장 저장했어요`} path={done.path} onClose={() => setDone(null)}><small className="tnum">{bytes(done.before)} → {bytes(done.after)}{done.missed > 0 && `. ${num(done.missed)}장은 정한 용량까지 줄이지 못했어요`}</small></Done>}
      {job.progress && <Progress p={job.progress} onCancel={() => { stop.current = true; stopImages() }} label="바꾸는 중" />}
      {!items.length ? <Drop onPaths={(p) => void add(p)} exts={IMAGE_EXT} title="그림을 놓거나 붙여 넣으세요" hint="JPG, PNG, WebP, AVIF, GIF, BMP, SVG와 아이폰 HEIC. 폴더째 놓아도 돼요" />
        : <><div className={cx('preview fill', wait && 'wait')}>{prev ? <Compare before={u1} after={u2} out={prev.out} size={prev.size} /> : <Empty title={wait ? '미리 바꿔 보는 중' : '미리 볼 그림을 고르세요'} />}</div>
          <ul className="strip">{items.map((i) => <li key={i.path} className={cx(i.path === at && 'on')}><button type="button" title={`${i.name} (${bytes(i.size)})`} onClick={() => setAt(i.path)}>{i.blob || /hei[cf]$/i.test(i.name) ? <span className="fthumb ext">{extName(i.name).toUpperCase()}</span> : <FileThumb path={i.path} size={64} />}<small className="clip">{baseName(i.name)}</small></button><span className="acts"><IconBtn icon={RotateCw} size={13} label="오른쪽으로 돌리기" onClick={() => { setAt(i.path); setItems((l) => l.map((x) => (x.path === i.path ? { ...x, rotate: (x.rotate + 90) % 360 } : x))) }} /><IconBtn icon={X} size={13} label="빼기" onClick={() => { const l = items.filter((x) => x.path !== i.path); setItems(l); if (at === i.path) { setAt(l[0]?.path ?? ''); setPrev(null) } }} /></span></li>)}
            <li><button type="button" className="more" onClick={() => void attempt(async () => { const p = await api.files.pick({ multi: true, exts: IMAGE_EXT }); if (p.length) await add(p) })}><FilePlus2 size={20} /><small>더 담기</small></button></li>{items.length > 1 && <li><button type="button" className="more" onClick={() => { setItems([]); setAt(''); setPrev(null) }}><X size={20} /><small>비우기</small></button></li>}</ul></>}
    </Bench>
  )
}
