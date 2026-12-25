import { expect, test } from '@playwright/test'
import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, readdirSync, readFileSync, statSync, utimesSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { crc32 } from 'node:zlib'
import { call, makeImage, open, pickFiles, shot, start, type Run } from './app'

let r: Run
let dir: string
test.beforeAll(async () => { ({ r, dir } = await start()) })
test.afterAll(() => r?.close())
test.beforeEach(() => { r.errors.length = 0 })
test.afterEach(() => { expect(r.errors).toEqual([]) })
const folder = (n: string) => { const d = join(dir, n); mkdirSync(d, { recursive: true }); return d }

test('이름을 한꺼번에 바꾸고 되돌린다', async () => {
  const d = folder('rename')
  for (const n of ['IMG_2.jpg', 'IMG_10.jpg', 'IMG_1.jpg', '여행 메모.txt']) writeFileSync(join(d, n), n)
  const v = await open(r, 'rename')
  await pickFiles(r, [d])
  await v.getByText('이름을 바꿀 파일을 놓으세요').click()
  await v.getByRole('button', { name: '글자 바꾸기' }).click()
  await v.getByLabel('찾을 말').fill('IMG_')
  await v.getByLabel('바꿀 말').fill('제주도 ')
  await v.getByRole('button', { name: '글자 넣기' }).click()
  await v.getByLabel('넣을 말').fill('2026 ')
  await expect(v.locator('tr.chg')).toHaveCount(4)
  await shot(r, 'f-rename')
  await v.getByRole('button', { name: '4개 이름 바꾸기' }).click()
  await expect.poll(() => readdirSync(d).sort()).toEqual(['2026 여행 메모.txt', '2026 제주도 1.jpg', '2026 제주도 10.jpg', '2026 제주도 2.jpg'])
  expect(readFileSync(join(d, '2026 제주도 10.jpg'), 'utf8')).toBe('IMG_10.jpg')
  await v.getByRole('button', { name: '지난 작업 되돌리기' }).click()
  await v.locator('dialog').getByRole('button', { name: '되돌리기' }).first().click()
  await r.page.locator('dialog').last().getByRole('button', { name: '되돌리기' }).click()
  await expect.poll(() => readdirSync(d).sort()).toEqual(['IMG_1.jpg', 'IMG_10.jpg', 'IMG_2.jpg', '여행 메모.txt'])
})

test('이름을 서로 맞바꾸고, 중간이 막혀도 파일을 잃지 않는다', async () => {
  const d = folder('chain')
  const read = () => Object.fromEntries(readdirSync(d).sort().map((n) => [n, readFileSync(join(d, n), 'utf8')]))
  const go = (m: [string, string][]) => call<{ done: number; failed: { path: string; error: string }[] }>(r, 'files.rename', m.map(([a, b]) => [join(d, a), b]))
  for (const n of ['1', '2', '3', '4', '5']) writeFileSync(join(d, `${n}.txt`), `내용 ${n}`)
  // 맞바꾸기
  expect(await go([['1.txt', '2.txt'], ['2.txt', '1.txt']])).toEqual({ done: 2, failed: [] })
  expect(read()).toMatchObject({ '1.txt': '내용 2', '2.txt': '내용 1' })
  await go([['1.txt', '2.txt'], ['2.txt', '1.txt']])
  // 4는 고르지 않은 파일이라 3 → 4가 막히고, 앞의 것도 차례로 막힌다. 5 → 6만 된다.
  const x = await go([['1.txt', '2.txt'], ['2.txt', '3.txt'], ['3.txt', '4.txt'], ['5.txt', '6.txt']])
  expect(x.done).toBe(1); expect(x.failed.length).toBe(3)
  expect(read()).toEqual({ '1.txt': '내용 1', '2.txt': '내용 2', '3.txt': '내용 3', '4.txt': '내용 4', '6.txt': '내용 5' })
  // 한 칸씩 밀기
  expect((await go([['1.txt', '2.txt'], ['2.txt', '3.txt'], ['3.txt', '4.txt'], ['4.txt', '5.txt']])).failed).toEqual([])
  expect(read()).toEqual({ '2.txt': '내용 1', '3.txt': '내용 2', '4.txt': '내용 3', '5.txt': '내용 4', '6.txt': '내용 5' })
})
test('중복 파일을 찾는다', async () => {
  const d = folder('dup'); const e = folder('dup/안쪽')
  const big = Buffer.alloc(300_000, 7)
  writeFileSync(join(d, '원본.bin'), big); writeFileSync(join(e, '복사본.bin'), big); writeFileSync(join(d, '다른.bin'), Buffer.alloc(300_000, 8))
  utimesSync(join(d, '원본.bin'), 1e9, 1e9)
  const almost = Buffer.from(big); almost[150_000] = 9
  writeFileSync(join(d, '한 글자만 다른.bin'), almost)
  const v = await open(r, 'duplicates')
  await pickFiles(r, [d])
  await v.getByText('살펴볼 폴더를 놓으세요').click()
  await v.getByRole('button', { name: '찾기', exact: true }).click()
  await expect(v.locator('.dup')).toHaveCount(1)
  await expect(v.locator('.dup li')).toHaveCount(2)
  await expect(v.locator('.dup li.sel-del')).toContainText('복사본.bin')
  await shot(r, 'f-duplicates')
})

