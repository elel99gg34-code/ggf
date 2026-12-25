import { Crop, ScanText, WandSparkles } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { num } from '@shared/lib/format'
import { IMAGE_EXT } from '@shared/tools'
import { Area, Button, CopyBtn, Drop, Kbd, Panel, Progress, Seg } from '../../kit'
import { api } from '../../lib/bridge'
import { usePaste, usePayload, useSaved } from '../../lib/hooks'
import { attempt, copy, openTool, toast, useApp } from '../../lib/store'
import { decode, readImage } from '../parts/image'
import { readText, stopOcr, type OcrLine } from '../parts/ocr'

export default function Ocr() {
  const hot = useApp((s) => s.settings!.hotkeys.ocr)
  const [lang, setLang] = useSaved<'kor+eng' | 'eng'>('ocr.lang', 'kor+eng')
  const [img, setImg] = useState<ImageBitmap | null>(null)
  const [text, setText] = useState('')
  const [lines, setLines] = useState<OcrLine[]>([])
  const [p, setP] = useState<{ ratio: number; text: string } | null>(null)
  const cv = useRef<HTMLCanvasElement>(null)
  const turn = useRef(0)
  const read = async (b: ImageBitmap, l = lang) => {
    const me = ++turn.current
    setLines([]); setText(''); setP({ ratio: 0, text: '준비하는 중' })
    try {
      const r = await readText(b, l, (ratio, t) => { if (me === turn.current) setP({ ratio, text: t }) })
      if (me !== turn.current) return
      setText(r.text); setLines(r.lines)
      if (!r.text) toast('글자를 찾지 못했어요. 더 크고 또렷한 그림으로 해 보세요', 'bad')
    } catch (e) { if (me === turn.current) toast(`글자를 읽지 못했어요: ${(e as Error).message ?? e}`, 'bad') } finally { if (me === turn.current) setP(null) }
  }
  const open = (b: Promise<ImageBitmap>) => attempt(async () => { const i = await b; setImg(i); await read(i) })
  usePayload((x) => { if (x.png) void open(decode(new Blob([x.png as BlobPart]))); else if (x.paths?.[0]) void open(readImage(x.paths[0])) })
  usePaste((f) => { const i = f.find((x) => x.type.startsWith('image/')); if (i) void open(decode(i)) })
  useEffect(() => { const c = cv.current; if (!c || !img) return; c.width = img.width; c.height = img.height; c.getContext('2d')!.drawImage(img, 0, 0) }, [img])
  const start = () => void attempt(api.capture.start('ocr'))
  const langs = <Seg label="언어" value={lang} onChange={(l) => { setLang(l); if (img) void read(img, l) }} options={[{ value: 'kor+eng', label: '한글과 영어' }, { value: 'eng', label: '영어만' }]} />
  if (!img) return (
    <div className="stack"><div className="snapbar"><button type="button" className="snapbtn main" onClick={start}><ScanText size={26} strokeWidth={1.6} /><b>화면에서 글자 긁기</b>{hot && <Kbd keys={hot} />}</button><div className="snapopt"><span className="field-label">읽을 글</span>{langs}<small className="muted">인터넷 없이 이 PC에서만 읽어요</small></div></div>
      <Drop multi={false} exts={IMAGE_EXT} onPaths={(x) => void open(readImage(x[0]))} title="글자가 있는 그림을 놓거나 붙여 넣으세요" hint="스크린샷, 사진, 스캔한 문서" /></div>
  )
  return (
    <div className="stack h100">
      <div className="row between wrap"><div className="row"><Button kind="primary" icon={Crop} onClick={start}>화면에서 긁기</Button><Button onClick={() => { turn.current++; stopOcr(); setImg(null); setText(''); setP(null) }}>다른 그림</Button></div>{langs}</div>
      {p && <Progress p={{ id: '', ...p }} onCancel={() => { turn.current++; stopOcr(); setP(null) }} />}
      <div className="two-up plain fill"><Panel flush title="그림" actions={<span className="muted small">{lines.length ? '줄을 누르면 복사돼요' : ''}</span>}><div className="ocrpic"><div style={{ position: 'relative' }}><canvas ref={cv} />{lines.map((l, i) => <button type="button" key={i} title={l.text} aria-label={`${l.text} 복사`} className={l.conf < 60 ? 'low' : ''} style={{ left: `${(l.x / img.width) * 100}%`, top: `${(l.y / img.height) * 100}%`, width: `${(l.w / img.width) * 100}%`, height: `${(l.h / img.height) * 100}%` }} onClick={() => void copy(l.text, '이 줄을 복사했어요')} />)}</div></div></Panel>
        <Panel flush title="꺼낸 글" actions={<><span className="muted small tnum">{num(text.length)}자</span><CopyBtn label="모두 복사" text={text} /></>}><Area value={text} aria-label="꺼낸 글" onChange={(e) => setText(e.target.value)} placeholder={p ? '읽는 중이에요' : '여기에 글이 나와요'} /></Panel></div>
      <div className="row wrap"><Button small icon={WandSparkles} disabled={!text} onClick={() => setText(text.split(/\n{2,}/).map((x) => x.replace(/([^\n])\n(?=[^\n])/g, (_, a: string) => (/[.!?:다요]$/.test(a) ? `${a}\n` : `${a} `))).join('\n\n'))}>끊긴 줄 잇기</Button><Button small disabled={!text} onClick={() => openTool('clean', { text })}>글 정리로 보내기</Button>{lines.some((l) => l.conf < 60) && <span className="muted small">노란 줄은 잘못 읽었을 수 있어요</span>}</div>
    </div>
  )
}
