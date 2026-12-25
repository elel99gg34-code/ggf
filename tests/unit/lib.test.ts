import { describe, expect, it } from 'vitest'
import { assemble, chosung, engToKor, josa, korToEng, manUnit, matchScore, readNumber, romanize, romanizeName } from '@shared/lib/hangul'
import { evaluate, evaluateSheet, formatValue } from '@shared/lib/calc'
import { convertUnit, findUnit } from '@shared/lib/units'
import { addMonths, addWorkdays, countWorkdays, ddayLabel, diffYmd, fromLunar, koreanAge, koreanHolidays, toLunar } from '@shared/lib/dates'
import { CLEAN, diffSeq, fillSnippet, splitWords, textStats } from '@shared/lib/text'
import { PAY_RATES, deposit, hourlyPay, loan, savings, severance, takeHome, vat, withholding } from '@shared/lib/finance'
import { newRule, planRename, type RenameRule } from '@shared/lib/rename'
import { describeCron, nextRuns, parseCron } from '@shared/lib/cron'
import { csvToJson, jsonErrorAt, jsonToCsv, jsonToTs, looseJson, parseCsv } from '@shared/lib/data'
import { parseColor, toHex, toHsl, toOklch } from '@shared/lib/color'
import { TOOLS } from '@shared/tools'
import { readdirSync } from 'node:fs'
import { makeLadder, makeTeams, password, strength, walkLadder } from '@shared/lib/random'
import { bytes, clock, safeName, stem } from '@shared/lib/format'

const calc = (s: string) => formatValue(evaluate(s))

describe('한글', () => {
  it('영타를 한글로 바꾼다', () => {
    const pairs = { dkssud: '안녕', gksrmf: '한글', Rkcl: '까치', dlfrdjTek: '읽었다', qkfqdk: '밟아', rhkswkd: '관장', dmltk: '의사', 'dkssudgktpdy!': '안녕하세요!', dhksfy: '완료', rkqtdl: '값이', ekfrdl: '닭이' }
    for (const [en, ko] of Object.entries(pairs)) expect(engToKor(en)).toBe(ko)
  })
  it('한타를 영문으로 되돌린다', () => {
    expect(korToEng('ㅗ디ㅣㅐ 재깅')).toBe('hello world')
    for (const w of ['안녕하세요', '읽었다', '괜찮아', '꿰뚫다', '없음']) expect(engToKor(korToEng(w))).toBe(w)
  })
  it('자모를 조립한다', () => expect(assemble([...'ㄷㅏㄹㄱㅇㅣ'])).toBe('닭이'))
  it('초성·영타·띄어쓰기를 봐주며 찾는다', () => {
    expect(chosung('화면 캡처')).toBe('ㅎㅁ ㅋㅊ')
    for (const q of ['캡처', 'ㅋㅊ', 'ㅎㅁㅋㅊ', 'zoqcj', '화면캡처']) expect(matchScore(q, '화면 캡처')).toBeGreaterThan(0)
    expect(matchScore('동영상', '화면 캡처')).toBe(0)
    expect(matchScore('캡처', '캡처')).toBeGreaterThan(matchScore('캡처', '화면 캡처'))
  })
  it('조사를 고른다', () => {
    expect(josa('파일', '을/를')).toBe('파일을')
    expect(josa('메모', '을/를')).toBe('메모를')
    expect(josa('서울', '으로/로')).toBe('서울로')
    expect(josa('부산', '으로/로')).toBe('부산으로')
  })
  it('로마자로 적는다', () => {
    for (const [k, v] of Object.entries({ 신라: 'silla', 종로: 'jongno', 독립문: 'dongnimmun', 한라산: 'hallasan', 안녕: 'annyeong', 음악: 'eumak' })) expect(romanize(k)).toBe(v)
    expect(romanizeName('홍길동')).toEqual({ rr: 'Hong Gildong', common: 'Hong Gildong', hyphen: 'Hong Gil-dong' })
    expect(romanizeName('이수민').common).toBe('Lee Sumin')
    expect(romanizeName('남궁민수').rr).toBe('Namgung Minsu')
  })
  it('숫자를 읽는다', () => {
    expect(readNumber(15320)).toBe('만 오천삼백이십')
    expect(readNumber(110000000, true)).toBe('일억일천만')
    expect(manUnit(1234567890)).toBe('12억 3,456만 7,890')
  })
})

