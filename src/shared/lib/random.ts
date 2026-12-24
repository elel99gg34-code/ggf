// 암호학적 난수를 쓰는 비밀번호·추첨 도우미
export function randInt(max: number): number {
  const limit = Math.floor(0x100000000 / max) * max
  const buf = new Uint32Array(1)
  do crypto.getRandomValues(buf)
  while (buf[0] >= limit)
  return buf[0] % max
}
export const pick = <T,>(a: readonly T[]) => a[randInt(a.length)]
export function shuffle<T>(a: readonly T[]): T[] {
  const b = [...a]
  for (let i = b.length - 1; i > 0; i--) { const j = randInt(i + 1); [b[i], b[j]] = [b[j], b[i]] }
  return b
}

export interface PwOptions { length: number; upper: boolean; lower: boolean; digits: boolean; symbols: boolean; noLookalike: boolean }
export function password(o: PwOptions): string {
  const clean = (s: string) => (o.noLookalike ? s.replace(/[Il1O0o|`'"]/g, '') : s)
  const sets = [o.lower && 'abcdefghijklmnopqrstuvwxyz', o.upper && 'ABCDEFGHIJKLMNOPQRSTUVWXYZ', o.digits && '0123456789', o.symbols && '!@#$%^&*()-_=+[]{};:,.?'].filter((x): x is string => !!x).map(clean)
  if (!sets.length) return ''
  const all = sets.join('')
  const must = sets.slice(0, o.length).map((s) => pick([...s]))
  return shuffle([...must, ...Array.from({ length: Math.max(0, o.length - must.length) }, () => pick([...all]))]).join('')
}
const WORDS = ('가방 가위 감자 강물 거울 고래 고양이 구름 구슬 국수 귤껍질 그늘 기차 김밥 나무 나비 낙엽 냄비 노을 다람쥐 단풍 달빛 당근 대나무 도토리 돌담 동백 두부 들판 등대 딸기 라면 레몬 마당 만두 망치 매미 모래 목도리 무지개 문어 물결 바구니 바다 바람 바위 반딧불 밤하늘 버섯 벚꽃 별빛 보리 복숭아 부엉이 북극 분수 비누 사과 사다리 산길 새벽 서랍 소나기 소금 소나무 솜사탕 수박 숟가락 숲속 시계 신발 썰매 악어 안개 앵두 양말 양파 얼음 연필 열쇠 오리 옥수수 온돌 우산 우체통 운동장 유리 은하수 의자 이불 이슬 자전거 장독 장작 전등 접시 정원 조개 종이 주전자 지붕 지우개 진달래 참새 창문 책상 청포도 촛불 치즈 칠판 커피 코끼리 콩나물 키위 타조 탁자 토끼 토마토 튤립 파도 팥빙수 펭귄 포도 풍선 피아노 하늘 하마 항구 해바라기 햇살 허수아비 현미경 호두 호수 호랑이 화분 흙길 히터').split(' ')
export const passphrase = (count: number, sep: string, digits: boolean) =>
  [...Array.from({ length: count }, () => pick(WORDS)), ...(digits ? [String(randInt(90) + 10)] : [])].join(sep)
export const WORD_COUNT = WORDS.length

export function strength(pw: string): { bits: number; label: string; level: 0 | 1 | 2 | 3 | 4; crack: string } {
  let pool = 0
  if (/[a-z]/.test(pw)) pool += 26
  if (/[A-Z]/.test(pw)) pool += 26
  if (/\d/.test(pw)) pool += 10
  if (/[^A-Za-z0-9가-힣]/.test(pw)) pool += 30
  if (/[가-힣]/.test(pw)) pool += 300
  let eff = pw.length
  // 반복(aaa)과 연속(abc, 123)은 값을 깎는다
  for (let i = 2; i < pw.length; i++) {
    const [a, b, c] = [pw.charCodeAt(i - 2), pw.charCodeAt(i - 1), pw.charCodeAt(i)]
    if ((a === b && b === c) || (b - a === c - b && Math.abs(b - a) === 1)) eff -= 0.8
  }
  let bits = pool ? eff * Math.log2(pool) : 0
  if (/^(password|qwerty|asdf|1q2w|admin|letmein|iloveyou)/i.test(pw)) bits = Math.min(bits, 12)
  return { bits, ...grade(bits) }
}
export function grade(bits: number): { label: string; level: 0 | 1 | 2 | 3 | 4; crack: string } {
  // 초당 1000억 번 대입한다고 볼 때 절반을 훑는 시간
  const sec = 2 ** (bits - 1) / 1e11
  const crack = sec < 1 ? '1초도 안 걸려요' : sec < 3600 ? `${Math.ceil(sec / 60)}분` : sec < 86400 ? `${Math.ceil(sec / 3600)}시간` : sec < 3.15e7 ? `${Math.ceil(sec / 86400)}일` : sec < 3.15e11 ? `${Math.ceil(sec / 3.15e7).toLocaleString('ko-KR')}년` : '1만 년 이상'
  const level = bits < 30 ? 0 : bits < 45 ? 1 : bits < 60 ? 2 : bits < 80 ? 3 : 4
  return { crack, level, label: ['아주 약함', '약함', '보통', '강함', '아주 강함'][level] }
}

// ── 사다리 ──────────────────────────────────────────────────
export interface Ladder { cols: number; rows: boolean[][] }
export function makeLadder(cols: number, rows = 12): Ladder {
  for (;;) {
    const grid = Array.from({ length: rows }, () => {
      const r = Array<boolean>(cols - 1).fill(false)
      for (let c = 0; c < cols - 1; c++) if (!r[c - 1] && randInt(100) < 42) r[c] = true
      return r
    })
    // 가로줄이 하나도 없는 칸이 있으면 다시 만든다
    if (cols < 2 || Array.from({ length: cols - 1 }, (_, c) => grid.some((r) => r[c])).every(Boolean)) return { cols, rows: grid }
  }
}
export function walkLadder(l: Ladder, start: number): { end: number; path: [col: number, row: number][] } {
  let c = start
  const path: [number, number][] = [[c, 0]]
  l.rows.forEach((r, y) => {
    const next = r[c] ? c + 1 : c > 0 && r[c - 1] ? c - 1 : c
    if (next !== c) { path.push([c, y + 0.5]); c = next; path.push([c, y + 0.5]) }
  })
  path.push([c, l.rows.length])
  return { end: c, path }
}
export function makeTeams<T>(people: T[], teams: number): T[][] {
  const out: T[][] = Array.from({ length: teams }, () => [])
  shuffle(people).forEach((p, i) => out[i % teams].push(p))
  return out
}
