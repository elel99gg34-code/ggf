// 한글 처리: 초성 검색, 두벌식 한/영 변환, 로마자 표기, 금액 읽기

const CHO = 'ㄱㄲㄴㄷㄸㄹㅁㅂㅃㅅㅆㅇㅈㅉㅊㅋㅌㅍㅎ'
const JUNG = 'ㅏㅐㅑㅒㅓㅔㅕㅖㅗㅘㅙㅚㅛㅜㅝㅞㅟㅠㅡㅢㅣ'
const JONG = ['', ...'ㄱㄲㄳㄴㄵㄶㄷㄹㄺㄻㄼㄽㄾㄿㅀㅁㅂㅄㅅㅆㅇㅈㅊㅋㅌㅍㅎ']
const BASE = 0xac00

export const isSyllable = (ch: string) => {
  const c = ch.charCodeAt(0)
  return c >= BASE && c <= 0xd7a3
}

export function decompose(ch: string): [cho: string, jung: string, jong: string] | null {
  if (!isSyllable(ch)) return null
  const i = ch.charCodeAt(0) - BASE
  return [CHO[Math.floor(i / 588)], JUNG[Math.floor((i % 588) / 28)], JONG[i % 28]]
}

const compose = (cho: string, jung: string, jong = '') =>
  String.fromCharCode(BASE + CHO.indexOf(cho) * 588 + JUNG.indexOf(jung) * 28 + JONG.indexOf(jong))

export const chosung = (s: string) => [...s].map((ch) => decompose(ch)?.[0] ?? ch).join('')

export const hasFinal = (word: string) => {
  const last = word.trim().at(-1)
  return !!(last && decompose(last)?.[2])
}

/** 조사 붙이기: josa('파일', '을/를') → '파일을' */
export function josa(word: string, pair: '을/를' | '이/가' | '은/는' | '와/과' | '으로/로') {
  const jong = decompose(word.trim().at(-1) ?? '')?.[2]
  const [a, b] = pair.split('/')
  if (pair === '와/과') return word + (jong ? '과' : '와')
  if (pair === '으로/로') return word + (jong && jong !== 'ㄹ' ? a : b)
  return word + (jong ? a : b)
}

// ── 두벌식 자판 ──────────────────────────────────────────────
const KEYS: Record<string, string> = {
  q: 'ㅂ', w: 'ㅈ', e: 'ㄷ', r: 'ㄱ', t: 'ㅅ', y: 'ㅛ', u: 'ㅕ', i: 'ㅑ', o: 'ㅐ', p: 'ㅔ',
  a: 'ㅁ', s: 'ㄴ', d: 'ㅇ', f: 'ㄹ', g: 'ㅎ', h: 'ㅗ', j: 'ㅓ', k: 'ㅏ', l: 'ㅣ',
  z: 'ㅋ', x: 'ㅌ', c: 'ㅊ', v: 'ㅍ', b: 'ㅠ', n: 'ㅜ', m: 'ㅡ',
  Q: 'ㅃ', W: 'ㅉ', E: 'ㄸ', R: 'ㄲ', T: 'ㅆ', O: 'ㅒ', P: 'ㅖ',
}
const KEY_OF = Object.fromEntries(Object.entries(KEYS).map(([k, v]) => [v, k]))
const V2: Record<string, string> = { ㅗㅏ: 'ㅘ', ㅗㅐ: 'ㅙ', ㅗㅣ: 'ㅚ', ㅜㅓ: 'ㅝ', ㅜㅔ: 'ㅞ', ㅜㅣ: 'ㅟ', ㅡㅣ: 'ㅢ' }
const C2: Record<string, string> = {
  ㄱㅅ: 'ㄳ', ㄴㅈ: 'ㄵ', ㄴㅎ: 'ㄶ', ㄹㄱ: 'ㄺ', ㄹㅁ: 'ㄻ', ㄹㅂ: 'ㄼ', ㄹㅅ: 'ㄽ', ㄹㅌ: 'ㄾ', ㄹㅍ: 'ㄿ', ㄹㅎ: 'ㅀ', ㅂㅅ: 'ㅄ',
}
const split = (table: Record<string, string>, v: string) => Object.keys(table).find((k) => table[k] === v)
const isVowel = (j: string) => JUNG.includes(j)

