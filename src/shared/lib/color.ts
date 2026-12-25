// 색 다루기: 읽기, 표기 바꾸기, 명암비
export type Rgb = [number, number, number]
const clamp = (n: number, a = 0, b = 255) => Math.min(b, Math.max(a, n))
export const toHex = ([r, g, b]: Rgb) => `#${[r, g, b].map((v) => Math.round(clamp(v)).toString(16).padStart(2, '0')).join('')}`.toUpperCase()

export function hslToRgb(h: number, s: number, l: number): Rgb {
  const a = s * Math.min(l, 1 - l)
  const f = (n: number) => { const k = (n + h / 30) % 12; return (l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1))) * 255 }
  return [f(0), f(8), f(4)]
}
export function toHsl([r, g, b]: Rgb): [number, number, number] {
  const [x, y, z] = [r / 255, g / 255, b / 255]
  const max = Math.max(x, y, z)
  const min = Math.min(x, y, z)
  const l = (max + min) / 2
  const d = max - min
  if (!d) return [0, 0, l]
  const s = d / (1 - Math.abs(2 * l - 1))
  const h = max === x ? ((y - z) / d + 6) % 6 : max === y ? (z - x) / d + 2 : (x - y) / d + 4
  return [h * 60, s, l]
}
/** #abc, #aabbcc, rgb(1,2,3), hsl(120 50% 50%), "12, 34, 56" */
export function parseColor(text: string): Rgb | null {
  const t = text.trim().toLowerCase()
  let m = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/.exec(t)
  if (m) { const h = m[1].length === 3 ? [...m[1]].map((c) => c + c).join('') : m[1]; return [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16)) as Rgb }
  m = /^hsla?\(\s*([\d.]+)(?:deg)?[\s,]+([\d.]+)%[\s,]+([\d.]+)%/.exec(t)
  if (m) return hslToRgb(Number(m[1]) % 360, clamp(Number(m[2]), 0, 100) / 100, clamp(Number(m[3]), 0, 100) / 100).map(Math.round) as Rgb
  m = /^(?:rgba?\()?\s*(\d{1,3})[\s,]+(\d{1,3})[\s,]+(\d{1,3})/.exec(t)
  if (m) { const v = [m[1], m[2], m[3]].map(Number); return v.every((x) => x <= 255) ? (v as Rgb) : null }
  return null
}
const lin = (v: number) => { const c = v / 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4 }
const unlin = (c: number) => 255 * (c <= 0.0031308 ? 12.92 * c : 1.055 * c ** (1 / 2.4) - 0.055)
export function toOklch(rgb: Rgb): [number, number, number] {
  const [r, g, b] = rgb.map(lin)
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b)
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b)
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b)
  const A = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s
  const B = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s
  const c = Math.hypot(A, B)
  return [0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, c, c < 0.0002 ? 0 : ((Math.atan2(B, A) * 180) / Math.PI + 360) % 360]
}
export function fromOklch(L: number, C: number, H: number): Rgb {
  // 화면에 없는 색이면 채도를 낮춰 가며 맞춘다
  for (let c = C; ; c -= 0.004) {
    const a = Math.max(0, c) * Math.cos((H * Math.PI) / 180)
    const b = Math.max(0, c) * Math.sin((H * Math.PI) / 180)
    const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3
    const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3
    const s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3
    const out = [4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s, -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s, -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s]
    if (c <= 0 || out.every((v) => v >= -0.001 && v <= 1.001)) return out.map((v) => Math.round(clamp(unlin(clamp(v, 0, 1))))) as Rgb
  }
}
export const luminance = (rgb: Rgb) => { const [r, g, b] = rgb.map(lin); return 0.2126 * r + 0.7152 * g + 0.0722 * b }
export function contrast(a: Rgb, b: Rgb) { const [x, y] = [luminance(a), luminance(b)]; return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05) }
/** 같은 색조로 밝은 것부터 어두운 것까지 11단계 */
export function shades(rgb: Rgb): Rgb[] {
  const [, c, h] = toOklch(rgb)
  return [0.97, 0.93, 0.87, 0.79, 0.7, 0.62, 0.54, 0.46, 0.38, 0.3, 0.22].map((L) => fromOklch(L, c * (L > 0.9 ? 0.35 : L > 0.8 ? 0.65 : L < 0.3 ? 0.7 : 1), h))
}
export function formats(rgb: Rgb): [string, string][] {
  const [h, s, l] = toHsl(rgb)
  const [L, C, H] = toOklch(rgb)
  const hex = toHex(rgb)
  const p = (n: number) => Math.round(n * 100)
  const max = Math.max(...rgb) / 255
  const k = 1 - max
  const cmyk = rgb.map((v) => (max ? (1 - v / 255 - k) / (1 - k) : 0))
  return [['HEX', hex], ['RGB', `rgb(${rgb.join(', ')})`], ['HSL', `hsl(${Math.round(h)}, ${p(s)}%, ${p(l)}%)`], ['OKLCH', `oklch(${L.toFixed(3)} ${C.toFixed(3)} ${H.toFixed(1)})`], ['CMYK', `${cmyk.map(p).join(', ')}, ${p(k)}`], ['안드로이드', `0xFF${hex.slice(1)}`]]
}