test('폴더를 종류별로 나누고 되돌린다', async () => {
  const d = folder('organize')
  for (const n of ['사진.jpg', '노래.mp3', '보고서.pdf', '표.xlsx', '영상.mp4', '설치.exe']) writeFileSync(join(d, n), n)
  const v = await open(r, 'organize')
  await pickFiles(r, [d])
  await v.getByText('정리할 폴더를 놓으세요').click()
  await expect(v.getByRole('button', { name: '6개 옮기기' })).toBeEnabled()
  await shot(r, 'f-organize')
  await v.getByRole('button', { name: '6개 옮기기' }).click()
  await expect.poll(() => readdirSync(d, { withFileTypes: true }).every((x) => x.isDirectory())).toBe(true)
  await v.getByRole('button', { name: '되돌리기' }).click()
  await expect.poll(() => readdirSync(d).sort()).toEqual(['노래.mp3', '보고서.pdf', '사진.jpg', '설치.exe', '영상.mp4', '표.xlsx'])
})

/** 이름을 CP949로 적은 옛날식 ZIP */
function oldZip(items: [Buffer, Buffer][]) {
  const local: Buffer[] = []; const central: Buffer[] = []
  let at = 0
  for (const [name, data] of items) {
    const h = Buffer.alloc(30); h.writeUInt32LE(0x04034b50, 0); h.writeUInt16LE(20, 4); h.writeUInt32LE(crc32(data), 14); h.writeUInt32LE(data.length, 18); h.writeUInt32LE(data.length, 22); h.writeUInt16LE(name.length, 26)
    const c = Buffer.alloc(46); c.writeUInt32LE(0x02014b50, 0); c.writeUInt16LE(20, 4); c.writeUInt16LE(20, 6); c.writeUInt32LE(crc32(data), 16); c.writeUInt32LE(data.length, 20); c.writeUInt32LE(data.length, 24); c.writeUInt16LE(name.length, 28); c.writeUInt32LE(at, 42)
    local.push(h, name, data); central.push(c, name)
    at += 30 + name.length + data.length
  }
  const cd = Buffer.concat(central)
  const e = Buffer.alloc(22); e.writeUInt32LE(0x06054b50, 0); e.writeUInt16LE(items.length, 8); e.writeUInt16LE(items.length, 10); e.writeUInt32LE(cd.length, 12); e.writeUInt32LE(at, 16)
  return Buffer.concat([...local, cd, e])
}
test('깨진 한글 이름의 ZIP을 풀고, 폴더 밖으로는 쓰지 않는다', async () => {
  const d = folder('unzip')
  const cp = (hex: string, tail = '.txt') => Buffer.concat([Buffer.from(hex, 'hex'), Buffer.from(tail)])
  const zip = join(d, '옛날.zip')
  writeFileSync(zip, oldZip([[cp('c7d1b1db'), Buffer.from('안녕')], [Buffer.from('../밖으로.txt'), Buffer.from('나쁜 파일')]]))
  const v = await open(r, 'zip')
  await pickFiles(r, [zip])
  await v.getByText('ZIP을 놓으면 풀고').click()
  await expect(v.locator('.ziplist')).toContainText('한글.txt')
  await shot(r, 'f-unzip')
  await v.getByRole('button', { name: '여기에 풀기' }).click()
  await expect(v.locator('.done')).toBeVisible()
  expect(existsSync(join(dir, '밖으로.txt'))).toBe(false)
  const out = readdirSync(d, { recursive: true }).map(String)
  expect(out.some((p) => p.endsWith('한글.txt'))).toBe(true)
  await v.locator('.done').getByRole('button', { name: '닫기' }).click()
})
test('묶은 ZIP을 다시 풀면 똑같다', async () => {
  const d = folder('zip/자료'); mkdirSync(join(d, '빈 폴더')); mkdirSync(join(d, '속'))
  const big = Buffer.from(Array.from({ length: 200_000 }, (_, i) => (i * 7919) % 251))
  writeFileSync(join(d, '큰 파일.bin'), big); writeFileSync(join(d, '속', '메모.txt'), '가나다'.repeat(5000)); writeFileSync(join(d, '빈 파일.txt'), '')
  const v = await open(r, 'zip')
  await pickFiles(r, [d])
  await v.getByText('ZIP을 놓으면 풀고').click()
  await v.getByRole('button', { name: /ZIP|묶기|만들기/ }).last().click()
  await expect(v.locator('.done')).toBeVisible()
  const made = readdirSync(join(dir, 'zip')).find((n) => n.endsWith('.zip'))!
  const res = await call<{ dir: string; count: number }>(r, 'files.unzip', 'z1', join(dir, 'zip', made), 'auto')
  const all = readdirSync(res.dir, { recursive: true }).map(String)
  const find = (n: string) => join(res.dir, all.find((p) => p.endsWith(n))!)
  expect(readFileSync(find('큰 파일.bin')).equals(big)).toBe(true)
  expect(readFileSync(find('메모.txt'), 'utf8')).toBe('가나다'.repeat(5000))
  expect(statSync(find('빈 파일.txt')).size).toBe(0)
  expect(all.some((p) => p.endsWith('빈 폴더'))).toBe(true)
})

