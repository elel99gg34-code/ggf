import { FolderOpen, Trash2 } from 'lucide-react'
import { useMemo, useState } from 'react'
import { textStats } from '@shared/lib/text'
import { duration, num } from '@shared/lib/format'
import { Area, Bench, Button, CopyBtn, cx, Group, Num, Panel, Select, Stat } from '../../kit'
import { api } from '../../lib/bridge'
import { usePayload, useSaved } from '../../lib/hooks'
import { attempt } from '../../lib/store'

type Mode = 'chars' | 'charsNoSpace' | 'utf8' | 'euckr'
const MODES: { value: Mode; label: string }[] = [{ value: 'chars', label: '공백 포함' }, { value: 'charsNoSpace', label: '공백 제외' }, { value: 'euckr', label: '바이트(한글 2)' }, { value: 'utf8', label: '바이트(한글 3)' }]
export default function Count() {
  const [text, setText] = useSaved('count.text', '')
  const [o, setO] = useSaved('count.opt', { limit: 1000, mode: 'chars' as Mode })
  const [name, setName] = useState('')
  const s = useMemo(() => textStats(text), [text])
  const open = (p?: string) => attempt(async () => { const path = p ?? (await api.files.pick({ exts: ['txt', 'md'] }))[0]; if (path) { setText((await api.files.readText(path)).replace(/\r\n?/g, '\n')); setName(path.split(/[\\/]/).pop()!) } })
  usePayload((p) => { if (p.text) setText(p.text); else if (p.paths?.[0]) void open(p.paths[0]) })
  const used = s[o.mode]
  const over = o.limit > 0 && used > o.limit
  return (
    <Bench side={<>
      <div className="count-hero"><Stat big label="공백 포함" value={num(s.chars)} /><Stat big label="공백 제외" value={num(s.charsNoSpace)} /></div>
      <Group label="제한"><div className="row"><Num className="grow" value={o.limit} min={0} step={100} onChange={(limit) => setO({ ...o, limit })} aria-label="제한 글자 수" /><Select value={o.mode} onChange={(mode) => setO({ ...o, mode })} options={MODES} aria-label="세는 방법" /></div></Group>
      {o.limit > 0 && <div className={cx('meter', over && 'over')}><div><i style={{ width: `${Math.min(100, (used / o.limit) * 100)}%` }} /></div><span>{over ? `${num(used - o.limit)} 넘었어요` : `${num(o.limit - used)} 남았어요`}</span></div>}
      <dl className="facts"><dt>단어</dt><dd>{num(s.words)}</dd><dt>문장</dt><dd>{num(s.sentences)}</dd><dt>문단</dt><dd>{num(s.paragraphs)}</dd><dt>줄</dt><dd>{num(s.lines)}</dd>
        <dt>원고지(200자)</dt><dd>{num(s.manuscript)}장</dd><dt>바이트(한글 2)</dt><dd>{num(s.euckr)}</dd><dt>바이트(한글 3)</dt><dd>{num(s.utf8)}</dd>
        <dt>한글 / 영문 / 숫자</dt><dd>{num(s.hangul)} / {num(s.latin)} / {num(s.digits)}</dd><dt>읽는 시간</dt><dd>{s.readSec ? `약 ${duration(s.readSec)}` : '-'}</dd></dl>
    </>}>
      <Panel flush className="fill" title={name || '글'} actions={<><Button small kind="ghost" icon={FolderOpen} onClick={() => void open()}>파일 열기</Button><CopyBtn label="복사" text={text} /><Button small kind="ghost" icon={Trash2} disabled={!text} onClick={() => { setText(''); setName('') }}>비우기</Button></>}>
        <Area autoFocus aria-label="셀 글" value={text} onChange={(e) => setText(e.target.value)} placeholder="여기에 쓰거나 붙여 넣으세요" />
      </Panel>
    </Bench>
  )
}