describe('계산기', () => {
  it.each([
    ['1+2*3', '7'], ['(1+2)*3', '9'], ['2^10', '1,024'], ['-3^2', '-9'], ['0.1+0.2', '0.3'], ['10 % 3', '1'], ['200 + 10%', '220'], ['50000 - 15%', '42,500'],
    ['3만 + 5천', '35,000'], ['1억 2천만 / 12', '10,000,000'], ['1,250,000 * 3', '3,750,000'], ['30% of 80000', '24,000'], ['80000의 30%', '24,000%'], ['sqrt(16) + 루트(9)', '7'],
    ['평균(1,2,3,6)', '3'], ['2(3+4)', '14'], ['0xff', '255'], ['25평 -> m2', '82.6446280992 ㎡'], ['100km / 2h', undefined], ['5ft + 10in -> cm', '177.8 cm'], ['10in to cm', '25.4 cm'], ['2ft in cm', '60.96 cm'], ['100°F to °C', '37.7777777778 °C'],
  ] as [string, string | undefined][])('%s', (src, want) => {
    if (want === undefined) expect(() => calc(src)).toThrow()
    else if (src.includes('의')) expect(evaluate(src).n).toBeCloseTo(24000)
    else expect(calc(src)).toBe(want)
  })
  it('잘못된 식은 친절하게 알린다', () => {
    expect(() => calc('1/0')).toThrow('0으로')
    expect(() => calc('3 +')).toThrow('덜 끝났')
    expect(() => calc('(1+2')).toThrow(')')
  })
  it('여러 줄과 변수, 합계', () => {
    const r = evaluateSheet('월급 = 3,200,000\n월세: 650000\n식비 = 45만\n남는 돈 = 월급 - 월세 - 식비\n\n12000\n8000\n합계\n그냥 메모\nans * 2')
    expect(r.map((x) => x.text)).toEqual(['3,200,000', '650,000', '450,000', '2,100,000', undefined, '12,000', '8,000', '20,000', undefined, '40,000'])
    expect(evaluateSheet('남는 돈 = 5000\n남는 돈 * 2')[1].text).toBe('10,000')
  })
  it('단위를 찾는다', () => {
    expect(findUnit('평')?.group.id).toBe('area')
    const [f, c] = [findUnit('°F')!.unit, findUnit('°C')!.unit]
    expect(convertUnit(212, f, c)).toBeCloseTo(100)
    expect(convertUnit(1, findUnit('근')!.unit, findUnit('g')!.unit)).toBeCloseTo(600)
  })
})

describe('날짜', () => {
  it('음력을 바꾼다', () => {
    expect(toLunar('2026-02-17')).toEqual({ year: 2026, month: 1, day: 1, leap: false })
    expect(fromLunar({ year: 2026, month: 8, day: 15, leap: false })).toBe('2026-09-25')
    expect(fromLunar({ year: 2025, month: 6, day: 10, leap: true })).toBe('2025-08-03')
    expect(fromLunar({ year: 2026, month: 12, day: 20, leap: false })).toBe('2027-01-27')
  })
  it('공휴일과 대체공휴일', () => {
    const h26 = koreanHolidays(2026)
    expect(h26.get('2026-03-02')).toContain('대체')
    expect(h26.get('2026-05-25')).toContain('대체')
    expect(h26.get('2026-08-17')).toContain('대체')
    expect(h26.get('2026-10-05')).toContain('대체')
    expect(h26.get('2026-07-17')).toBe('제헌절')
    expect([...h26.keys()].filter((d) => h26.get(d)!.includes('대체')).length).toBe(4)
    const h25 = koreanHolidays(2025)
    expect(h25.get('2025-05-06')).toContain('대체')
    expect(h25.get('2025-10-08')).toContain('대체')
    expect(h25.has('2025-07-17')).toBe(false)
    const h27 = koreanHolidays(2027)
    for (const d of ['2027-02-09', '2027-05-03', '2027-07-19', '2027-08-16', '2027-10-04', '2027-10-11', '2027-12-27']) expect(h27.get(d), d).toContain('대체')
  })
  it('근무일·개월·나이', () => {
    expect(countWorkdays('2026-12-24', '2026-12-31')).toBe(4)
    expect(addWorkdays('2026-12-24', 1)).toBe('2026-12-28')
    expect(addMonths('2026-01-31', 1)).toBe('2026-02-28')
    expect(diffYmd('2024-02-29', '2026-03-01')).toEqual({ years: 2, months: 0, days: 1 })
    expect(koreanAge('2000-12-25', '2026-12-24')).toEqual({ full: 25, year: 26, korean: 27 })
    expect(ddayLabel('2026-12-25', '2026-12-24')).toBe('D-1')
  })
})