test('파일을 잠그고, 틀린 비밀번호는 거절하고, 바뀐 파일은 알아챈다', async () => {
  const d = folder('lock')
  const src = join(d, '계약서.bin')
  const data = Buffer.from(Array.from({ length: 2_500_000 }, (_, i) => (i * 31) % 253))
  writeFileSync(src, data)
  const v = await open(r, 'lock')
  await pickFiles(r, [src])
  await v.getByText('잠그거나 풀 파일을 놓으세요').click()
  await v.getByLabel('비밀번호', { exact: true }).fill('correct horse 배터리 42!')
  await v.getByLabel('한 번 더').fill('correct horse 배터리 42!')
  await shot(r, 'f-lock')
  await v.getByRole('button', { name: '1개 잠그기' }).click()
  await expect(v.locator('.done')).toBeVisible()
  const made = join(d, readdirSync(d).find((n) => n.endsWith('.ttuk'))!)
  expect(readFileSync(made).includes(data.subarray(0, 64))).toBe(false)
  await expect(call(r, 'files.unlock', 'u1', [made], '틀린 비밀번호', false)).rejects.toThrow(/비밀번호/)
  const ok = await call<unknown>(r, 'files.unlock', 'u2', [made], 'correct horse 배터리 42!', false)
  expect(ok).toBeTruthy()
  const copies = readdirSync(d).filter((n) => n.endsWith('.bin'))
  expect(copies.length).toBe(2)
  for (const c of copies) expect(readFileSync(join(d, c)).equals(data)).toBe(true)
  const broken = readFileSync(made); broken[broken.length - 100] ^= 1
  const bad = join(d, '손상.ttuk'); writeFileSync(bad, broken)
  await expect(call(r, 'files.unlock', 'u3', [bad], 'correct horse 배터리 42!', false)).rejects.toThrow()
  expect(readdirSync(d).filter((n) => n.endsWith('.bin')).length).toBe(2)
})

test('파일 지문이 맞는다', async () => {
  const d = folder('hash'); const f = join(d, 'a.bin'); const data = Buffer.alloc(3_000_000, 'ttuk')
  writeFileSync(f, data)
  const v = await open(r, 'hash')
  await v.getByLabel('SHA-512').check(); await v.getByLabel('SHA-1', { exact: true }).check()
  await pickFiles(r, [f])
  await v.getByText('확인할 파일을 놓으세요').click()
  for (const a of ['sha256', 'sha512', 'sha1', 'md5']) await expect(v.locator('.panel')).toContainText(createHash(a).update(data).digest('hex'))
  await v.getByLabel('맞춰 볼 값').fill(createHash('sha256').update(data).digest('hex').toUpperCase())
  await expect(v.getByText('똑같아요')).toBeVisible()
  await shot(r, 'f-hash')
  await v.getByLabel('맞춰 볼 값').fill(createHash('sha256').update('x').digest('hex'))
  await expect(v.getByText('다른 파일이에요')).toBeVisible()
})

test('용량을 분석한다', async () => {
  const d = folder('disk')
  for (const [n, s] of [['영상', 900_000], ['사진', 400_000], ['문서', 90_000]] as const) { mkdirSync(join(d, n)); for (let i = 0; i < 3; i++) writeFileSync(join(d, n, `${n}${i}.bin`), Buffer.alloc(s + i * 1000)) }
  writeFileSync(join(d, '낱개.zip'), Buffer.alloc(200_000))
  const v = await open(r, 'disk')
  await pickFiles(r, [d])
  await v.getByText('또는 폴더를 골라 보세요').click()
  await expect(v.locator('.treemap button').first()).toContainText('영상')
  await shot(r, 'f-disk')
  await v.locator('.treemap button').first().click()
  await expect(v.locator('.crumbs')).toContainText('영상')
})

test('임시 파일 청소는 살펴보기만 해도 된다', async () => {
  const v = await open(r, 'cleaner')
  await v.getByRole('button', { name: '살펴보기' }).click()
  await expect(v.getByRole('button', { name: /비우기/ }).or(v.getByText('비울 것이 없어요'))).toBeVisible({ timeout: 30_000 })
  await shot(r, 'f-cleaner')
})

test('파일을 끌어다 놓으면 할 수 있는 일이 나온다', async () => {
  const p = await makeImage(r, join(folder('drop'), '사진.png'))
  await r.page.locator('.nav').getByRole('button', { name: '처음 화면' }).click()
  await pickFiles(r, [p])
  await r.page.getByRole('button', { name: '파일 고르기' }).click()
  await expect(r.page.locator('dialog')).toBeVisible()
  await shot(r, 'f-dropsheet')
  await r.page.locator('dialog').getByRole('button', { name: /글자 추출|글자/ }).first().click()
  await expect(r.page.locator('[data-tool="ocr"]')).toBeVisible()
})
