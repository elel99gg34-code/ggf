import { ArrowDownUp } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { ago } from '@shared/lib/format'
import { md5 } from '../parts/md5'
import { Area, Button, CopyBtn, cx, Field, Input, Panel, Seg, Tick } from '../../kit'
import { usePayload, useSaved } from '../../lib/hooks'

const enc = new TextEncoder()
const b64 = (u: Uint8Array) => { let s = ''; for (let i = 0; i < u.length; i += 8192) s += String.fromCharCode(...u.subarray(i, i + 8192)); return btoa(s) }
const un64 = (s: string) => { const t = s.replace(/\s/g, '').replace(/^data:[^,]*,/, '').replace(/-/g, '+').replace(/_/g, '/'); return Uint8Array.from(atob(t.padEnd(Math.ceil(t.length / 4) * 4, '=')), (c) => c.charCodeAt(0)) }
const text = (u: Uint8Array) => new TextDecoder('utf-8', { fatal: true }).decode(u)
const hex = (u: Uint8Array) => [...u].map((b) => b.toString(16).padStart(2, '0')).join('')
type Codec = { name: string; enc: (s: string, url: boolean) => string; dec: (s: string) => string; bad: string }
const CODECS: Record<string, Codec> = {
  base64: { name: 'Base64', enc: (s, url) => { const r = b64(enc.encode(s)); return url ? r.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '') : r }, dec: (s) => text(un64(s)), bad: 'Base64가 아니거나 글이 아닌 자료예요' },
  url: { name: 'URL', enc: (s) => encodeURIComponent(s), dec: (s) => decodeURIComponent(s.replace(/\+/g, ' ')), bad: '% 뒤의 값이 올바르지 않아요' },
  html: { name: 'HTML', enc: (s) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`.replace('&#38;', '&amp;').replace('&#60;', '&lt;').replace('&#62;', '&gt;').replace('&#34;', '&quot;')), dec: (s) => new DOMParser().parseFromString(s, 'text/html').documentElement.textContent ?? '', bad: '' },
  unicode: { name: '유니코드', enc: (s) => [...s].map((c) => (c.codePointAt(0)! < 128 ? c : c.length > 1 ? `\\u${c.charCodeAt(0).toString(16)}\\u${c.charCodeAt(1).toString(16)}` : `\\u${c.charCodeAt(0).toString(16).padStart(4, '0')}`)).join(''), dec: (s) => s.replace(/\\u\{([0-9a-f]+)\}|\\u([0-9a-f]{4})|&#x([0-9a-f]+);|&#(\d+);/gi, (_, a: string, b: string, c: string, d: string) => (b ? String.fromCharCode(parseInt(b, 16)) : String.fromCodePoint(d ? Number(d) : parseInt(a ?? c, 16)))), bad: '' },
  hex: { name: '16진수', enc: (s) => hex(enc.encode(s)).replace(/(..)(?=.)/g, '$1 '), dec: (s) => { const t = s.replace(/0x|[\s,:]/gi, ''); if (/[^0-9a-f]/i.test(t) || t.length % 2) throw new Error(); return text(Uint8Array.from(t.match(/../g) ?? [], (x) => parseInt(x, 16))) }, bad: '16진수가 아니거나 글이 아닌 자료예요' },
  binary: { name: '2진수', enc: (s) => [...enc.encode(s)].map((b) => b.toString(2).padStart(8, '0')).join(' '), dec: (s) => { const t = s.replace(/\s/g, ''); if (/[^01]/.test(t) || t.length % 8) throw new Error(); return text(Uint8Array.from(t.match(/.{8}/g) ?? [], (x) => parseInt(x, 2))) }, bad: '여덟 자리씩 끊어지는 0과 1이 아니에요' },
}
function Convert({ init }: { init: string }) {
  const [kind, setKind] = useSaved('encode.kind', 'base64')
  const [dir, setDir] = useState<'enc' | 'dec'>('enc')
  const [src, setSrc] = useState(init)
  const [safe, setSafe] = useState(false)
  useEffect(() => { if (init) setSrc(init) }, [init])
  const c = CODECS[kind] ?? CODECS.base64
  const r = useMemo(() => { if (!src) return { v: '' }; try { return { v: dir === 'enc' ? c.enc(src, safe) : c.dec(src) } } catch { return { v: '', e: c.bad } } }, [src, dir, c, safe])
  return <><div className="row wrap between"><Seg label="종류" value={kind} onChange={setKind} options={Object.entries(CODECS).map(([value, x]) => ({ value, label: x.name }))} /><div className="row">{kind === 'base64' && dir === 'enc' && <Tick on={safe} onChange={setSafe} label="URL에 넣을 수 있게" />}<Seg label="방향" value={dir} onChange={setDir} options={[{ value: 'enc', label: '바꾸기' }, { value: 'dec', label: '되돌리기' }]} /></div></div>
    <div className="two-up fill"><Panel flush title={dir === 'enc' ? '글' : c.name}><Area mono autoFocus aria-label="넣을 글" value={src} onChange={(e) => setSrc(e.target.value)} placeholder={dir === 'enc' ? '바꿀 글' : '되돌릴 값'} /></Panel>
      <Button className="swap" icon={ArrowDownUp} aria-label="맞바꾸기" title="맞바꾸기" disabled={!r.v} onClick={() => { setSrc(r.v); setDir(dir === 'enc' ? 'dec' : 'enc') }} />
      <Panel flush title={dir === 'enc' ? c.name : '글'} actions={<CopyBtn label="복사" text={r.v} />}><Area mono readOnly aria-label="결과" value={r.v} />{r.e && <p className="note bad underarea" role="alert">{r.e}</p>}</Panel></div></>
}
const ALGOS = ['MD5', 'SHA-1', 'SHA-256', 'SHA-384', 'SHA-512']
function Hash() {
  const [src, setSrc] = useState('')
  const [key, setKey] = useState('')
  const [up, setUp] = useState(false)
  const [out, setOut] = useState<[string, string][]>([])
  useEffect(() => {
    let on = true
    void (async () => {
      const d = enc.encode(src)
      const k = enc.encode(key)
      const rows = await Promise.all(ALGOS.map(async (a): Promise<[string, string]> => {
        if (a === 'MD5') return [key ? 'HMAC-MD5' : a, hex(key ? hmacMd5(k, d) : md5(d))]
        if (!key) return [a, hex(new Uint8Array(await crypto.subtle.digest(a, d)))]
        const ck = await crypto.subtle.importKey('raw', k, { name: 'HMAC', hash: a }, false, ['sign'])
        return [`HMAC-${a}`, hex(new Uint8Array(await crypto.subtle.sign('HMAC', ck, d)))]
      }))
      if (on) setOut(rows)
    })()
    return () => { on = false }
  }, [src, key])
  return <div className="stack"><Field label="글"><Area mono autoFocus rows={5} value={src} onChange={(e) => setSrc(e.target.value)} /></Field><div className="row"><Input mono className="grow" value={key} onChange={(e) => setKey(e.target.value)} placeholder="비밀 키(넣으면 HMAC)" aria-label="비밀 키" /><Tick on={up} onChange={setUp} label="대문자로" /></div>
    <div className="list out">{out.map(([n, v]) => { const t = up ? v.toUpperCase() : v; return <div className="outrow" key={n}><span>{n}</span><strong className="sel mono small">{t}</strong><CopyBtn text={t} /></div> })}</div><p className="muted small">파일의 해시는 <b>파일 지문</b> 도구에서 확인하세요. MD5와 SHA-1은 보안용으로 쓰지 마세요.</p></div>
}
function hmacMd5(key: Uint8Array, data: Uint8Array) {
  const k = new Uint8Array(64)
  k.set(key.length > 64 ? md5(key) : key)
  const cat = (a: Uint8Array, b: Uint8Array) => { const r = new Uint8Array(a.length + b.length); r.set(a); r.set(b, a.length); return r }
  return md5(cat(k.map((b) => b ^ 0x5c), md5(cat(k.map((b) => b ^ 0x36), data))))
}
const CLAIM: Record<string, string> = { exp: '만료', iat: '발급', nbf: '시작', auth_time: '로그인' }
function Jwt() {
  const [src, setSrc] = useState('')
  const r = useMemo(() => {
    const t = src.trim().replace(/^Bearer\s+/i, '')
    if (!t) return null
    try { const [h, p] = t.split('.'); return { head: JSON.parse(text(un64(h))) as Record<string, unknown>, body: JSON.parse(text(un64(p))) as Record<string, unknown> } } catch { return { error: 'JWT가 아니에요. 점 두 개로 나뉜 값이어야 해요' } }
  }, [src])
  const times = r?.body ? Object.entries(CLAIM).filter(([k]) => typeof r.body![k] === 'number').map(([k, n]) => [n, (r.body![k] as number) * 1000] as const) : []
  const exp = r?.body && typeof r.body.exp === 'number' ? r.body.exp * 1000 : null
  return <div className="stack"><Field label="JWT" hint="이 컴퓨터 안에서만 풀어요. 서명이 맞는지는 확인하지 않아요."><Area mono autoFocus rows={5} value={src} onChange={(e) => setSrc(e.target.value)} placeholder="eyJhbGciOi..." /></Field>
    {r?.error && <p className="note bad" role="alert">{r.error}</p>}{r?.body && <>{exp && <p className={cx('note', exp < Date.now() && 'bad')}>{exp < Date.now() ? `${ago(exp)}에 만료됐어요` : `${new Date(exp).toLocaleString('ko-KR')}까지 쓸 수 있어요`}</p>}
      <div className="cols2">{([['머리(header)', r.head], ['내용(payload)', r.body]] as const).map(([n, v]) => <Panel key={n} title={n} actions={<CopyBtn text={JSON.stringify(v, null, 2)} />}><pre className="mono small pre">{JSON.stringify(v, null, 2)}</pre></Panel>)}</div>
      {times.length > 0 && <dl className="facts wide">{times.map(([n, t]) => [<dt key={n}>{n}</dt>, <dd key={n + 'v'}>{new Date(t).toLocaleString('ko-KR')}</dd>])}</dl>}</>}</div>
}
export default function Encode() {
  const [tab, setTab] = useSaved<'conv' | 'hash' | 'jwt'>('encode.tab', 'conv')
  const [init, setInit] = useState('')
  usePayload((p) => { if (p.text) { setInit(p.text); setTab('conv') } })
  return <div className="stack h100"><div><Seg label="할 일" value={tab} onChange={setTab} options={[{ value: 'conv', label: '변환' }, { value: 'hash', label: '해시·HMAC' }, { value: 'jwt', label: 'JWT' }]} /></div>{tab === 'conv' ? <Convert init={init} /> : tab === 'hash' ? <Hash /> : <Jwt />}</div>
}