describe('글', () => {
  it('글자 수', () => {
    const s = textStats('안녕 world\n👨‍👩‍👧 끝.')
    expect(s).toMatchObject({ chars: 12, charsNoSpace: 10, lines: 2, words: 4 })
    expect(textStats('가나 a').euckr).toBe(6)
    expect(textStats('가나 a').utf8).toBe(8)
    expect(textStats('')).toMatchObject({ chars: 0, lines: 0, words: 0, sentences: 0 })
  })
  it('정리', () => {
    expect(CLEAN.join.run('첫 줄이\n이어져요\n\n다음 문단')).toBe('첫 줄이 이어져요\n\n다음 문단')
    expect(CLEAN.sortAsc.run('항목10\n항목2\n가')).toBe('가\n항목2\n항목10')
    expect(CLEAN.camel.run('user first_name')).toBe('userFirstName')
    expect(CLEAN.snake.run('userFirstName')).toBe('user_first_name')
    expect(CLEAN.noHtml.run('<p>안녕<br>하세요</p>')).toBe('안녕\n하세요\n')
    expect(CLEAN.nfc.run('한글'.normalize('NFD'))).toBe('한글')
  })
  it('비교 결과로 양쪽을 되살릴 수 있다', () => {
    const cases = [['a b c d', 'a x c d e'], ['', '가'], ['가', ''], ['같다', '같다'], ['1 2 3 4 5 6 7', '7 6 5 4 3 2 1']]
    for (const [a, b] of cases) {
      const [x, y] = [splitWords(a), splitWords(b)]
      const d = diffSeq(x, y)
      expect(d.filter((p) => p.type !== 'add').flatMap((p) => p.items)).toEqual(x)
      expect(d.filter((p) => p.type !== 'del').flatMap((p) => p.items)).toEqual(y)
    }
    let seed = 7
    const rnd = () => (seed = (seed * 48271) % 2147483647) / 2147483647
    for (let i = 0; i < 200; i++) {
      const mk = () => Array.from({ length: Math.floor(rnd() * 14) }, () => 'abcd'[Math.floor(rnd() * 4)])
      const [x, y] = [mk(), mk()]
      const d = diffSeq(x, y)
      expect(d.filter((p) => p.type !== 'add').flatMap((p) => p.items)).toEqual(x)
      expect(d.filter((p) => p.type !== 'del').flatMap((p) => p.items)).toEqual(y)
    }
  })
  it('상용구 변수', () => expect(fillSnippet('{날짜} {요일} {클립보드} {모름}', { now: new Date(2026, 11, 24), clipboard: '복사됨' })).toBe('2026-12-24 목요일 복사됨 {모름}'))
})

describe('돈', () => {
  it('간이세액표 값과 맞는다(2024년 표, 연금 4.5%)', () => {
    expect(withholding(3_000_000, 1, 0, 4.5, 5_900_000)).toBe(74_350)
    expect(withholding(2_500_000, 1, 0, 4.5, 5_900_000)).toBe(35_600)
  })
  it('실수령액', () => {
    const r = takeHome({ monthly: 3_000_000, taxFree: 200_000, family: 1, children: 0, rates: PAY_RATES['2026'].rates })
    expect(r.pension).toBe(133_000)
    expect(r.health).toBe(100_660)
    expect(r.care).toBe(13_220)
    expect(r.employ).toBe(25_200)
    expect(r.net).toBe(3_000_000 - r.deduct)
    let prev = 0
    for (let m = 1e6; m <= 100e6; m += 250_000) {
      const { net } = takeHome({ monthly: m, taxFree: 0, family: 1, children: 0, rates: PAY_RATES['2027'].rates })
      expect(net).toBeGreaterThan(prev)
      prev = net
    }
  })
  it('시급·대출·저축·퇴직금·부가세', () => {
    expect(hourlyPay(10_700, 40)).toMatchObject({ monthHours: 209, monthly: 2_236_300 })
    expect(hourlyPay(10_700, 14).holidayPay).toBe(0)
    const a = loan(100_000_000, 4, 360, 'annuity')
    expect(Math.round(a.rows[0].pay)).toBe(477_415)
    expect(a.rows.at(-1)!.left).toBeCloseTo(0, 2)
    expect(loan(12_000_000, 6, 12, 'principal').rows[0].pay).toBeCloseTo(1_060_000)
    expect(loan(12_000_000, 6, 12, 'bullet').interest).toBeCloseTo(720_000)
    expect(loan(12_000_000, 0, 12, 'annuity', 6).rows[5].principal).toBe(0)
    expect(savings(1_000_000, 4, 12, false, 0.154).interest).toBeCloseTo(260_000)
    expect(deposit(10_000_000, 3, 12, false, 0).total).toBeCloseTo(10_300_000)
    expect(Math.round(severance(9_000_000, 92, 0, 365).amount)).toBe(2_934_783)
    expect(vat.fromTotal(11000)).toEqual({ supply: 10000, vat: 1000, total: 11000 })
  })
})

