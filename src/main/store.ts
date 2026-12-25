import { app, safeStorage } from 'electron'
import { randomUUID } from 'node:crypto'
import { closeSync, existsSync, fsyncSync, mkdirSync, openSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'

const all = new Set<Store<unknown>>()

/** 사용자 폴더의 JSON 한 개. 임시 파일에 쓴 뒤 바꿔치기해서 도중에 꺼져도 깨지지 않는다. */
export class Store<T> {
  private value: T | undefined
  private timer: NodeJS.Timeout | undefined
  constructor(private name: string, private init: () => T, private secret = false) {
    all.add(this as Store<unknown>)
  }
  private get file() {
    return join(app.getPath('userData'), 'data', this.name + (this.secret ? '.dat' : '.json'))
  }
  get(): T {
    if (this.value !== undefined) return this.value
    const base = this.init()
    try {
      const raw = readFileSync(this.file)
      // 앞 1바이트: 1이면 운영체제 계정 키로 암호화됨
      const text = !this.secret ? raw.toString('utf8') : raw[0] === 1 ? safeStorage.decryptString(raw.subarray(1)) : raw.subarray(1).toString('utf8')
      const saved = JSON.parse(text) as T
      this.value = Array.isArray(base) || typeof base !== 'object' || base === null ? saved : { ...base, ...saved }
    } catch {
      // 읽지 못하는 파일은 지우지 않고 옆으로 치워 둔다
      if (existsSync(this.file)) try { renameSync(this.file, `${this.file}.bad-${Date.now()}`) } catch { /* 그대로 둔다 */ }
      this.value = base
    }
    return this.value
  }
  set(next: T) {
    this.value = next
    this.timer ??= setTimeout(() => this.flush(), 250)
    return next
  }
  update(fn: (v: T) => T) {
    return this.set(fn(this.get()))
  }
  flush() {
    if (!this.timer || this.value === undefined) return
    clearTimeout(this.timer)
    this.timer = undefined
    const text = JSON.stringify(this.value)
    const locked = this.secret && safeStorage.isEncryptionAvailable()
    const data = this.secret ? Buffer.concat([Buffer.from([locked ? 1 : 0]), locked ? safeStorage.encryptString(text) : Buffer.from(text)]) : text
    mkdirSync(dirname(this.file), { recursive: true })
    const tmp = `${this.file}.${process.pid}.tmp`
    // 이름을 바꾸기 전에 디스크까지 내려보낸다. 그래야 갑자기 전원이 꺼져도 빈 파일이 남지 않는다.
    const fd = openSync(tmp, 'w')
    try { writeFileSync(fd, data); fsyncSync(fd) } finally { closeSync(fd) }
    renameSync(tmp, this.file)
  }
}
export const flushAll = () => {
  for (const s of all) try { s.flush() } catch (e) { console.error('저장 실패', e) }
}
export const newId = () => randomUUID().slice(0, 13)
