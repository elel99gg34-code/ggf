export interface Cell<T> { item: T; x: number; y: number; w: number; h: number }
/** 정사각형에 가깝게 나누는 트리맵(squarified) */
export function squarify<T extends { size: number }>(items: T[], w: number, h: number): Cell<T>[] {
  const list = items.filter((i) => i.size > 0).sort((a, b) => b.size - a.size)
  const total = list.reduce((s, i) => s + i.size, 0)
  if (!total || w <= 0 || h <= 0) return []
  const k = (w * h) / total
  const out: Cell<T>[] = []
  let [x, y, rw, rh] = [0, 0, w, h]
  let i = 0
  while (i < list.length) {
    const side = Math.min(rw, rh)
    let row: T[] = []
    let sum = 0
    let worst = Infinity
    while (i < list.length) {
      const a = list[i].size * k
      const s = sum + a
      const thick = s / side
      const big = Math.max(...[...row, list[i]].map((r) => { const l = (r.size * k) / thick; return Math.max(l / thick, thick / l) }))
      if (row.length && big > worst) break
      row.push(list[i]); sum = s; worst = big; i++
    }
    const thick = Math.min(sum / side, rw >= rh ? rw : rh)
    let at = 0
    for (const r of row) {
      const len = (r.size * k) / (thick || 1)
      out.push(rw >= rh ? { item: r, x, y: y + at, w: thick, h: len } : { item: r, x: x + at, y, w: len, h: thick })
      at += len
    }
    if (rw >= rh) { x += thick; rw -= thick } else { y += thick; rh -= thick }
    row = []
  }
  return out
}