describe('이름 바꾸기', () => {
  const f = (p: string) => ({ path: p, mtime: new Date(2026, 0, 5, 9, 7).getTime() })
  const rule = (kind: RenameRule['kind'], extra: object) => ({ ...newRule(kind), ...extra }) as RenameRule
  it('규칙을 차례로 적용한다', () => {
    const plan = planRename([f('C:\\사진\\IMG_1.JPG'), f('C:\\사진\\IMG_2.JPG')], [rule('replace', { find: 'IMG', to: '여행' }), rule('date', { at: 'start' }), rule('ext', { to: 'jpg' })])
    expect(plan.map((p) => p.to)).toEqual(['2026-01-05_여행_1.jpg', '2026-01-05_여행_2.jpg'])
  })
  it('겹침과 금지 글자를 잡아낸다', () => {
    expect(planRename([f('/a/x1.txt'), f('/a/x2.txt')], [rule('remove', { what: 'digits' })]).every((p) => p.problem === '같은 이름이 생겨요')).toBe(true)
    expect(planRename([f('/a/x.txt')], [rule('insert', { text: 'a:b' })])[0].problem).toContain('쓸 수 없는')
    expect(planRename([f('/a/보고서 - 복사본 (2).txt')], [rule('remove', { what: 'copy' })])[0].to).toBe('보고서.txt')
    expect(planRename([f('/a/con.txt')], [])[0].problem).toContain('예약')
    expect(planRename([f('/a/1.txt'), f('/b/1.txt')], [])[0].problem).toBeUndefined()
  })
  it('바꿀 글자에 든 $를 그대로 둔다', () => expect(planRename([f('/a/x.txt')], [rule('replace', { find: 'x', to: '$&$1' })])[0].to).toBe('$&$1.txt'))
})

describe('cron', () => {
  it('설명과 다음 실행', () => {
    expect(describeCron(parseCron('*/5 * * * *'))).toBe('5분마다')
    expect(describeCron(parseCron('30 9 * * 1-5'))).toBe('평일 오전 9시 30분에')
    expect(describeCron(parseCron('0 0 1 * *'))).toBe('매월 1일 오전 12시에')
    expect(nextRuns(parseCron('30 9 * * 1-5'), new Date(2026, 11, 25, 10, 0), 2).map((d) => `${d.getMonth() + 1}/${d.getDate()} ${d.getHours()}:${d.getMinutes()}`)).toEqual(['12/28 9:30', '12/29 9:30'])
    expect(nextRuns(parseCron('0 0 29 2 *'), new Date(2026, 0, 1), 1)[0].getFullYear()).toBe(2028)
    expect(() => parseCron('61 * * * *')).toThrow('0~59')
    expect(() => parseCron('* * *')).toThrow('5개')
  })
})

describe('데이터', () => {
  it('CSV 왕복', () => {
    expect(parseCsv('a,"b,1","c ""q"""\n1,2,3')).toEqual([['a', 'b,1', 'c "q"'], ['1', '2', '3']])
    expect(csvToJson('이름,전화,나이\n김,01012345678,30')).toEqual([{ 이름: '김', 전화: '01012345678', 나이: 30 }])
    expect(jsonToCsv([{ a: 1, b: { c: '쉼,표' } }, { a: 2 }])).toBe('a,b.c\n1,"쉼,표"\n2,')
  })
  it('느슨한 JSON', () => {
    expect(looseJson("{a: 1, 'b': 'x', /* 주석 */ \"u\": \"http://a.b\", c: [1,2,],}")).toEqual({ a: 1, b: 'x', u: 'http://a.b', c: [1, 2] })
    expect(() => looseJson('{')).toThrow()
  })
  it('타입 만들기', () => {
    const t = jsonToTs({ id: 1, tags: ['a'], users: [{ n: 'a' }, { n: 'b', x: true }] })
    expect(t).toContain('export interface Root')
    expect(t).toContain('users: User[]')
    expect(t).toContain('x?: boolean')
  })
})

