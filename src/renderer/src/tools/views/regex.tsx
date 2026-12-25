import { useMemo, useState, type ReactNode } from 'react'
import { num } from '@shared/lib/format'
import { Bench, CopyBtn, cx, Input, Panel, Seg } from '../../kit'
import { usePayload, useSaved } from '../../lib/hooks'

const FLAGS: [string, string][] = [['g', '모두'], ['i', '대소문자 무시'], ['m', '줄마다 ^ $'], ['s', '.이 줄바꿈도'], ['u', '유니코드']]
const PRESETS: [string, string, string][] = [
  ['휴대폰 번호', '01[016789]-?\\d{3,4}-?\\d{4}', 'g'], ['이메일', '[\\w.+-]+@[\\w-]+(?:\\.[\\w-]+)+', 'g'], ['웹 주소', 'https?://[^\\s<>"\']+', 'g'], ['날짜', '(\\d{4})[-./](\\d{1,2})[-./](\\d{1,2})', 'g'], ['한글만', '[가-힣]+', 'g'], ['금액', '\\d{1,3}(?:,\\d{3})+|\\d+(?=원)', 'g'], ['괄호 안', '\\(([^)]*)\\)', 'g'], ['빈 줄', '^\\s*$\\n?', 'gm'],
]
const HELP: [string, string][] = [['\\d  \\w  \\s', '숫자, 글자, 공백'], ['.', '아무 글자나 하나'], ['*  +  ?', '0번 이상, 1번 이상, 있거나 없거나'], ['{2,4}', '2번에서 4번'], ['[abc]  [^abc]', '이 가운데 하나, 이것 말고'], ['(…)  (?<이름>…)', '묶음, 이름 붙인 묶음'], ['a|b', 'a 또는 b'], ['^  $  \\b', '처음, 끝, 낱말 경계'], ['(?=…)  (?!…)', '뒤에 이것이 있음, 없음'], ['$1  $<이름>', '바꿀 말에서 묶음 쓰기']]
export default function RegexTool() {
  const [o, setO] = useSaved('regex', { src: '(\\d{4})[-./](\\d{1,2})[-./](\\d{1,2})', flags: 'g', to: '$1년 $2월 $3일', text: '회의는 2026-12-28, 마감은 2027.1.15예요.\n지난번은 2025/11/3이었어요.' })
  const [tab, setTab] = useState<'match' | 'replace'>('match')
  usePayload((p) => { if (p.text) setO((x) => ({ ...x, text: p.text! })) })
  const r = useMemo(() => {
    if (!o.src) return { hits: [] as RegExpExecArray[] }
    try {
      const re = new RegExp(o.src, o.flags)
      const hits: RegExpExecArray[] = []
      const t0 = performance.now()
      if (re.global) { let m: RegExpExecArray | null; while ((m = re.exec(o.text)) && hits.length < 5000) { hits.push(m); if (!m[0]) re.lastIndex++; if (performance.now() - t0 > 1500) return { hits, slow: true, re } } } else { const m = re.exec(o.text); if (m) hits.push(m) }
      return { hits, re }
    } catch (e) { return { hits: [] as RegExpExecArray[], error: (e as Error).message.replace(/^Invalid regular expression: /, '') } }
  }, [o.src, o.flags, o.text])
  const marked = useMemo(() => { const out: ReactNode[] = []; let at = 0; r.hits.slice(0, 2000).forEach((m, i) => { out.push(o.text.slice(at, m.index)); out.push(<mark key={i} className={cx(i % 2 === 1 && 'alt')}>{m[0] || '\u200b'}</mark>); at = m.index + m[0].length }); out.push(o.text.slice(at)); return out }, [r, o.text])
  const replaced = useMemo(() => { try { return r.re ? o.text.replace(r.re, o.to) : '' } catch { return '' } }, [r, o.to, o.text])
  const shown = r.hits.filter((m) => m[0]).slice(0, 500)
  return (
    <Bench side={<><section className="steps"><h4>자주 쓰는 것</h4>{PRESETS.map(([n, src, flags]) => <button type="button" key={n} onClick={() => setO({ ...o, src, flags })}><b>{n}</b><small className="mono clip">{src}</small></button>)}</section><section><h4 className="sideh">읽는 법</h4><dl className="cheats">{HELP.map(([k, v]) => [<dt key={k} className="mono">{k}</dt>, <dd key={v}>{v}</dd>])}</dl></section></>}>
      <div className={cx('rx-in mono', r.error && 'bad')}><i>/</i><input autoFocus aria-label="정규식" spellCheck={false} value={o.src} onChange={(e) => setO({ ...o, src: e.target.value })} placeholder="패턴" /><i>/</i><div className="row">{FLAGS.map(([f, n]) => <button type="button" key={f} title={n} aria-label={n} aria-pressed={o.flags.includes(f)} onClick={() => setO({ ...o, flags: o.flags.includes(f) ? o.flags.replace(f, '') : o.flags + f })}>{f}</button>)}</div><CopyBtn text={`/${o.src}/${o.flags}`} /></div>
      {r.error && <p className="note bad" role="alert">{r.error}</p>}{r.slow && <p className="note warn">패턴이 너무 오래 걸려서 도중에 멈췄어요. 겹친 반복(예: (a+)+)이 있는지 살펴보세요.</p>}
      <Panel flush className="fill" title={r.hits.length ? `${num(r.hits.length)}곳 찾음` : '시험할 글'}><div className="rx-text mono"><div aria-hidden>{marked}{'\n'}</div><textarea aria-label="시험할 글" spellCheck={false} value={o.text} onChange={(e) => setO({ ...o, text: e.target.value })} onScroll={(e) => { (e.currentTarget.previousElementSibling as HTMLElement).scrollTop = e.currentTarget.scrollTop }} /></div></Panel>
      <Panel flush className="fill" title={<Seg label="결과" value={tab} onChange={setTab} options={[{ value: 'match', label: '찾은 것' }, { value: 'replace', label: '바꾸기' }]} />} actions={<CopyBtn label="복사" text={tab === 'match' ? r.hits.map((m) => m[0]).join('\n') : replaced} />}>
        {tab === 'match' ? shown.length ? <table className="mono"><thead><tr><th>#</th><th>찾은 글</th>{Array.from({ length: shown[0].length - 1 }, (_, i) => <th key={i}>{Object.keys(shown[0].groups ?? {})[i] ?? `$${i + 1}`}</th>)}<th className="r">위치</th></tr></thead><tbody>{shown.map((m, i) => <tr key={i}><td>{i + 1}</td><td className="pre">{m[0]}</td>{m.slice(1).map((g, j) => <td key={j} className="pre">{g ?? '-'}</td>)}<td className="r">{m.index}</td></tr>)}</tbody></table> : <p className="empty">맞는 곳이 없어요</p>
          : <div className="stack tight pad h100"><Input mono value={o.to} onChange={(e) => setO({ ...o, to: e.target.value })} placeholder="바꿀 말 ($1로 묶음을 쓸 수 있어요)" aria-label="바꿀 말" /><pre className="mono pre sel fill scroll">{replaced}</pre></div>}
      </Panel>
    </Bench>
  )
}
