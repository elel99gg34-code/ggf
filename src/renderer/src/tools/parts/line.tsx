import { useLayoutEffect, useRef, useState } from 'react'

export interface Pt { at: number; v: number }
/** 시간에 따라 바뀌는 값 하나. 마우스를 올리면 그때의 값을 보여 준다. */
export function LineChart({ data, max, span, show, label, height = 92 }: { data: Pt[]; max: number; span: number; show: (v: number) => string; label: string; height?: number }) {
  const box = useRef<HTMLDivElement>(null)
  const [w, setW] = useState(300)
  const [hot, setHot] = useState<number | null>(null)
  useLayoutEffect(() => { const o = new ResizeObserver(([e]) => setW(e.contentRect.width)); o.observe(box.current!); return () => o.disconnect() }, [])
  const end = data.at(-1)?.at ?? Date.now()
  const top = 6
  const h = height - top
  const x = (t: number) => w - ((end - t) / span) * w
  const y = (v: number) => top + h - (Math.min(v, max) / (max || 1)) * h
  const vis = data.filter((d) => d.at >= end - span)
  const line = vis.map((d, i) => `${i ? 'L' : 'M'}${x(d.at).toFixed(1)},${y(d.v).toFixed(1)}`).join('')
  const p = hot === null || !vis.length ? null : vis.reduce((a, b) => (Math.abs(x(b.at) - hot) < Math.abs(x(a.at) - hot) ? b : a))
  const now = vis.at(-1)
  return (
    <div ref={box} className="line" onPointerMove={(e) => setHot(e.clientX - e.currentTarget.getBoundingClientRect().left)} onPointerLeave={() => setHot(null)}>
      <svg width={w} height={height} role="img" aria-label={`${label}, 지금 ${now ? show(now.v) : '없음'}`}>
        {[0, 0.5, 1].map((g) => <line key={g} x1={0} x2={w} y1={top + h * g - (g === 1 ? 0.5 : 0)} y2={top + h * g - (g === 1 ? 0.5 : 0)} className="grid" />)}
        {vis.length > 1 && <><path d={`${line}L${x(now!.at)},${top + h}L${x(vis[0].at)},${top + h}Z`} className="wash" /><path d={line} className="stroke" /></>}
        {p && <><line x1={x(p.at)} x2={x(p.at)} y1={top} y2={top + h} className="cross" /><circle cx={x(p.at)} cy={y(p.v)} r={4.5} className="pt" /></>}
      </svg>
      {p && <div className="tip" style={{ left: Math.min(Math.max(x(p.at), 50), w - 50) }}><b>{show(p.v)}</b><span>{Math.round((end - p.at) / 1000) ? `${Math.round((end - p.at) / 1000)}초 전` : '지금'}</span></div>}
      <div className="line-x" aria-hidden><span>{span / 1000}초 전</span><span>{show(max)}까지</span><span>지금</span></div>
    </div>
  )
}
/** 눈금이 1·2·5 단위로 떨어지게 올린다 */
export function niceMax(v: number, floor: number) { const m = Math.max(v, floor); const p = 1024 ** Math.floor(Math.log(m) / Math.log(1024)); const r = m / p; for (const n of [1, 2, 5, 10, 20, 50, 100, 200, 500, 1024]) if (r <= n) return n * p; return m }
