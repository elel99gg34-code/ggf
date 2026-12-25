import { Plus, Send, Trash2, X } from 'lucide-react'
import { useMemo, useRef, useState } from 'react'
import { bytes, num } from '@shared/lib/format'
import type { HttpRequest, HttpResponse } from '@shared/types'
import { Area, Button, CopyBtn, cx, Empty, IconBtn, Input, Panel, Seg, Select } from '../../kit'
import { api } from '../../lib/bridge'
import { usePayload, useSaved } from '../../lib/hooks'
import { toast } from '../../lib/store'

const METHODS = ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'HEAD', 'OPTIONS'].map((value) => ({ value, label: value }))
/** 브라우저나 문서에서 복사한 curl 명령을 읽는다 */
export function fromCurl(cmd: string): HttpRequest | null {
  if (!/^\s*curl\s/.test(cmd)) return null
  const args = [...cmd.replace(/\\\r?\n|\^\r?\n/g, ' ').matchAll(/\$?'((?:[^'\\]|\\.)*)'|"((?:[^"\\]|\\.)*)"|(\S+)/g)].map((m) => (m[1] ?? m[2]?.replace(/\\(["\\$`])/g, '$1') ?? m[3]))
  const r: HttpRequest = { method: '', url: '', headers: [], body: '' }
  for (let i = 1; i < args.length; i++) {
    const a = args[i]
    if (a === '-X' || a === '--request') r.method = args[++i].toUpperCase()
    else if (a === '-H' || a === '--header') { const [k, ...v] = args[++i].split(':'); r.headers.push([k.trim(), v.join(':').trim()]) }
    else if (/^(-d|--data(-raw|-binary|-ascii|-urlencode)?|--json)$/.test(a)) { r.body += (r.body ? '&' : '') + args[++i]; if (a === '--json') r.headers.push(['Content-Type', 'application/json']) }
    else if (a === '-u' || a === '--user') r.headers.push(['Authorization', `Basic ${btoa(args[++i])}`])
    else if (a === '-b' || a === '--cookie') r.headers.push(['Cookie', args[++i]])
    else if (a === '-A' || a === '--user-agent') r.headers.push(['User-Agent', args[++i]])
    else if (a === '-I' || a === '--head') r.method = 'HEAD'
    else if (/^(-o|--output|-m|--max-time|-x|--proxy|-e|--referer)$/.test(a)) i++
    else if (!a.startsWith('-')) r.url = a
    else if (a === '--url') r.url = args[++i]
  }
  r.method ||= r.body ? 'POST' : 'GET'
  if (r.body && !r.headers.some(([k]) => /content-type/i.test(k))) r.headers.push(['Content-Type', 'application/x-www-form-urlencoded'])
  return r.url ? r : null
}
const q = (s: string) => `'${s.replace(/'/g, `'\\''`)}'`
const toCurl = (r: HttpRequest) => ['curl', r.method !== 'GET' && `-X ${r.method}`, q(r.url), ...r.headers.filter(([k]) => k).map(([k, v]) => `-H ${q(`${k}: ${v}`)}`), r.body && !['GET', 'HEAD'].includes(r.method) && `-d ${q(r.body)}`].filter(Boolean).join(' ')

export default function Http() {
  const [r, setR] = useSaved<HttpRequest>('http.req', { method: 'GET', url: 'https://api.github.com/zen', headers: [], body: '' })
  // 주소에 열쇠가 섞여 있을 수 있어 기록에는 요청 방법과 주소만 남긴다
  const [past, setPast] = useSaved<{ method: string; url: string }[]>('http.past', [])
  const [tab, setTab] = useState<'headers' | 'body'>('headers')
  const [view, setView] = useState<'body' | 'headers'>('body')
  const [res, setRes] = useState<HttpResponse | null>(null)
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)
  const seq = useRef(0)
  usePayload((p) => { if (p.text) setR((x) => fromCurl(p.text!) ?? { ...x, url: p.text!.trim() }) })
  const send = async () => {
    if (!r.url.trim()) return
    const n = ++seq.current
    setBusy(true); setErr('')
    try { const got = await api.net.request(r); if (n !== seq.current) return; setRes(got); setPast((l) => [{ method: r.method, url: r.url }, ...l.filter((x) => x.url !== r.url || x.method !== r.method)].slice(0, 15)) } catch (e) { if (n === seq.current) { setRes(null); setErr(/abort|timeout/i.test((e as Error).message) ? '30초 동안 응답이 없어요' : (e as Error).message) } } finally { if (n === seq.current) setBusy(false) }
  }
  const pretty = useMemo(() => { if (!res) return ''; try { return JSON.stringify(JSON.parse(res.body), null, 2) } catch { return res.body } }, [res])
  const setHeader = (i: number, h: [string, string]) => setR({ ...r, headers: r.headers.map((x, j) => (j === i ? h : x)) })
  const asJson = () => { if (!r.headers.some(([k]) => /content-type/i.test(k))) setR({ ...r, headers: [...r.headers, ['Content-Type', 'application/json']] }) }
  return (
    <div className="stack h100">
      <form className="row" onSubmit={(e) => { e.preventDefault(); void send() }}><Select aria-label="방법" className="method" value={r.method} onChange={(method) => { setR({ ...r, method }); if (/POST|PUT|PATCH/.test(method)) setTab('body') }} options={METHODS} />
        <Input mono autoFocus className="grow" list="http-past" value={r.url} aria-label="주소" placeholder="https://… 또는 curl 명령 붙여넣기" onChange={(e) => setR({ ...r, url: e.target.value })} onPaste={(e) => { const c = fromCurl(e.clipboardData.getData('text')); if (c) { e.preventDefault(); setR(c); if (c.body) setTab('body'); toast('curl 명령을 읽었어요') } }} /><datalist id="http-past">{past.map((p) => <option key={p.method + p.url} value={p.url}>{p.method}</option>)}</datalist>
        <Button kind="primary" type="submit" icon={Send} busy={busy}>보내기</Button></form>
      <Panel flush className="httpreq" title={<Seg label="요청" value={tab} onChange={setTab} options={[{ value: 'headers', label: `머리말${r.headers.length ? ` ${r.headers.length}` : ''}` }, { value: 'body', label: '본문' }]} />} actions={<><CopyBtn label="curl로 복사" text={() => toCurl(r)} /></>}>
        {tab === 'headers' ? <div className="stack tight pad">{r.headers.map(([k, v], i) => <div className="row" key={i}><Input mono list="http-names" value={k} onChange={(e) => setHeader(i, [e.target.value, v])} placeholder="이름" aria-label="머리말 이름" /><Input mono className="grow2" value={v} onChange={(e) => setHeader(i, [k, e.target.value])} placeholder="값" aria-label="머리말 값" /><IconBtn icon={X} label="빼기" onClick={() => setR({ ...r, headers: r.headers.filter((_, j) => j !== i) })} /></div>)}<datalist id="http-names">{['Authorization', 'Content-Type', 'Accept', 'User-Agent', 'X-API-Key', 'Cookie'].map((n) => <option key={n} value={n} />)}</datalist><div><Button small icon={Plus} onClick={() => setR({ ...r, headers: [...r.headers, ['', '']] })}>머리말 넣기</Button></div></div>
          : <Area mono aria-label="본문" value={r.body} onChange={(e) => { setR({ ...r, body: e.target.value }) }} onBlur={() => { if (/^\s*[{[]/.test(r.body)) asJson() }} placeholder='{"name": "뚝딱"}' disabled={['GET', 'HEAD'].includes(r.method)} />}</Panel>
      <Panel flush className="fill" title={res ? <div className="row"><span className={cx('tag', res.status < 300 ? 'ok' : res.status < 400 ? 'warn' : 'no')}>{res.status} {res.statusText}</span><span className="muted small tnum">{num(res.ms)}ms, {bytes(res.bytes)}</span></div> : '응답'} actions={res && <><Seg label="응답 보기" value={view} onChange={setView} options={[{ value: 'body', label: '본문' }, { value: 'headers', label: `머리말 ${res.headers.length}` }]} /><CopyBtn text={view === 'body' ? pretty : res.headers.map((h) => h.join(': ')).join('\n')} /></>}>
        {err ? <Empty title="응답을 받지 못했어요">{err}</Empty> : !res ? <Empty icon={Send} title="요청을 보내면 여기에 응답이 나와요">{past.length > 0 && <div className="row wrap">{past.slice(0, 5).map((p) => <button type="button" className="chip clip" key={p.method + p.url} onClick={() => setR({ ...r, method: p.method, url: p.url })}>{p.method} {p.url.replace(/^https?:\/\//, '').slice(0, 40)}</button>)}<IconBtn icon={Trash2} size={14} label="기록 지우기" onClick={() => setPast([])} /></div>}</Empty>
          : view === 'headers' ? <table className="mono small"><tbody>{res.headers.map(([k, v], i) => <tr key={i}><td className="muted">{k}</td><td className="pre">{v}</td></tr>)}</tbody></table> : res.binary ? <Empty title="글이 아닌 응답이에요">{bytes(res.bytes)}</Empty> : <pre className="mono pre sel pad small">{pretty.slice(0, 500000) || '(빈 응답)'}</pre>}</Panel>
    </div>
  )
}
