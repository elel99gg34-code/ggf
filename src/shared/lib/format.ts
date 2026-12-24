export function bytes(n: number, digits = 1): string {
  if (!Number.isFinite(n) || n < 0) return '-'
  if (n < 1024) return `${n} B`
  const units = ['KB', 'MB', 'GB', 'TB', 'PB']
  let i = -1
  do { n /= 1024; i++ } while (n >= 1024 && i < units.length - 1)
  return `${n >= 100 ? n.toFixed(0) : n.toFixed(digits)} ${units[i]}`
}
export const num = (n: number, d = 0) => n.toLocaleString('ko-KR', { maximumFractionDigits: d })
export function clock(ms: number, tenth = false): string {
  const t = Math.max(0, ms)
  const s = Math.floor(t / 1000)
  const p = (n: number) => String(n).padStart(2, '0')
  const h = Math.floor(s / 3600)
  const base = `${h ? h + ':' : ''}${h ? p(Math.floor(s / 60) % 60) : p(Math.floor(s / 60))}:${p(s % 60)}`
  return tenth ? `${base}.${Math.floor((t % 1000) / 100)}` : base
}
export function duration(sec: number): string {
  if (sec < 60) return `${Math.round(sec)}초`
  const d = Math.floor(sec / 86400)
  const h = Math.floor(sec / 3600) % 24
  const m = Math.floor(sec / 60) % 60
  const s = Math.floor(sec) % 60
  return [d && `${d}일`, h && `${h}시간`, m && `${m}분`, !d && !h && s && `${s}초`].filter(Boolean).slice(0, 2).join(' ')
}
export function ago(t: number, now = Date.now()): string {
  const s = Math.floor((now - t) / 1000)
  if (s < 60) return '방금'
  if (s < 3600) return `${Math.floor(s / 60)}분 전`
  if (s < 86400) return `${Math.floor(s / 3600)}시간 전`
  if (s < 86400 * 7) return `${Math.floor(s / 86400)}일 전`
  return new Date(t).toLocaleDateString('ko-KR')
}
export const baseName = (p: string) => p.split(/[\\/]/).pop() ?? p
export const dirName = (p: string) => p.replace(/[\\/][^\\/]*$/, '')
export const extName = (p: string) => /\.([^.\\/]+)$/.exec(baseName(p))?.[1].toLowerCase() ?? ''
export const stem = (p: string) => baseName(p).replace(/(.)\.[^.]+$/, '$1')
/** 파일 이름에 못 쓰는 글자 바꾸기 */
export const safeName = (s: string) => s.replace(/[<>:"/\\|?*\u0000-\u001f]/g, '_').replace(/[. ]+$/, '').slice(0, 180) || '이름없음'
export function stamp(d = new Date()) {
  const p = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}${p(d.getMinutes())}${p(d.getSeconds())}`
}