describe('무작위', () => {
  it('비밀번호는 고른 종류를 모두 담는다', () => {
    for (let i = 0; i < 50; i++) {
      const p = password({ length: 12, upper: true, lower: true, digits: true, symbols: true, noLookalike: true })
      expect(p).toHaveLength(12)
      expect(p).toMatch(/[a-z]/)
      expect(p).toMatch(/[A-Z]/)
      expect(p).toMatch(/\d/)
      expect(p).not.toMatch(/[Il1O0o]/)
    }
    expect(strength('123456').level).toBe(0)
    expect(strength('aB3$kP9!xQ2@').level).toBeGreaterThanOrEqual(3)
  })
  it('사다리는 한 사람에 하나씩 이어진다', () => {
    for (let n = 2; n <= 12; n++) {
      const l = makeLadder(n)
      expect(new Set(Array.from({ length: n }, (_, i) => walkLadder(l, i).end)).size).toBe(n)
    }
    expect(makeTeams([1, 2, 3, 4, 5, 6, 7], 3).map((t) => t.length).sort()).toEqual([2, 2, 3])
  })
  it('표시 형식', () => {
    expect(bytes(1536)).toBe('1.5 KB')
    expect(clock(3_725_400)).toBe('1:02:05')
    expect(clock(65_400, true)).toBe('01:05.4')
    expect(safeName('a/b:c?.txt ')).toBe('a_b_c_.txt')
    expect(stem('C:\\x\\.gitignore')).toBe('.gitignore')
  })
})

describe('JSON 오류 자리', () => {
  it('멀쩡한 것은 모두 통과시킨다', () => {
    for (const v of ['1', ' "a\\n\\u00e9" ', '[]', '{}', '[1,-2.5e+3,true,null,[{"a":{}}]]', '{"a":[1,2],"b":{"c":"}"}}\n']) { expect(() => JSON.parse(v)).not.toThrow(); expect(jsonErrorAt(v), v).toBe(-1) }
  })
  it('엔진이 못 읽는 것은 모두 잡고 자리를 짚는다', () => {
    const bad: [string, number][] = [['{"a": }', 6], ['[1,]', 3], ['[1 2]', 3], ['{"a" 1}', 5], ['{,}', 1], ['[1}', 2], ['{"a":1,}', 7], ['[1', 2], ['', 0], ['01', 0], ['{"a":1} x', 8], ["{'a':1}", 1], ['[tru]', 1]]
    for (const [t, at] of bad) { expect(() => JSON.parse(t), t).toThrow(); expect(jsonErrorAt(t), t).toBe(at) }
  })
})
describe('색', () => {
  it('여러 표기를 읽는다', () => {
    expect(parseColor('#0F0')).toEqual([0, 255, 0]); expect(parseColor('rgb(12, 34, 56)')).toEqual([12, 34, 56]); expect(parseColor('hsl(210 100% 50%)')).toEqual([0, 128, 255])
    expect(parseColor('300,0,0')).toBeNull(); expect(parseColor('초록')).toBeNull()
  })
  it('표기를 바꾼다', () => {
    expect(toHex([255, 136, 0])).toBe('#FF8800')
    const [h, s, l] = toHsl([255, 136, 0]); expect(Math.round(h)).toBe(32); expect(s).toBeCloseTo(1); expect(l).toBeCloseTo(0.5)
    const [L, C, H] = toOklch([255, 0, 0]); expect(L).toBeCloseTo(0.628, 2); expect(C).toBeCloseTo(0.2577, 2); expect(H).toBeCloseTo(29.23, 0)
  })
})
describe('도구 목록', () => {
  it('도구마다 화면이 하나씩 있다', () => {
    const views = readdirSync('src/renderer/src/tools/views').map((f) => f.replace('.tsx', '')).sort()
    expect(TOOLS.map((t) => t.id).sort()).toEqual(views)
    expect(new Set(TOOLS.map((t) => t.name)).size).toBe(TOOLS.length)
  })
})
