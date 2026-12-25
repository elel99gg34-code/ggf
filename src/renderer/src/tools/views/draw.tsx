import { Play, RotateCcw, Shuffle, Users } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { makeLadder, makeTeams, randInt, shuffle, walkLadder, type Ladder } from '@shared/lib/random'
import { Area, Bench, Button, CopyBtn, cx, Empty, Field, Group, Input, Num, Seg, Tick } from '../../kit'
import { useSaved, useTool } from '../../lib/hooks'
import { useApp } from '../../lib/store'

const names = (s: string) => s.split(/[\n,]/).map((x) => x.trim()).filter(Boolean)
const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches
/** 옆 사람과 헷갈리지 않게 색과 선 모양을 함께 바꾼다 */
const INKS = ['var(--c1)', 'var(--c2)', '#5b6fd0', '#c2467e', '#7a8a1f', '#3f97b5']

function LadderTab({ people }: { people: string[] }) {
  const [prizes, setPrizes] = useSaved('draw.prizes', '당첨\n꽝')
  const list = useMemo(() => { const p = names(prizes); return people.map((_, i) => p[i] ?? '꽝') }, [prizes, people])
  const [game, setGame] = useState<{ ladder: Ladder; bottom: string[] } | null>(null)
  const [open, setOpen] = useState<number[]>([])
  const n = Math.min(people.length, 14)
  useEffect(() => { setGame(null); setOpen([]) }, [people.length, prizes])
  const start = () => { setGame({ ladder: makeLadder(n, Math.max(9, n + 4)), bottom: shuffle(list.slice(0, n)) }); setOpen([]) }
  const [W, H, top] = [n * 92, 400, 14]
  const x = (c: number) => 46 + c * 92
  const y = (r: number) => top + (r / (game?.ladder.rows.length ?? 1)) * (H - top * 2)
  const ends = useMemo(() => game && people.slice(0, n).map((_, i) => walkLadder(game.ladder, i)), [game, people, n])
  if (people.length < 2) return <Empty icon={Users} title="두 명 이상 적어 주세요" />
  return (
    <Bench side={<Field label="아래에 놓을 것" hint={`${n}칸에 섞어서 놓아요. 모자라면 꽝으로 채워요.`}><Area rows={7} value={prizes} onChange={(e) => setPrizes(e.target.value)} /></Field>} foot={<><Button kind="primary" wide icon={game ? RotateCcw : Play} onClick={start}>{game ? '새 사다리' : '사다리 만들기'}</Button>{game && <Button wide disabled={open.length === n} onClick={() => setOpen(people.slice(0, n).map((_, i) => i))}>모두 열기</Button>}</>}>
      {!game || !ends ? <Empty title="사다리를 만들고 이름을 눌러 보세요">{people.length > 14 && '사다리는 14명까지예요'}</Empty> : <div className="ladder scroll"><div style={{ width: W, margin: '0 auto' }}>
        <div className="lad-row">{people.slice(0, n).map((p, i) => <button type="button" key={i} title={p} className={cx('clip', open.includes(i) && 'on')} style={{ '--ink': INKS[i % INKS.length] } as React.CSSProperties} onClick={() => setOpen((o) => (o.includes(i) ? o : [...o, i]))}>{p}</button>)}</div>
        <svg width={W} height={H} role="img" aria-label="사다리"><g className="lad-base">{Array.from({ length: n }, (_, c) => <line key={c} x1={x(c)} x2={x(c)} y1={y(0)} y2={y(game.ladder.rows.length)} />)}{game.ladder.rows.map((r, ri) => r.map((on, c) => on && <line key={`${ri}-${c}`} x1={x(c)} x2={x(c + 1)} y1={y(ri + 0.5)} y2={y(ri + 0.5)} />))}</g>
          {open.map((i) => <polyline key={i} className="lad-path" pathLength={1} points={ends[i].path.map(([c, r]) => `${x(c) + ((i % 3) - 1) * 2},${y(r) + ((i % 3) - 1) * 2}`).join(' ')} style={{ stroke: INKS[i % INKS.length], animationDuration: calm() ? '1ms' : '1.6s' }} />)}</svg>
        <div className="lad-row bottom">{game.bottom.map((b, c) => { const who = open.find((i) => ends[i].end === c); return <div key={c} className={cx(who !== undefined && 'on')}><b className="clip" title={b}>{who !== undefined ? b : '?'}</b><small className="clip">{who !== undefined ? people[who] : ' '}</small></div> })}</div>
      </div></div>}
      {open.length === n && ends && <div className="row between note"><span>{people.slice(0, n).map((p, i) => `${p} → ${game!.bottom[ends[i].end]}`).join(', ')}</span><CopyBtn text={people.slice(0, n).map((p, i) => `${p} → ${game!.bottom[ends[i].end]}`).join('\n')} /></div>}
    </Bench>
  )
}
function Wheel({ people }: { people: string[] }) {
  const cv = useRef<HTMLCanvasElement>(null)
  const angle = useRef(0)
  const dark = useApp((s) => s.settings!.theme)
  const [out, setOut] = useState<string[]>([])
  const [drop, setDrop] = useSaved('draw.drop', false)
  const [spin, setSpin] = useState(false)
  const [won, setWon] = useState('')
  const items = people.filter((p) => !out.includes(p))
  const draw = () => {
    const c = cv.current
    if (!c) return
    const S = 440
    const r = devicePixelRatio
    c.width = S * r; c.height = S * r
    const g = c.getContext('2d')!
    g.scale(r, r)
    const css = getComputedStyle(document.documentElement)
    const [mat, deep, blade, on] = ['--mat', '--mat-deep', '--blade', '--on-mat'].map((v) => css.getPropertyValue(v).trim())
    const step = (Math.PI * 2) / Math.max(1, items.length)
    g.translate(S / 2, S / 2)
    items.forEach((t, i) => {
      const a = angle.current + i * step
      const odd = i % 2 === 1
      const last = i === items.length - 1 && items.length % 2 === 1 && items.length > 1
      g.beginPath(); g.moveTo(0, 0); g.arc(0, 0, S / 2 - 6, a, a + step); g.closePath()
      g.fillStyle = last ? blade : odd ? deep : mat
      g.fill(); g.strokeStyle = 'rgb(255 255 255 / .35)'; g.lineWidth = 1; g.stroke()
      g.save(); g.rotate(a + step / 2); g.textAlign = 'right'; g.textBaseline = 'middle'
      g.fillStyle = last ? '#17221d' : on
      g.font = `600 ${items.length > 24 ? 11 : items.length > 12 ? 14 : 17}px Pretendard`
      let s = t; while (g.measureText(s).width > S / 2 - 70 && s.length > 1) s = s.slice(0, -1)
      g.fillText(s === t ? t : s + '…', S / 2 - 22, 0); g.restore()
    })
    g.beginPath(); g.arc(0, 0, 26, 0, 7); g.fillStyle = on; g.fill()
  }
  useEffect(draw)
  useEffect(() => { void document.fonts.ready.then(draw) }, [dark])
  const go = () => {
    if (spin || items.length < 2) return
    const at = randInt(items.length)
    const step = (Math.PI * 2) / items.length
    const from = angle.current
    // 바늘은 위(-90도)에 있다. 고른 칸 안에서도 조금씩 다른 자리에 멈춘다.
    const target = -Math.PI / 2 - (at + 0.15 + (randInt(700) / 1000)) * step
    const turn = target - from + Math.PI * 2 * (5 + Math.ceil((from - target) / (Math.PI * 2)))
    const ms = calm() ? 1 : 4200
    const t0 = performance.now()
    setSpin(true); setWon('')
    const tick = (now: number) => { const p = Math.min(1, (now - t0) / ms); angle.current = from + turn * (1 - (1 - p) ** 4); draw(); if (p < 1) requestAnimationFrame(tick); else { angle.current %= Math.PI * 2; setSpin(false); setWon(items[at]) } }
    requestAnimationFrame(tick)
  }
  const again = () => { if (drop && won) setOut((o) => [...o, won]); setTimeout(go, 0) }
  if (people.length < 2) return <Empty icon={Users} title="두 가지 이상 적어 주세요" />
  return (
    <div className="wheel"><div className="wheel-box"><i className="pin" /><canvas ref={cv} style={{ width: 440, height: 440 }} role="img" aria-label="룰렛" /><button type="button" onClick={again} disabled={spin || items.length < 2} aria-label="돌리기">돌리기</button></div>
      <div className="wheel-out" aria-live="polite"><span className="muted">{spin ? '돌아가는 중' : won ? '뽑혔어요' : '가운데를 누르세요'}</span><strong>{won || ' '}</strong><Tick on={drop} onChange={(v) => { setDrop(v); if (!v) setOut([]) }} label="뽑힌 것은 다음부터 빼기" />{out.length > 0 && <p className="muted small">뺀 것: {out.join(', ')} <button type="button" className="chip" onClick={() => { setOut([]); setWon('') }}>다시 넣기</button></p>}</div></div>
  )
}
function Order({ people }: { people: string[] }) {
  const [n, setN] = useState(1)
  const [res, setRes] = useState<string[]>([])
  const [mode, setMode] = useState<'order' | 'pick' | 'number'>('order')
  const [r, setR] = useSaved('draw.range', { from: 1, to: 45, count: 6, sort: true })
  const go = () => {
    if (mode !== 'number') return setRes(shuffle(people).slice(0, mode === 'pick' ? n : undefined))
    const [a, b] = [Math.min(r.from, r.to), Math.max(r.from, r.to)]
    const got = new Set<number>()
    while (got.size < Math.min(r.count, b - a + 1)) got.add(a + randInt(b - a + 1))
    setRes([...got].sort((x, y) => (r.sort ? x - y : 0)).map(String))
  }
  return (
    <Bench side={<><Seg wide label="뽑는 방법" value={mode} onChange={(m) => { setMode(m); setRes([]) }} options={[{ value: 'order', label: '순서' }, { value: 'pick', label: '몇 명만' }, { value: 'number', label: '숫자' }]} />
      {mode === 'pick' && <Field label="뽑을 사람 수"><Num buttons value={n} min={1} max={Math.max(1, people.length)} onChange={setN} /></Field>}
      {mode === 'number' && <><div className="cols2"><Field label="부터"><Num value={r.from} min={-1e9} max={1e9} onChange={(from) => setR({ ...r, from: Math.round(from) })} /></Field><Field label="까지"><Num value={r.to} min={-1e9} max={1e9} onChange={(to) => setR({ ...r, to: Math.round(to) })} /></Field></div><Field label="몇 개"><Num buttons value={r.count} min={1} max={500} onChange={(count) => setR({ ...r, count: Math.round(count) })} /></Field><Tick on={r.sort} onChange={(sort) => setR({ ...r, sort })} label="작은 수부터 늘어놓기" /></>}</>}
      foot={<Button kind="primary" wide icon={Shuffle} disabled={mode !== 'number' && people.length < 2} onClick={go}>{res.length ? '다시 뽑기' : '뽑기'}</Button>}>
      {res.length ? <><ol className={cx('drawn', mode)} key={res.join()}>{res.map((x, i) => <li key={i} style={{ animationDelay: `${Math.min(i * 60, 900)}ms` }}>{mode === 'order' && <i>{i + 1}</i>}<strong>{x}</strong></li>)}</ol><div><CopyBtn label="결과 복사" text={res.map((x, i) => (mode === 'order' ? `${i + 1}. ${x}` : x)).join('\n')} /></div></> : <Empty title={mode === 'number' ? '숫자를 뽑아 볼까요?' : people.length < 2 ? '이름을 두 개 이상 적어 주세요' : `${people.length}명 가운데 뽑아요`} />}
    </Bench>
  )
}
function Teams({ people }: { people: string[] }) {
  const [by, setBy] = useState<'teams' | 'size'>('teams')
  const [n, setN] = useState(2)
  const [res, setRes] = useState<string[][]>([])
  const teams = Math.max(1, Math.min(people.length, by === 'teams' ? n : Math.ceil(people.length / n)))
  return (
    <Bench side={<Group label="나누는 기준"><Seg wide label="나누는 기준" value={by} onChange={setBy} options={[{ value: 'teams', label: '팀 수' }, { value: 'size', label: '한 팀 인원' }]} /><Num buttons aria-label="수" value={n} min={1} max={50} onChange={setN} unit={by === 'teams' ? '팀' : '명'} /></Group>} foot={<Button kind="primary" wide icon={Shuffle} disabled={people.length < 2} onClick={() => setRes(makeTeams(people, teams))}>{res.length ? '다시 나누기' : `${teams}팀으로 나누기`}</Button>}>
      {res.length ? <><div className="teams">{res.map((t, i) => <section key={i}><h4>{i + 1}팀 <small>{t.length}명</small></h4><ul>{t.map((p, j) => <li key={j}>{p}</li>)}</ul></section>)}</div><div><CopyBtn label="결과 복사" text={res.map((t, i) => `${i + 1}팀: ${t.join(', ')}`).join('\n')} /></div></> : <Empty icon={Users} title={people.length < 2 ? '이름을 두 개 이상 적어 주세요' : `${people.length}명을 나눠요`} />}
    </Bench>
  )
}
export default function Draw() {
  useTool()
  const [tab, setTab] = useSaved<'ladder' | 'wheel' | 'order' | 'team'>('draw.tab', 'ladder')
  const [text, setText] = useSaved('draw.names', '민지\n준호\n서연\n도윤')
  const [add, setAdd] = useState('')
  const people = useMemo(() => names(text), [text])
  return (
    <div className="draw h100"><aside className="draw-names"><Field label={`참가자 ${people.length}`} hint="한 줄에 하나씩, 또는 쉼표로"><Area value={text} onChange={(e) => setText(e.target.value)} aria-label="참가자" /></Field>
      <form className="row" onSubmit={(e) => { e.preventDefault(); if (add.trim()) setText(`${text.trimEnd()}${text.trim() ? '\n' : ''}${add.trim()}`); setAdd('') }}><Input value={add} onChange={(e) => setAdd(e.target.value)} placeholder="이름 넣고 Enter" aria-label="참가자 넣기" /></form></aside>
      <div className="stack fill h100"><div><Seg label="방법" value={tab} onChange={setTab} options={[{ value: 'ladder', label: '사다리 타기' }, { value: 'wheel', label: '룰렛' }, { value: 'order', label: '순서·추첨' }, { value: 'team', label: '팀 나누기' }]} /></div>
        <div className="fill">{tab === 'ladder' ? <LadderTab people={people} /> : tab === 'wheel' ? <Wheel key={text} people={people} /> : tab === 'order' ? <Order people={people} /> : <Teams people={people} />}</div></div></div>
  )
}
