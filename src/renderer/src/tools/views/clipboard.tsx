import { ClipboardList, Image as Img, Pin, PinOff, StickyNote, Trash2 } from 'lucide-react'
import { useCallback, useEffect, useRef, useState } from 'react'
import { ago, num } from '@shared/lib/format'
import type { ClipItem } from '@shared/types'
import { Button, confirm, cx, Empty, IconBtn, Input, Kbd, Switch } from '../../kit'
import { api } from '../../lib/bridge'
import { useEvent, useObjectUrl, useTool } from '../../lib/hooks'
import { attempt, openTool, patchSettings, toast, useApp } from '../../lib/store'

const cache = new Map<string, Promise<Uint8Array>>()
function Thumb({ id }: { id: string }) {
  const [png, set] = useState<Uint8Array | null>(null)
  useEffect(() => { if (!cache.has(id)) cache.set(id, api.clip.image(id)); cache.get(id)!.then(set, () => cache.delete(id)) }, [id])
  const url = useObjectUrl(png)
  return url ? <img src={url} alt="복사한 그림" /> : <Img size={18} />
}
const kindOf = (t: string) => (/^https?:\/\/\S+$/.test(t) ? '링크' : /^#[0-9a-f]{6}$/i.test(t) ? '색' : /^[\w.+-]+@[\w-]+\.[\w.]+$/.test(t) ? '메일' : '')

export default function Clipboard() {
  const { active } = useTool()
  const s = useApp((x) => x.settings!)
  const [q, setQ] = useState('')
  const [list, setList] = useState<ClipItem[]>([])
  const [at, setAt] = useState(0)
  const ul = useRef<HTMLUListElement>(null)
  const load = useCallback(() => void api.clip.list(q, 300).then(setList), [q])
  useEffect(load, [load])
  useEvent('clipboard', load)
  useEffect(() => { ul.current?.children[at]?.scrollIntoView({ block: 'nearest' }) }, [at])
  const use = (c: ClipItem) => attempt(async () => { await api.clip.copy(c.id); toast('복사했어요. Ctrl+V로 붙여 넣으세요'); setAt(0) })
  const wipe = async () => { if (await confirm('클립보드 기록을 지울까요?', { body: '고정한 것은 남겨 둬요.', ok: '지우기', danger: true })) void attempt(api.clip.clear()) }
  const item = list[at]
  return (
    <div className="stack h100" onKeyDown={(e) => {
      if (!active || !list.length) return
      if (e.key === 'ArrowDown') { e.preventDefault(); setAt(Math.min(at + 1, list.length - 1)) }
      if (e.key === 'ArrowUp') { e.preventDefault(); setAt(Math.max(at - 1, 0)) }
      if (e.key === 'Enter' && !e.nativeEvent.isComposing && item && (e.target as HTMLElement).tagName !== 'BUTTON') { e.preventDefault(); void use(item) }
      if (e.key === 'Delete' && item && !q) void attempt(api.clip.remove([item.id]))
    }}>
      <div className="row"><Input autoFocus className="grow" value={q} onChange={(e) => { setQ(e.target.value); setAt(0) }} placeholder="복사했던 내용 찾기" aria-label="기록 찾기" /><Button icon={Trash2} disabled={!list.some((c) => !c.pinned)} onClick={() => void wipe()}>모두 지우기</Button></div>
      {!s.clipboard.enabled ? <Empty icon={ClipboardList} title="클립보드 기록이 꺼져 있어요"><Button kind="primary" onClick={() => void patchSettings({ clipboard: { ...s.clipboard, enabled: true } })}>기록 켜기</Button></Empty>
        : !list.length ? <Empty icon={ClipboardList} title={q ? '찾는 내용이 없어요' : '아직 복사한 것이 없어요'}>{!q && <>글이나 그림을 복사하면 여기에 쌓여요. <Kbd keys={s.hotkeys.clipboard || '설정'} /></>}</Empty>
        : <ul ref={ul} className="list clips fill" role="listbox" aria-label="클립보드 기록">{list.map((c, i) => (
            <li key={c.id} role="option" aria-selected={i === at} className={cx('clipitem', i === at && 'on')} onClick={() => setAt(i)} onDoubleClick={() => void use(c)}>
              <div className="clipbody">{c.kind === 'image' ? <Thumb id={c.id} /> : <p>{/^#[0-9a-f]{6}$/i.test(c.text) && <i className="swatch" style={{ background: c.text }} />}{c.text.trim().slice(0, 600)}</p>}
                <small>{[c.pinned && '고정', ago(c.at), c.kind === 'image' ? `${c.w}×${c.h}` : `${num(c.text.length)}자`, kindOf(c.text)].filter(Boolean).join(' · ')}</small></div>
              <div className="row clipacts"><IconBtn icon={c.pinned ? PinOff : Pin} label={c.pinned ? '고정 풀기' : '고정하기'} on={c.pinned} onClick={(e) => { e.stopPropagation(); void attempt(api.clip.pin(c.id, !c.pinned)) }} />
                {c.kind === 'text' ? <IconBtn icon={StickyNote} label="메모로 만들기" onClick={() => void attempt(async () => { await api.note.create(await api.clip.full(c.id)); openTool('notes') })} /> : <IconBtn icon={Img} label="이미지 도구로 열기" onClick={() => void attempt(async () => openTool('capture', { png: await api.clip.image(c.id) }))} />}
                <IconBtn icon={Trash2} label="지우기" onClick={(e) => { e.stopPropagation(); void attempt(api.clip.remove([c.id])) }} /><Button small onClick={() => void use(c)}>복사</Button></div>
            </li>))}</ul>}
      <div className="clipfoot"><Switch on={s.clipboard.enabled} onChange={(enabled) => void patchSettings({ clipboard: { ...s.clipboard, enabled } })} label="복사한 내용 기록하기" hint="이 컴퓨터에만 남아요. 비밀번호 관리자가 숨김으로 표시한 내용은 담지 않아요." /></div>
    </div>
  )
}
