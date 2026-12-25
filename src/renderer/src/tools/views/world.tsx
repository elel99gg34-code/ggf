import { Plus, X } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Button, CopyBtn, cx, Dialog, IconBtn, Input } from '../../kit'
import { useNow, useSaved } from '../../lib/hooks'

const CITIES: [zone: string, name: string, country: string][] = [
  ['Asia/Seoul', '서울', '대한민국'], ['Asia/Tokyo', '도쿄', '일본'], ['Asia/Shanghai', '베이징·상하이', '중국'], ['Asia/Hong_Kong', '홍콩', '홍콩'], ['Asia/Taipei', '타이베이', '대만'], ['Asia/Singapore', '싱가포르', '싱가포르'], ['Asia/Manila', '마닐라', '필리핀'], ['Asia/Ho_Chi_Minh', '호찌민·하노이', '베트남'], ['Asia/Bangkok', '방콕', '태국'],
  ['Asia/Jakarta', '자카르타', '인도네시아'], ['Asia/Makassar', '발리', '인도네시아'], ['Asia/Kuala_Lumpur', '쿠알라룸푸르', '말레이시아'], ['Asia/Ulaanbaatar', '울란바토르', '몽골'], ['Asia/Kolkata', '뉴델리·벵갈루루', '인도'], ['Asia/Tashkent', '타슈켄트', '우즈베키스탄'], ['Asia/Dubai', '두바이', '아랍에미리트'], ['Asia/Riyadh', '리야드', '사우디아라비아'], ['Asia/Jerusalem', '텔아비브', '이스라엘'],
  ['Europe/Istanbul', '이스탄불', '튀르키예'], ['Europe/Moscow', '모스크바', '러시아'], ['Europe/Kyiv', '키이우', '우크라이나'], ['Europe/Athens', '아테네', '그리스'], ['Europe/Helsinki', '헬싱키', '핀란드'], ['Europe/Berlin', '베를린·프랑크푸르트', '독일'], ['Europe/Paris', '파리', '프랑스'], ['Europe/Rome', '로마', '이탈리아'], ['Europe/Madrid', '마드리드·바르셀로나', '스페인'], ['Europe/Amsterdam', '암스테르담', '네덜란드'], ['Europe/Zurich', '취리히', '스위스'], ['Europe/Vienna', '빈', '오스트리아'], ['Europe/Prague', '프라하', '체코'], ['Europe/Budapest', '부다페스트', '헝가리'], ['Europe/Warsaw', '바르샤바', '폴란드'], ['Europe/Stockholm', '스톡홀름', '스웨덴'], ['Europe/London', '런던', '영국'], ['Europe/Dublin', '더블린', '아일랜드'], ['Europe/Lisbon', '리스본', '포르투갈'],
  ['Africa/Cairo', '카이로', '이집트'], ['Africa/Johannesburg', '요하네스버그', '남아프리카공화국'], ['Africa/Nairobi', '나이로비', '케냐'], ['America/New_York', '뉴욕·보스턴', '미국 동부'], ['America/Toronto', '토론토', '캐나다'], ['America/Chicago', '시카고·댈러스', '미국 중부'], ['America/Denver', '덴버', '미국 산악'], ['America/Los_Angeles', '로스앤젤레스·샌프란시스코', '미국 서부'], ['America/Vancouver', '밴쿠버', '캐나다'], ['America/Anchorage', '앵커리지', '미국 알래스카'], ['Pacific/Honolulu', '호놀룰루', '미국 하와이'], ['America/Mexico_City', '멕시코시티', '멕시코'], ['America/Sao_Paulo', '상파울루', '브라질'], ['America/Argentina/Buenos_Aires', '부에노스아이레스', '아르헨티나'], ['America/Santiago', '산티아고', '칠레'],
  ['Australia/Sydney', '시드니·멜버른', '호주'], ['Australia/Brisbane', '브리즈번', '호주'], ['Australia/Perth', '퍼스', '호주'], ['Pacific/Auckland', '오클랜드', '뉴질랜드'], ['Pacific/Guam', '괌', '미국'], ['UTC', '협정 세계시(UTC)', '기준'],
]
const fmts = new Map<string, Intl.DateTimeFormat>()
/** 어떤 순간이 그 도시에서 몇 시인지(분 단위, 1970년부터) */
function localMin(t: number, zone: string) {
  if (!fmts.has(zone)) fmts.set(zone, new Intl.DateTimeFormat('en-US', { timeZone: zone, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric' }))
  const p = Object.fromEntries(fmts.get(zone)!.formatToParts(t).map((x) => [x.type, Number(x.value)]))
  return Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute) / 60000
}
export default function World() {
  const [list, setList] = useSaved('world.list', ['Asia/Seoul', 'America/New_York', 'Europe/London', 'America/Los_Angeles'])
  const [shift, setShift] = useState<number | null>(null)
  const [adding, setAdding] = useState(false)
  const [q, setQ] = useState('')
  const real = useNow(1000)
  const home = list[0]
  const now = Math.floor(real / 60000) * 60000
  const homeNow = localMin(now, home)
  const dayStart = Math.floor(homeNow / 1440) * 1440
  // 막대는 맨 위 도시의 0시부터 24시까지다
  const at = shift === null ? now : now + (dayStart + shift - homeNow) * 60000
  const rows = list.map((z) => {
    const c = CITIES.find((x) => x[0] === z) ?? [z, z, '']
    const m = localMin(at, z)
    const diff = m - localMin(at, home)
    return { z, name: c[1], country: c[2], m, h: Math.floor((((m % 1440) + 1440) % 1440) / 60), min: ((m % 60) + 60) % 60, day: Math.floor(m / 1440) - Math.floor(localMin(at, home) / 1440), diff }
  })
  const pos = shift ?? homeNow - dayStart
  const p2 = (n: number) => String(n).padStart(2, '0')
  const text = rows.map((r) => `${r.name} ${new Date(r.m * 60000).toLocaleDateString('ko-KR', { timeZone: 'UTC', month: 'long', day: 'numeric', weekday: 'short' })} ${p2(r.h)}:${p2(r.min)}`).join('\n')
  const work = useMemo(() => Array.from({ length: 24 }, (_, h) => h).filter((h) => list.every((z) => { const t = now + (dayStart + h * 60 - homeNow) * 60000; const x = (((localMin(t, z) % 1440) + 1440) % 1440) / 60; return x >= 9 && x < 18 })), [list, dayStart])
  return (
    <div className="stack">
      <div className="row between wrap"><span>{shift === null ? <span className="muted">막대를 끌면 다른 시각을 볼 수 있어요</span> : <Button small onClick={() => setShift(null)}>지금 시각으로</Button>}{list.length > 1 && <span className="muted small worldhint">{work.length ? `모두 일하는 시간(9~18시)은 ${rows[0].name} 기준 ${work[0]}시부터 ${work.at(-1)! + 1}시까지` : '모두 일하는 시간(9~18시)은 겹치지 않아요'}</span>}</span><div className="row"><CopyBtn label="시각 복사" text={text} /><Button small kind="primary" icon={Plus} onClick={() => { setQ(''); setAdding(true) }}>도시 넣기</Button></div></div>
      <div className="world" style={{ '--at': `${(pos / 1440) * 100}%` } as React.CSSProperties}>
        {rows.map((r, i) => <div key={r.z} className="worldrow"><div className="wname"><b className="clip" title={r.name}>{r.name}</b><small>{i === 0 ? '기준' : `${r.diff >= 0 ? '+' : '−'}${Math.floor(Math.abs(r.diff) / 60)}시간${Math.abs(r.diff) % 60 ? ` ${Math.abs(r.diff) % 60}분` : ''}`}</small></div>
          <div className="wtime"><strong>{p2(r.h)}:{p2(r.min)}</strong><small>{r.day === 0 ? (i ? '같은 날' : new Date(r.m * 60000).toLocaleDateString('ko-KR', { timeZone: 'UTC', month: 'long', day: 'numeric' })) : r.day > 0 ? '다음 날' : '전날'}</small></div>
          <div className="whours" onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); const b = e.currentTarget.getBoundingClientRect(); setShift(Math.round(Math.min(0.9999, Math.max(0, (e.clientX - b.left) / b.width)) * 96) * 15) }} onPointerMove={(e) => { if (!e.buttons) return; const b = e.currentTarget.getBoundingClientRect(); setShift(Math.min(1425, Math.round(Math.min(0.9999, Math.max(0, (e.clientX - b.left) / b.width)) * 96) * 15)) }}>{Array.from({ length: 24 }, (_, k) => { const t = now + (dayStart + k * 60 - homeNow) * 60000; const h = Math.floor((((localMin(t, r.z) % 1440) + 1440) % 1440) / 60); return <i key={k} className={cx(h >= 9 && h < 18 ? 'work' : h >= 7 && h < 22 ? 'awake' : 'sleep')}>{h}</i> })}<b className="wline" /></div>
          <IconBtn icon={X} size={15} label={`${r.name} 빼기`} disabled={list.length < 2} onClick={() => setList(list.filter((z) => z !== r.z))} /></div>)}
        <input type="range" className="wrange" aria-label="시각 바꾸기" min={0} max={1425} step={15} value={pos} onChange={(e) => setShift(Number(e.target.value))} />
      </div>
      <div className="legend"><i className="work" />일하는 시간<i className="awake" />깨어 있는 시간<i className="sleep" />자는 시간</div>
      <Dialog open={adding} onClose={() => setAdding(false)} title="도시 넣기" width={400}><Input autoFocus value={q} onChange={(e) => setQ(e.target.value)} placeholder="도시나 나라" /><ul className="list" style={{ height: 320 }}>{CITIES.filter((c) => c.join(' ').toLowerCase().includes(q.trim().toLowerCase())).map(([z, n, c]) => <li key={z}><button type="button" className="sniprow" disabled={list.includes(z)} onClick={() => { setList([...list, z]); setAdding(false) }}><strong>{n}</strong><span>{c}</span></button></li>)}</ul></Dialog>
    </div>
  )
}
