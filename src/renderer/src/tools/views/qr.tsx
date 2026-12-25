import jsQR from 'jsqr'
import { Crop, ExternalLink, QrCode, Save } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import QRCode from 'qrcode'
import { IMAGE_EXT } from '@shared/tools'
import { Area, Bench, Button, CopyBtn, Drop, Empty, Field, Group, Input, Panel, Range, Seg, Select, Tick } from '../../kit'
import { api } from '../../lib/bridge'
import { usePaste, usePayload, useSaved } from '../../lib/hooks'
import { attempt, toast } from '../../lib/store'
import { decode, readImage } from '../parts/image'

type Kind = 'text' | 'wifi' | 'contact' | 'mail'
const esc = (s: string) => s.replace(/([\\;,:"])/g, '\\$1')
const vesc = (s: string) => s.replace(/([\\;,])/g, '\\$1').replace(/\n/g, '\\n')
const DEF = { kind: 'text' as Kind, text: 'https://', ssid: '', key: '', auth: 'WPA' as 'WPA' | 'WEP' | 'nopass', hidden: false, name: '', phone: '', email: '', org: '', to: '', subject: '', fg: '#17221D', bg: '#FFFFFF', size: 600, margin: 3, level: 'M' as 'L' | 'M' | 'Q' | 'H', clear: false }
function payload(o: typeof DEF): string {
  if (o.kind === 'wifi') return o.ssid ? `WIFI:T:${o.auth};S:${esc(o.ssid)};${o.auth === 'nopass' ? '' : `P:${esc(o.key)};`}${o.hidden ? 'H:true;' : ''};` : ''
  if (o.kind === 'contact') return o.name ? ['BEGIN:VCARD', 'VERSION:3.0', `N:${vesc(o.name)};;;;`, `FN:${vesc(o.name)}`, o.org && `ORG:${vesc(o.org)}`, o.phone && `TEL;TYPE=CELL:${o.phone}`, o.email && `EMAIL:${o.email}`, 'END:VCARD'].filter(Boolean).join('\n') : ''
  if (o.kind === 'mail') return o.to ? `mailto:${o.to}${o.subject ? `?subject=${encodeURIComponent(o.subject)}` : ''}` : ''
  return o.text.trim() === 'https://' ? '' : o.text
}
const lum = (h: string) => { const [r, g, b] = [1, 3, 5].map((i) => { const c = parseInt(h.slice(i, i + 2), 16) / 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4 }); return 0.2126 * r + 0.7152 * g + 0.0722 * b }
function Make() {
  const [o, setO] = useSaved('qr', DEF)
  const [svg, setSvg] = useState('')
  const [err, setErr] = useState('')
  const set = (p: Partial<typeof DEF>) => setO((x) => ({ ...x, ...p }))
  const data = payload(o)
  const opts = { errorCorrectionLevel: o.level, margin: o.margin, color: { dark: o.fg + 'ff', light: o.clear ? '#ffffff00' : o.bg + 'ff' } } as const
  useEffect(() => { let on = true; if (!data) { setSvg(''); setErr(''); return } QRCode.toString(data, { ...opts, type: 'svg' }).then((s) => { if (on) { setSvg(s); setErr('') } }, () => { if (on) { setSvg(''); setErr('글이 너무 길어서 QR에 담을 수 없어요') } }); return () => { on = false } }, [data, o.level, o.margin, o.fg, o.bg, o.clear])
  const png = async () => { const c = document.createElement('canvas'); await QRCode.toCanvas(c, data, { ...opts, width: o.size }); return new Uint8Array(await (await new Promise<Blob>((ok) => c.toBlob((b) => ok(b!), 'image/png'))).arrayBuffer()) }
  const name = `QR ${(o.kind === 'wifi' ? o.ssid : o.kind === 'contact' ? o.name : o.kind === 'mail' ? o.to : o.text.replace(/^https?:\/\//, '')).slice(0, 30)}`
  const weak = !o.clear && (lum(o.fg) + 0.05) / (lum(o.bg) + 0.05) > 0.33
  return (
    <Bench side={<><Seg wide label="담을 것" value={o.kind} onChange={(kind) => set({ kind })} options={[{ value: 'text', label: '글·링크' }, { value: 'wifi', label: '와이파이' }, { value: 'contact', label: '연락처' }, { value: 'mail', label: '메일' }]} />
      {o.kind === 'text' && <Field label="글이나 링크"><Area autoFocus rows={4} value={o.text} onChange={(e) => set({ text: e.target.value })} /></Field>}
      {o.kind === 'wifi' && <><Field label="와이파이 이름"><Input autoFocus value={o.ssid} onChange={(e) => set({ ssid: e.target.value })} /></Field>{o.auth !== 'nopass' && <Field label="비밀번호"><Input mono value={o.key} onChange={(e) => set({ key: e.target.value })} /></Field>}<Field label="보안"><Select value={o.auth} onChange={(auth) => set({ auth })} options={[{ value: 'WPA', label: 'WPA·WPA2·WPA3' }, { value: 'WEP', label: 'WEP(옛날)' }, { value: 'nopass', label: '비밀번호 없음' }]} /></Field><Tick on={o.hidden} onChange={(hidden) => set({ hidden })} label="숨겨진 와이파이" /></>}
      {o.kind === 'contact' && <>{([['name', '이름'], ['phone', '전화'], ['email', '메일'], ['org', '회사']] as const).map(([k, l]) => <Field key={k} label={l}><Input value={o[k]} onChange={(e) => set({ [k]: e.target.value })} /></Field>)}</>}
      {o.kind === 'mail' && <><Field label="받는 사람"><Input autoFocus value={o.to} onChange={(e) => set({ to: e.target.value })} /></Field><Field label="제목"><Input value={o.subject} onChange={(e) => set({ subject: e.target.value })} /></Field></>}
      <div className="cols2"><Field label="무늬 색"><input type="color" className="colorbox wide" value={o.fg} onChange={(e) => set({ fg: e.target.value })} /></Field><Field label="바탕 색"><input type="color" className="colorbox wide" disabled={o.clear} value={o.bg} onChange={(e) => set({ bg: e.target.value })} /></Field></div><Tick on={o.clear} onChange={(clear) => set({ clear })} label="바탕 투명하게" />
      <Group label="크기"><Range label="크기" min={200} max={2000} step={100} value={o.size} onChange={(size) => set({ size })} show={(n) => `${n}px`} /></Group><Group label="가려져도 읽히는 정도"><Seg wide label="가려져도 읽히는 정도" value={o.level} onChange={(level) => set({ level })} options={[{ value: 'L', label: '7%' }, { value: 'M', label: '15%' }, { value: 'Q', label: '25%' }, { value: 'H', label: '30%' }]} /></Group></>}
      foot={<><Button kind="primary" wide icon={Save} disabled={!svg} onClick={() => void attempt(async () => { const p = await api.files.save({ name: `${name}.png`, data: await png(), ask: true, sub: 'QR' }); if (p) toast('저장했어요', 'ok', { label: '폴더 보기', run: () => void api.files.reveal(p) }) })}>PNG로 저장</Button><div className="cols2 tight"><Button disabled={!svg} onClick={() => void attempt(async () => { await api.files.copyImage(await png()); toast('그림을 복사했어요') })}>복사</Button><Button disabled={!svg} onClick={() => void attempt(async () => { const p = await api.files.save({ name: `${name}.svg`, data: svg, ask: true, sub: 'QR' }); if (p) toast('저장했어요') })}>SVG</Button></div></>}>
      {weak && <p className="note warn">무늬와 바탕 색이 비슷하거나 뒤집혀 있어서 읽히지 않을 수 있어요</p>}
      <div className={o.clear ? 'qrbox checker' : 'qrbox'}>{svg ? <img src={`data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`} alt="만든 QR 코드" /> : <Empty icon={QrCode} title={err || '내용을 채우면 QR이 나와요'} />}</div>
    </Bench>
  )
}
/** 큰 그림에서는 크기를 바꿔 가며 찾아야 잘 읽힌다 */
export async function scanQr(bmp: ImageBitmap): Promise<string | null> {
  for (const side of [1000, 1800, 500, 3000]) {
    const k = Math.min(1, side / Math.max(bmp.width, bmp.height))
    const c = new OffscreenCanvas(Math.max(1, Math.round(bmp.width * k)), Math.max(1, Math.round(bmp.height * k)))
    const g = c.getContext('2d')!
    g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(bmp, 0, 0, c.width, c.height)
    const d = g.getImageData(0, 0, c.width, c.height)
    const r = jsQR(d.data, d.width, d.height, { inversionAttempts: 'attemptBoth' })
    if (r?.data) return r.data
    if (k === 1) break
  }
  return null
}
function Scan({ start }: { start: { paths?: string[]; png?: Uint8Array } | null }) {
  const [got, setGot] = useState<string | null>(null)
  const [none, setNone] = useState(false)
  const read = (p: Promise<ImageBitmap>) => attempt(async () => { setGot(null); setNone(false); const b = await p; const r = await scanQr(b); b.close(); setGot(r); setNone(!r) })
  usePaste((f) => { const i = f.find((x) => x.type.startsWith('image/')); if (i) void read(decode(i)) })
  useEffect(() => { if (start?.png) void read(decode(new Blob([start.png as BlobPart]))); else if (start?.paths?.[0]) void read(readImage(start.paths[0])) }, [start])
  const wifi = useMemo(() => { const m = got && /^WIFI:(.*)$/s.exec(got); if (!m) return null; const f = Object.fromEntries([...m[1].matchAll(/([TSPH]):((?:\\.|[^;\\])*);/g)].map((x) => [x[1], x[2].replace(/\\(.)/g, '$1')])); return f as { T?: string; S?: string; P?: string } }, [got])
  return (
    <div className="narrow stack"><Drop multi={false} exts={IMAGE_EXT} onPaths={(p) => void read(readImage(p[0]))} title="QR이 있는 그림을 놓거나 붙여 넣으세요" hint="화면을 찍어 클립보드에 복사했다면 Ctrl+V" /><div className="row"><Button icon={Crop} onClick={() => void attempt(async () => { const png = await api.files.pasteImage(); if (png) await read(decode(new Blob([png as BlobPart]))); else toast('클립보드에 그림이 없어요', 'bad') })}>클립보드의 그림 읽기</Button></div>
      {none && <p className="note warn">QR을 찾지 못했어요. QR이 크고 또렷하게 나온 그림으로 해 보세요.</p>}
      {got && <Panel title={wifi ? '와이파이' : /^https?:/.test(got) ? '링크' : '내용'} actions={<CopyBtn label="복사" text={wifi?.P ?? got} />}>{wifi ? <dl className="facts wide"><dt>이름</dt><dd className="sel">{wifi.S}</dd><dt>비밀번호</dt><dd className="sel mono">{wifi.P || '없음'}</dd><dt>보안</dt><dd>{wifi.T || '없음'}</dd></dl> : <div className="stack tight"><p className="pre sel">{got}</p>{/^https?:/.test(got) && <div><Button small icon={ExternalLink} onClick={() => void attempt(api.net.openUrl(got))}>브라우저에서 열기</Button><p className="muted small">열기 전에 주소가 맞는지 살펴보세요</p></div>}</div>}</Panel>}</div>
  )
}
export default function Qr() {
  const [tab, setTab] = useState<'make' | 'scan'>('make')
  const [start, setStart] = useState<{ paths?: string[]; png?: Uint8Array } | null>(null)
  usePayload((p) => { if (p.text) return; setTab('scan'); setStart({ paths: p.paths, png: p.png }) })
  return <div className="stack h100"><div><Seg label="할 일" value={tab} onChange={setTab} options={[{ value: 'make', label: '만들기' }, { value: 'scan', label: '읽기' }]} /></div><div className="fill">{tab === 'make' ? <Make /> : <Scan start={start} />}</div></div>
}
