import { useMemo, useState, type ReactNode } from 'react'
import { num } from '@shared/lib/format'
import { Bench, CopyBtn, cx, Input, Panel, Seg } from '../../kit'
import { SLOW, useGuarded } from '../../lib/guard'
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
  const g = useGuarded('regex', { src: o.src, flags: o.flags, text: o.text, to: o.to }, [o.src, o.flags, o.text, o.to])
  const error = g.error?.replace(/^Invalid regular expression: /, '')
  const hits = g.value?.hits ?? []
  const text = g.value?.text ?? o.text
  const marked = useMemo(() => { const out: ReactNode[] = []; let at = 0; hits.slice(0, 2000).forEach((m, i) => { out.push(text.slice(at, m.index)); out.push(<mark key={i} className={cx(i % 2 === 1 && 'alt')}>{m.text || '\u200b'}</mark>); at = m.index + m.text.length }); out.push(text.slice(at)); return out }, [g.value, text])
  const replaced = g.value?.replaced ?? ''
  const shown = hits.filter((m) => m.text).slice(0, 500)
  return (
    <Bench side={<><section className="steps"><h4>자주 쓰는 것</h4>{PRESETS.map(([n, src, flags]) => <button type="button" key={n} onClick={() => setO({ ...o, src, flags })}><b>{n}</b><small className="mono clip">{src}</small></button>)}</section><section><h4 className="sideh">읽는 법</h4><dl className="cheats">{HELP.map(([k, v]) => [<dt key={k} className="mono">{k}</dt>, <dd key={v}>{v}</dd>])}</dl></section></>}>
      <div className={cx('rx-in mono', error && 'bad')}><i>/</i><input autoFocus aria-label="정규식" spellCheck={false} value={o.src} onChange={(e) => setO({ ...o, src: e.target.value })} placeholder="패턴" /><i>/</i><div className="row">{FLAGS.map(([f, n]) => <button type="button" key={f} title={n} aria-label={n} aria-pressed={o.flags.includes(f)} onClick={() => setO({ ...o, flags: o.flags.includes(f) ? o.flags.replace(f, '') : o.flags + f })}>{f}</button>)}</div><CopyBtn text={`/${o.src}/${o.flags}`} /></div>
      {error && <p className="note bad" role="alert">{error}</p>}{g.slow && <p className="note warn">{SLOW}</p>}
      <Panel flush className="fill" title={g.value?.count ? `${num(g.value.count)}곳 찾음` : '시험할 글'}><div className="rx-text mono"><div aria-hidden>{marked}{'\n'}</div><textarea aria-label="시험할 글" spellCheck={false} value={o.text} onChange={(e) => setO({ ...o, text: e.target.value })} onScroll={(e) => { (e.currentTarget.previousElementSibling as HTMLElement).scrollTop = e.currentTarget.scrollTop }} /></div></Panel>
      <Panel flush className="fill" title={<Seg label="결과" value={tab} onChange={setTab} options={[{ value: 'match', label: '찾은 것' }, { value: 'replace', label: '바꾸기' }]} />} actions={<CopyBtn label="복사" text={tab === 'match' ? hits.map((m) => m.text).join('\n') : replaced} />}>
        {tab === 'match' ? shown.length ? <table className="mono"><thead><tr><th>#</th><th>찾은 글</th>{Array.from({ length: shown[0].groups.length }, (_, i) => <th key={i}>{shown[0].names[i] ?? `$${i + 1}`}</th>)}<th className="r">위치</th></tr></thead><tbody>{shown.map((m, i) => <tr key={i}><td>{i + 1}</td><td className="pre">{m.text}</td>{m.groups.map((g, j) => <td key={j} className="pre">{g ?? '-'}</td>)}<td className="r">{m.index}</td></tr>)}</tbody></table> : <p className="empty">맞는 곳이 없어요</p>
          : <div className="stack tight pad h100"><Input mono value={o.to} onChange={(e) => setO({ ...o, to: e.target.value })} placeholder="바꿀 말 ($1로 묶음을 쓸 수 있어요)" aria-label="바꿀 말" /><pre className="mono pre sel fill scroll">{replaced}</pre></div>}
      </Panel>
    </Bench>
  )
}
