// 플랫폼에 맞는 ffmpeg 실행 파일을 vendor/ffmpeg/<플랫폼>/ 에 받아 둔다.
import { createHash } from 'node:crypto'
import { chmod, mkdir, readFile, rename, stat, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { gunzipSync } from 'node:zlib'

const TAG = 'b6.1.1'
const target = process.argv[2] ?? `${process.platform}-${process.arch}`
const exe = target.startsWith('win32') ? 'ffmpeg.exe' : 'ffmpeg'
const dir = join(import.meta.dirname, '..', 'vendor', 'ffmpeg', target)
const file = join(dir, exe)
const lockPath = join(import.meta.dirname, 'ffmpeg.lock.json')
const lock = JSON.parse(await readFile(lockPath, 'utf8').catch(() => '{}'))
const sha = (buf) => createHash('sha256').update(buf).digest('hex')

if (await stat(file).catch(() => null)) {
  if (!lock[target] || sha(await readFile(file)) === lock[target]) {
    console.log(`ffmpeg ${target} 이미 있음`)
    process.exit(0)
  }
}
const url = `https://github.com/eugeneware/ffmpeg-static/releases/download/${TAG}/ffmpeg-${target}.gz`
console.log(`받는 중: ${url}`)
const res = await fetch(url)
if (!res.ok) throw new Error(`ffmpeg 다운로드 실패: HTTP ${res.status}`)
const bin = gunzipSync(Buffer.from(await res.arrayBuffer()))
const digest = sha(bin)
if (lock[target] && lock[target] !== digest) throw new Error(`ffmpeg 해시 불일치: ${digest}`)
await mkdir(dir, { recursive: true })
await writeFile(file + '.part', bin)
await rename(file + '.part', file)
if (exe === 'ffmpeg') await chmod(file, 0o755)
if (!lock[target]) {
  lock[target] = digest
  await writeFile(lockPath, JSON.stringify(lock, null, 2) + '\n')
}
console.log(`ffmpeg ${target} 준비 완료 (${(bin.length / 1e6).toFixed(0)}MB)`)