/** 자모 배열을 음절로 조립한다. 한글 입력기(두벌식)와 같은 규칙. */
export function assemble(jamo: string[]): string {
  let out = ''
  let cho = ''
  let jung = ''
  let jong = ''
  const flush = () => {
    out += cho && jung ? compose(cho, jung, jong) : cho + jung + jong
    cho = jung = jong = ''
  }
  for (const j of jamo) {
    const known = KEY_OF[j] !== undefined
    if (!known) {
      flush()
      out += j
      continue
    }
    if (isVowel(j)) {
      if (jong) {
        // 받침이 다음 글자의 첫소리로 넘어간다
        const pair = split(C2, jong)
        const next = pair ? pair[1] : jong
        jong = pair ? pair[0] : ''
        flush()
        cho = next
        jung = j
      } else if (jung) {
        const merged = V2[jung + j]
        if (merged) jung = merged
        else {
          flush()
          jung = j
        }
      } else jung = j
    } else {
      if (!jung) {
        if (cho) flush()
        cho = j
      } else if (!cho) {
        flush()
        cho = j
      } else if (!jong) {
        if (JONG.includes(j)) jong = j
        else {
          flush()
          cho = j
        }
      } else if (C2[jong + j]) jong = C2[jong + j]
      else {
        flush()
        cho = j
      }
    }
  }
  flush()
  return out
}

/** 영문 자판으로 잘못 친 글을 한글로: 'dkssud' → '안녕' */
export const engToKor = (s: string) =>
  assemble([...s].map((ch) => KEYS[ch] ?? KEYS[ch.toLowerCase()] ?? ch))

/** 한글 자판으로 잘못 친 글을 영문으로: 'ㅗ디ㅣㅐ' → 'hello' */
export function korToEng(s: string): string {
  const key = (j: string): string => {
    if (!j) return ''
    if (KEY_OF[j]) return KEY_OF[j]
    const pair = split(V2, j) ?? split(C2, j)
    return pair ? [...pair].map((p) => KEY_OF[p]).join('') : j
  }
  return [...s].map((ch) => (decompose(ch) ?? [ch]).map(key).join('')).join('')
}

export const looksKorean = (s: string) => {
  const ko = (s.match(/[ㄱ-ㅎㅏ-ㅣ가-힣]/g) ?? []).length
  const en = (s.match(/[a-z]/gi) ?? []).length
  return ko >= en
}

// ── 검색 ────────────────────────────────────────────────────
const norm = (s: string) => s.normalize('NFC').toLowerCase().replace(/\s+/g, '')
const onlyCho = (s: string) => s.length > 0 && [...s].every((c) => CHO.includes(c))

/** 검색 점수. 0이면 맞지 않음. 초성(ㅋㅊ)과 영타(zoqcj)도 알아듣는다. */
export function matchScore(query: string, target: string): number {
  const q = norm(query)
  const t = norm(target)
  if (!q) return 1
  const direct = (needle: string) => {
    const at = t.indexOf(needle)
    if (at < 0) return 0
    if (t === needle) return 100
    return at === 0 ? 80 : 60 - Math.min(at, 20)
  }
  const d = direct(q)
  if (d) return d
  if (onlyCho(q)) {
    const at = chosung(t).indexOf(q)
    if (at >= 0) return at === 0 ? 70 : 45
  }
  if (/^[a-z]{2,}$/i.test(query.trim())) {
    const k = norm(engToKor(query.trim()))
    const s = k && k !== q ? direct(k) : 0
    if (s) return s - 5
  }
  // 글자 순서만 맞는 느슨한 일치
  if (q.length >= 2) {
    let i = 0
    let span = 0
    for (const ch of t) {
      if (i > 0 && i < q.length) span++
      if (ch === q[i]) i++
    }
    if (i === q.length && span <= q.length * 3) return 15
  }
  return 0
}

// ── 로마자 표기(국어의 로마자 표기법, 이름용 간이 규칙) ─────────────────
const R_CHO = ['g', 'kk', 'n', 'd', 'tt', 'r', 'm', 'b', 'pp', 's', 'ss', '', 'j', 'jj', 'ch', 'k', 't', 'p', 'h']
const R_JUNG = ['a', 'ae', 'ya', 'yae', 'eo', 'e', 'yeo', 'ye', 'o', 'wa', 'wae', 'oe', 'yo', 'u', 'wo', 'we', 'wi', 'yu', 'eu', 'ui', 'i']
const FINAL_SOUND: Record<string, string> = {
  '': '', ㄱ: 'k', ㄲ: 'k', ㄳ: 'k', ㄴ: 'n', ㄵ: 'n', ㄶ: 'n', ㄷ: 't', ㄹ: 'l', ㄺ: 'k', ㄻ: 'm', ㄼ: 'l', ㄽ: 'l', ㄾ: 'l', ㄿ: 'p',
  ㅀ: 'l', ㅁ: 'm', ㅂ: 'p', ㅄ: 'p', ㅅ: 't', ㅆ: 't', ㅇ: 'ng', ㅈ: 't', ㅊ: 't', ㅋ: 'k', ㅌ: 't', ㅍ: 'p', ㅎ: 't',
}
const LINKED: Record<string, string> = { ㄱ: 'g', ㄷ: 'd', ㅂ: 'b', ㄹ: 'r', ㅅ: 's', ㅈ: 'j', ㅊ: 'ch', ㅋ: 'k', ㅌ: 't', ㅍ: 'p', ㅎ: '', ㄲ: 'kk', ㅆ: 'ss' }

export function romanize(text: string, assimilate = true): string {
  const chars = [...text]
  let out = ''
  let carried: string | null = null
  chars.forEach((ch, i) => {
    const d = decompose(ch)
    if (!d) {
      out += ch
      carried = null
      return
    }
    const next = decompose(chars[i + 1] ?? '')
    let onset = carried ?? R_CHO[CHO.indexOf(d[0])]
    carried = null
    let coda = FINAL_SOUND[d[2]]
    if (assimilate && next && d[2]) {
      const n = next[0]
      if (n === 'ㅇ' && LINKED[d[2]] !== undefined) {
        coda = ''
        carried = LINKED[d[2]]
      } else if ('ㄴㅁ'.includes(n) && 'kpt'.includes(coda) && coda) coda = { k: 'ng', p: 'm', t: 'n' }[coda] as string
      else if (n === 'ㄹ') {
        if (coda === 'n' || coda === 'l') {
          coda = 'l'
          carried = 'l'
        } else if (coda === 'k') [coda, carried] = ['ng', 'n']
        else if (coda === 'p') [coda, carried] = ['m', 'n']
        else if (coda === 'm' || coda === 'ng') carried = 'n'
      } else if (n === 'ㄴ' && coda === 'l') carried = 'l'
    }
    out += onset + R_JUNG[JUNG.indexOf(d[1])] + coda
  })
  return out
}

const SURNAMES: Record<string, string> = {
  김: 'Kim', 이: 'Lee', 박: 'Park', 최: 'Choi', 정: 'Jung', 강: 'Kang', 조: 'Cho', 윤: 'Yoon', 장: 'Jang', 임: 'Lim', 한: 'Han', 오: 'Oh',
  서: 'Seo', 신: 'Shin', 권: 'Kwon', 황: 'Hwang', 안: 'Ahn', 송: 'Song', 전: 'Jeon', 홍: 'Hong', 유: 'Yoo', 고: 'Ko', 문: 'Moon', 양: 'Yang',
  손: 'Son', 배: 'Bae', 백: 'Baek', 허: 'Heo', 남: 'Nam', 심: 'Shim', 노: 'Noh', 하: 'Ha', 곽: 'Kwak', 성: 'Sung', 차: 'Cha', 주: 'Joo', 우: 'Woo', 구: 'Koo',
}
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1)

/** 이름 로마자: 표기법 그대로(rr)와 여권에서 흔한 성씨 철자(common) */
export function romanizeName(name: string) {
  const n = name.replace(/\s+/g, '')
  const two = /^(남궁|황보|제갈|선우|독고|사공|서문)/.test(n) && n.length > 2 ? 2 : 1
  const [sur, given] = [n.slice(0, two), n.slice(two)]
  const each = [...given].map((c) => romanize(c, false))
  const first = cap(each.join(''))
  return {
    rr: `${cap(romanize(sur, false))} ${first}`.trim(),
    common: `${SURNAMES[sur] ?? cap(romanize(sur, false))} ${first}`.trim(),
    hyphen: `${SURNAMES[sur] ?? cap(romanize(sur, false))} ${cap(each.join('-'))}`.trim(),
  }
}

// ── 숫자 읽기 ────────────────────────────────────────────────
const DIGIT = ['', '일', '이', '삼', '사', '오', '육', '칠', '팔', '구']
const SMALL = ['', '십', '백', '천']
const BIG = ['', '만', '억', '조', '경']

export function readNumber(value: number | bigint, formal = false): string {
  let n = BigInt(value)
  if (n === 0n) return '영'
  const minus = n < 0n
  if (minus) n = -n
  const groups: string[] = []
  for (let g = 0; n > 0n && g < BIG.length; g++, n /= 10000n) {
    const four = Number(n % 10000n)
    if (!four) continue
    let s = ''
    for (let p = 3; p >= 0; p--) {
      const d = Math.floor(four / 10 ** p) % 10
      if (!d) continue
      s += (d === 1 && p > 0 && !formal ? '' : DIGIT[d]) + SMALL[p]
    }
    if (!formal && g === 1 && s === '일') s = ''
    groups.unshift(s + BIG[g])
  }
  return (minus ? '마이너스 ' : '') + groups.join(formal ? '' : ' ')
}

/** 1234만 5678 처럼 만 단위로 끊어 쓰기 */
export function manUnit(value: number): string {
  let n = Math.round(Math.abs(value))
  if (n < 10000) return (value < 0 ? '-' : '') + n.toLocaleString('ko-KR')
  const parts: string[] = []
  for (let g = 0; n > 0; g++, n = Math.floor(n / 10000)) {
    const r = n % 10000
    if (r) parts.unshift(r.toLocaleString('ko-KR') + BIG[g])
  }
  return (value < 0 ? '-' : '') + parts.join(' ')
}
