import { createCipheriv, createDecipheriv, createHash, randomBytes, scryptSync } from 'node:crypto'
import { createReadStream, createWriteStream, type Dirent, type Stats } from 'node:fs'
import { lstat, mkdir, open, readdir, rename, rm, stat, utimes, type FileHandle } from 'node:fs/promises'
import { basename, dirname, extname, join, relative, resolve, sep } from 'node:path'
import { once } from 'node:events'
import { pipeline } from 'node:stream/promises'
import { Readable, Transform } from 'node:stream'
import { parentPort, workerData } from 'node:worker_threads'
import { crc32, createDeflateRaw, createInflateRaw } from 'node:zlib'
import type { DiskNode, DiskReport, DupGroup, JobProgress, ZipEntry } from '@shared/types'

let cancelled = false
parentPort!.on('message', () => (cancelled = true))
const check = () => { if (cancelled) throw Object.assign(new Error('멈췄어요'), { name: 'AbortError' }) }
const progress = (data: Omit<JobProgress, 'id'>) => parentPort!.postMessage({ type: 'progress', data })
const userError = (message: string) => Object.assign(new Error(message), { user: true })

const SYSTEM_DIRS = new Set(['$recycle.bin', 'system volume information', '$windows.~bt', '$winreagent', 'config.msi'])
const freeName = async (path: string) => {
  const ext = extname(path)
  const base = path.slice(0, path.length - ext.length)
  for (let i = 0; ; i++) {
    const p = i ? `${base} (${i})${ext}` : path
    if (!(await stat(p).catch(() => null))) return p
  }
}

async function* walk(root: string, skipDirs: Set<string>, onSkip?: () => void, onEmpty?: (dir: string) => void): AsyncGenerator<{ path: string; st: Stats }> {
  const stack = [root]
  while (stack.length) {
    check()
    const dir = stack.pop()!
    let items: Dirent[]
    try { items = await readdir(dir, { withFileTypes: true }) } catch { onSkip?.(); continue }
    if (!items.length) onEmpty?.(dir)
    const files: string[] = []
    for (const it of items) {
      if (it.isSymbolicLink()) continue
      const p = join(dir, it.name)
      if (it.isDirectory()) { if (!skipDirs.has(it.name.toLowerCase())) stack.push(p) } else if (it.isFile()) files.push(p)
    }
    for (let i = 0; i < files.length; i += 64) {
      const part = await Promise.all(files.slice(i, i + 64).map(async (path) => ({ path, st: await lstat(path).catch(() => null) })))
      for (const x of part) if (x.st) yield { path: x.path, st: x.st }; else onSkip?.()
    }
  }
}

async function hashFile(path: string, algo: string, limit?: number, onBytes?: (n: number) => void) {
  const h = createHash(algo)
  for await (const chunk of createReadStream(path, { highWaterMark: 1 << 20, end: limit ? limit - 1 : undefined })) {
    check()
    h.update(chunk as Buffer)
    onBytes?.((chunk as Buffer).length)
  }
  return h.digest('hex')
}

/** 원드라이브처럼 클라우드에만 있는 파일. 내용을 읽으면 통째로 내려받게 되니 건너뛴다. */
const onlineOnly = (st: Stats) => process.platform === 'win32' && st.size > 4096 && st.blocks === 0

async function duplicates({ roots, minSize, skipDev }: { roots: string[]; minSize: number; skipDev: boolean }): Promise<DupGroup[]> {
  const skip = new Set([...SYSTEM_DIRS, ...(skipDev ? ['node_modules', '.git', 'windows', 'program files', 'program files (x86)', 'programdata', 'appdata'] : [])])
  const bySize = new Map<number, { path: string; mtime: number; key: string }[]>()
  let count = 0
  const seen = new Set<string>()
  for (const root of roots)
    for await (const { path, st } of walk(root, skip)) {
      const key = process.platform === 'win32' ? path.toLowerCase() : path
      if (st.size < Math.max(1, minSize) || seen.has(key) || onlineOnly(st)) continue
      seen.add(key)
      // 하드 링크로 묶인 파일은 지워도 자리가 늘지 않으니 하나로 친다
      const list = bySize.get(st.size) ?? bySize.set(st.size, []).get(st.size)!
      const ino = st.nlink > 1 ? `${st.dev}:${st.ino}` : path
      if (!list.some((x) => x.key === ino)) list.push({ path, mtime: st.mtimeMs, key: ino })
      if (++count % 200 === 0) progress({ text: '파일을 훑어보는 중', count })
    }
  const candidates = [...bySize].filter(([, l]) => l.length > 1)
  const total = candidates.reduce((n, [size, l]) => n + Math.min(size, 65536) * l.length, 0) || 1
  let done = 0
  const groupBy = async (size: number, files: { path: string; mtime: number }[], limit?: number) => {
    const m = new Map<string, typeof files>()
    for (const f of files) {
      const h = await hashFile(f.path, 'sha256', limit).catch((e) => { if (e.name === 'AbortError') throw e; return null })
      done += Math.min(size, limit ?? size)
      if (h) (m.get(h) ?? m.set(h, []).get(h)!).push(f)
    }
    return [...m.values()].filter((g) => g.length > 1)
  }
  const second: [number, { path: string; mtime: number }[]][] = []
  const out: DupGroup[] = []
  for (const [size, files] of candidates) {
    for (const g of await groupBy(size, files, 65536)) (size <= 65536 ? out.push({ size, files: g }) : second.push([size, g]))
    progress({ text: '앞부분을 견주는 중', ratio: (done / total) * 0.3 })
  }
  const total2 = second.reduce((n, [s, g]) => n + s * g.length, 0) || 1
  done = 0
  for (const [size, files] of second) {
    for (const g of await groupBy(size, files)) out.push({ size, files: g })
    progress({ text: '내용을 끝까지 견주는 중', ratio: 0.3 + (done / total2) * 0.7 })
  }
  return out
    .map((g) => ({ size: g.size, files: g.files.map(({ path, mtime }) => ({ path, mtime })).sort((a, b) => a.mtime - b.mtime) }))
    .sort((a, b) => b.size * (b.files.length - 1) - a.size * (a.files.length - 1))
}

async function disk({ root }: { root: string }): Promise<DiskReport> {
  const tree: DiskNode = { name: root, path: root, size: 0, files: 0, dir: true, children: [] }
  const dirs = new Map<string, DiskNode>([[root, tree]])
  const exts = new Map<string, { size: number; count: number }>()
  let big: DiskReport['big'] = []
  let floor = 0
  let skipped = 0
  let count = 0
  const nodeOf = (dir: string): DiskNode => {
    const hit = dirs.get(dir)
    if (hit) return hit
    const parent = nodeOf(dirname(dir))
    const n: DiskNode = { name: basename(dir), path: dir, size: 0, files: 0, dir: true, children: [] }
    parent.children!.push(n)
    dirs.set(dir, n)
    return n
  }
  for await (const { path, st } of walk(root, SYSTEM_DIRS, () => skipped++)) {
    const size = st.size
    const parent = nodeOf(dirname(path))
    parent.children!.push({ name: basename(path), path, size, files: 1, dir: false })
    const ext = extname(path).slice(1).toLowerCase() || '(없음)'
    const e = exts.get(ext) ?? exts.set(ext, { size: 0, count: 0 }).get(ext)!
    e.size += size
    e.count++
    if (size > floor) {
      big.push({ path, size, mtime: st.mtimeMs })
      if (big.length > 400) { big = big.sort((a, b) => b.size - a.size).slice(0, 200); floor = big.at(-1)!.size }
    }
    if (++count % 500 === 0) progress({ text: relative(root, dirname(path)).slice(0, 80), count })
  }
  const sum = (n: DiskNode) => {
    if (!n.dir) return
    n.children!.forEach(sum)
    n.size = n.children!.reduce((s, c) => s + c.size, 0)
    n.files = n.children!.reduce((s, c) => s + c.files, 0)
  }
  sum(tree)
  const min = tree.size * 0.0004
  const prune = (n: DiskNode) => {
    if (!n.children) return
    n.children.sort((a, b) => b.size - a.size)
    const keep = n.children.filter((c, i) => c.size >= min && i < 60)
    const rest = n.children.filter((c) => !keep.includes(c))
    if (rest.length > 1) keep.push({ name: `그 밖의 ${rest.length}개`, path: '', dir: false, size: rest.reduce((s, c) => s + c.size, 0), files: rest.reduce((s, c) => s + c.files, 0) })
    else keep.push(...rest)
    n.children = keep
    keep.forEach(prune)
  }
  prune(tree)
  return { root: tree, big: big.sort((a, b) => b.size - a.size).slice(0, 200), exts: [...exts].map(([ext, v]) => ({ ext, ...v })).sort((a, b) => b.size - a.size).slice(0, 40), skipped }
}

async function hashes({ paths, algos }: { paths: string[]; algos: string[] }) {
  const sizes = await Promise.all(paths.map(async (p) => (await stat(p)).size))
  const total = sizes.reduce((a, b) => a + b, 0) || 1
  let done = 0
  const out: { path: string; size: number; values: Record<string, string> }[] = []
  for (const [i, path] of paths.entries()) {
    const hs = algos.map((a) => createHash(a))
    for await (const chunk of createReadStream(path, { highWaterMark: 1 << 20 })) {
      check()
      hs.forEach((h) => h.update(chunk as Buffer))
      done += (chunk as Buffer).length
      progress({ ratio: done / total, text: basename(path) })
    }
    out.push({ path, size: sizes[i], values: Object.fromEntries(hs.map((h, k) => [algos[k], h.digest('hex')])) })
  }
  return out
}

// ── 잠그기 ───────────────────────────────────────────────────
// 머리말: "TTUK" | 판 1 | logN 1 | salt 16 | nonce 앞부분 7
// 본문: 1MiB씩 AES-256-GCM. nonce = 앞부분 7 + 순번 4 + 마지막 표시 1. 머리말 전체를 AAD로 묶는다.
// 첫 조각은 원래 이름과 크기를 담은 JSON이다.
const MAGIC = Buffer.from('TTUK')
const LOG_N = 17
const PART = 1 << 20
const HEAD = 4 + 1 + 1 + 16 + 7
const nonce = (prefix: Buffer, n: number, last: boolean) => {
  const b = Buffer.alloc(12)
  prefix.copy(b)
  b.writeUInt32BE(n, 7)
  b[11] = last ? 1 : 0
  return b
}
const deriveKey = (pw: string, salt: Buffer, logN: number) => scryptSync(pw.normalize('NFC'), salt, 32, { N: 2 ** logN, r: 8, p: 1, maxmem: 512 * 1024 * 1024 })
const readFull = async (fh: FileHandle, size: number, pos: number) => {
  const buf = Buffer.allocUnsafe(size)
  let got = 0
  while (got < size) {
    const { bytesRead } = await fh.read(buf, got, size - got, pos + got)
    if (!bytesRead) break
    got += bytesRead
  }
  return buf.subarray(0, got)
}

async function encrypt({ paths, password }: { paths: string[]; password: string }) {
  const total = (await Promise.all(paths.map(async (p) => (await stat(p)).size))).reduce((a, b) => a + b, 0) || 1
  let done = 0
  const out: string[] = []
  for (const path of paths) {
    const { size, mtimeMs } = await stat(path)
    const head = Buffer.concat([MAGIC, Buffer.from([1, LOG_N]), randomBytes(16), randomBytes(7)])
    const key = deriveKey(password, head.subarray(6, 22), LOG_N)
    const prefix = head.subarray(22, 29)
    const target = await freeName(`${path}.ttuk`)
    const tmp = `${target}.part`
    const src = await open(path, 'r')
    const dst = await open(tmp, 'w')
    try {
      await dst.write(head)
      let n = 0
      const seal = async (plain: Buffer, last: boolean) => {
        const c = createCipheriv('aes-256-gcm', key, nonce(prefix, n++, last))
        c.setAAD(head)
        const body = Buffer.concat([c.update(plain), c.final(), c.getAuthTag()])
        await dst.write(body)
      }
      const meta = Buffer.from(JSON.stringify({ name: basename(path), size, mtime: mtimeMs }))
      const len = Buffer.alloc(4)
      len.writeUInt32BE(meta.length + 16)
      await dst.write(len)
      await seal(meta, false)
      for (let pos = 0; pos < size || pos === 0; pos += PART) {
        check()
        const part = await readFull(src, Math.min(PART, size - pos), pos)
        await seal(part, pos + PART >= size)
        done += part.length
        progress({ ratio: done / total, text: basename(path) })
        if (size === 0) break
      }
      await dst.sync()
      await dst.close()
      await rename(tmp, target)
      out.push(target)
    } catch (e) {
      await dst.close().catch(() => {})
      await rm(tmp, { force: true })
      throw e
    } finally {
      await src.close()
    }
  }
  return out
}

async function decrypt({ paths, password }: { paths: string[]; password: string }) {
  const total = (await Promise.all(paths.map(async (p) => (await stat(p)).size))).reduce((a, b) => a + b, 0) || 1
  let done = 0
  const out: string[] = []
  for (const path of paths) {
    const { size } = await stat(path)
    const src = await open(path, 'r')
    let tmp = ''
    let dst: FileHandle | undefined
    try {
      const head = await readFull(src, HEAD + 4, 0)
      if (head.length < HEAD + 4 || !head.subarray(0, 4).equals(MAGIC)) throw userError(`뚝딱으로 잠근 파일이 아니에요: ${basename(path)}`)
      if (head[4] !== 1 || head[5] < 14 || head[5] > 20) throw userError('더 새로운 판에서 잠근 파일이에요. 앱을 업데이트해 주세요')
      const aad = head.subarray(0, HEAD)
      const key = deriveKey(password, aad.subarray(6, 22), aad[5])
      const prefix = aad.subarray(22, 29)
      let n = 0
      const unseal = (body: Buffer, last: boolean, first = false) => {
        try {
          const d = createDecipheriv('aes-256-gcm', key, nonce(prefix, n++, last))
          d.setAAD(aad)
          d.setAuthTag(body.subarray(-16))
          return Buffer.concat([d.update(body.subarray(0, -16)), d.final()])
        } catch {
          throw userError(first ? '비밀번호가 맞지 않아요' : `파일이 손상됐어요: ${basename(path)}`)
        }
      }
      const metaLen = head.readUInt32BE(HEAD)
      if (metaLen > 65536 || metaLen < 17) throw userError(`파일이 손상됐어요: ${basename(path)}`)
      const meta = JSON.parse(unseal(await readFull(src, metaLen, HEAD + 4), false, true).toString()) as { name: string; size: number; mtime: number }
      const target = await freeName(join(dirname(path), basename(meta.name.replace(/\\/g, '/'))))
      tmp = `${target}.part`
      dst = await open(tmp, 'w')
      for (let pos = HEAD + 4 + metaLen; pos < size; pos += PART + 16) {
        check()
        const part = await readFull(src, Math.min(PART + 16, size - pos), pos)
        await dst.write(unseal(part, pos + PART + 16 >= size))
        done += part.length
        progress({ ratio: done / total, text: meta.name })
      }
      await dst.close()
      dst = undefined
      if ((await stat(tmp)).size !== meta.size) throw userError(`파일이 손상됐어요: ${basename(path)}`)
      await rename(tmp, target)
      await utimes(target, new Date(), new Date(meta.mtime)).catch(() => {})
      out.push(target)
    } catch (e) {
      await dst?.close().catch(() => {})
      if (tmp) await rm(tmp, { force: true })
      throw e
    } finally {
      await src.close()
    }
  }
  return out
}

// ── ZIP ─────────────────────────────────────────────────────
const U32 = 0xffffffff
interface ZipItem extends ZipEntry { method: number; crc: number; packed: number; offset: number; time: Date }

function decodeName(raw: Buffer, utf8: boolean, force: 'auto' | 'cp949' | 'utf8') {
  if (force === 'utf8' || (force === 'auto' && utf8)) return new TextDecoder('utf-8').decode(raw)
  if (force === 'auto') {
    try { return new TextDecoder('utf-8', { fatal: true }).decode(raw) } catch { /* 한글 윈도우에서 만든 옛 ZIP */ }
  }
  return new TextDecoder('euc-kr').decode(raw)
}

async function readZip(fh: FileHandle, encoding: 'auto' | 'cp949' | 'utf8'): Promise<ZipItem[]> {
  const { size } = await fh.stat()
  const tailLen = Math.min(size, 65557)
  const tail = await readFull(fh, tailLen, size - tailLen)
  const at = tail.lastIndexOf(Buffer.from([0x50, 0x4b, 5, 6]))
  if (at < 0) throw userError('ZIP 파일이 아니거나 손상됐어요')
  let count = tail.readUInt16LE(at + 10)
  let dirSize = tail.readUInt32LE(at + 12)
  let dirAt = tail.readUInt32LE(at + 16)
  if (at >= 20 && tail.readUInt32LE(at - 20) === 0x07064b50) {
    const e = await readFull(fh, 56, Number(tail.readBigUInt64LE(at - 12)))
    count = Number(e.readBigUInt64LE(32))
    dirSize = Number(e.readBigUInt64LE(40))
    dirAt = Number(e.readBigUInt64LE(48))
  }
  if (dirSize > 512 * 1024 * 1024 || dirAt + dirSize > size) throw userError('ZIP 파일이 손상됐어요')
  const d = await readFull(fh, dirSize, dirAt)
  const items: ZipItem[] = []
  for (let p = 0, i = 0; i < count && p + 46 <= d.length; i++) {
    if (d.readUInt32LE(p) !== 0x02014b50) throw userError('ZIP 파일이 손상됐어요')
    const flags = d.readUInt16LE(p + 8)
    const [nl, el, cl] = [d.readUInt16LE(p + 28), d.readUInt16LE(p + 30), d.readUInt16LE(p + 32)]
    const [t, dt] = [d.readUInt16LE(p + 12), d.readUInt16LE(p + 14)]
    let [packed, real, offset] = [d.readUInt32LE(p + 20), d.readUInt32LE(p + 24), d.readUInt32LE(p + 42)]
    const extra = d.subarray(p + 46 + nl, p + 46 + nl + el)
    let name = decodeName(d.subarray(p + 46, p + 46 + nl), !!(flags & 0x800), encoding)
    for (let x = 0; x + 4 <= extra.length; ) {
      const [id, len] = [extra.readUInt16LE(x), extra.readUInt16LE(x + 2)]
      const body = extra.subarray(x + 4, x + 4 + len)
      if (id === 1) {
        let q = 0
        const next = () => { const v = Number(body.readBigUInt64LE(q)); q += 8; return v }
        if (real === U32) real = next()
        if (packed === U32) packed = next()
        if (offset === U32) offset = next()
      } else if (id === 0x7075 && encoding === 'auto' && body.length > 5) name = body.subarray(5).toString('utf8')
      x += 4 + len
    }
    name = name.replace(/\\/g, '/').normalize('NFC')
    items.push({
      name, size: real, packed, offset, dir: name.endsWith('/'), encrypted: !!(flags & 1), method: d.readUInt16LE(p + 10), crc: d.readUInt32LE(p + 16),
      time: new Date((dt >> 9) + 1980, ((dt >> 5) & 15) - 1, dt & 31, t >> 11, (t >> 5) & 63, (t & 31) * 2),
    })
    p += 46 + nl + el + cl
  }
  return items
}

async function zipList({ path, encoding }: { path: string; encoding: 'auto' | 'cp949' | 'utf8' }): Promise<ZipEntry[]> {
  const fh = await open(path, 'r')
  try { return (await readZip(fh, encoding)).map(({ name, size, dir, encrypted }) => ({ name, size, dir, encrypted })) } finally { await fh.close() }
}

const safePart = (s: string) => (s.replace(/[<>:"|?*\u0000-\u001f]/g, '_').replace(/[. ]+$/, '') || '_').replace(/^(con|prn|aux|nul|com\d|lpt\d)(?=\.|$)/i, '_$1')
async function unzip({ path, outDir, encoding }: { path: string; outDir: string; encoding: 'auto' | 'cp949' | 'utf8' }) {
  const fh = await open(path, 'r')
  try {
    const items = await readZip(fh, encoding)
    if (items.some((i) => i.encrypted)) throw userError('비밀번호가 걸린 ZIP이에요. 암호 ZIP은 아직 풀지 못해요')
    const target = await freeName(outDir)
    const root = resolve(target) + sep
    const total = items.reduce((n, i) => n + i.size, 0) || 1
    let done = 0
    await mkdir(target, { recursive: true })
    try {
      for (const it of items) {
        check()
        const parts = it.name.split('/').filter((x) => x && x !== '.' && x !== '..').map(safePart)
        if (!parts.length) continue
        const dest = resolve(target, ...parts)
        if (!dest.startsWith(root)) continue
        if (it.dir) { await mkdir(dest, { recursive: true }); continue }
        await mkdir(dirname(dest), { recursive: true })
        if (it.method !== 0 && it.method !== 8) throw userError(`지원하지 않는 압축 방식이에요: ${it.name}`)
        const local = await readFull(fh, 30, it.offset)
        const start = it.offset + 30 + local.readUInt16LE(26) + local.readUInt16LE(28)
        let crc = 0
        let written = 0
        const meter = new Transform({
          transform(chunk: Buffer, _, cb) {
            crc = crc32(chunk, crc)
            written += chunk.length
            done += chunk.length
            // 적힌 크기보다 부풀면 압축 폭탄으로 보고 멈춘다
            if (cancelled || written > it.size) return cb(cancelled ? Object.assign(new Error('멈췄어요'), { name: 'AbortError' }) : userError('ZIP 파일이 손상됐어요'))
            progress({ ratio: done / total, text: it.name })
            cb(null, chunk)
          },
        })
        const sink = createWriteStream(dest)
        if (it.packed === 0) sink.end()
        else {
          const src = createReadStream(path, { start, end: start + it.packed - 1, highWaterMark: 1 << 18 })
          await (it.method === 8 ? pipeline(src, createInflateRaw(), meter, sink) : pipeline(src, meter, sink))
        }
        if (!sink.closed) await once(sink, 'close')
        if (crc !== it.crc) throw userError(`내용이 손상된 파일이 있어요: ${it.name}`)
        if (!Number.isNaN(it.time.getTime())) await utimes(dest, new Date(), it.time).catch(() => {})
      }
    } catch (e) {
      await rm(target, { recursive: true, force: true })
      throw e
    }
    return { dir: target, count: items.filter((i) => !i.dir).length }
  } finally {
    await fh.close()
  }
}

const STORED = new Set('jpg jpeg png gif webp heic avif mp4 mov mkv webm mp3 m4a aac ogg flac zip 7z rar gz docx xlsx pptx hwpx pdf'.split(' '))
async function zip({ paths, out }: { paths: string[]; out: string }) {
  const files: { path: string; name: string; st: Stats }[] = []
  const inside = (root: string, p: string) => relative(dirname(root), p).split(sep).join('/')
  for (const p of paths) {
    const st = await stat(p)
    if (st.isDirectory()) {
      const empty: string[] = []
      for await (const f of walk(p, new Set(), undefined, (d) => empty.push(d))) files.push({ path: f.path, name: inside(p, f.path), st: f.st })
      for (const d of empty) files.push({ path: d, name: `${inside(p, d)}/`, st: await stat(d) })
    }
    else files.push({ path: p, name: basename(p), st })
  }
  const target = await freeName(out)
  const list = files.filter((f) => resolve(f.path) !== resolve(target))
  if (!list.length) throw userError('묶을 파일이 없어요')
  const total = list.reduce((n, f) => n + (f.st.isDirectory() ? 0 : f.st.size), 0) || 1
  if (total > 3.9 * 1024 ** 3 || list.length > 65000) throw userError('한 번에 3.9GB, 65,000개까지 묶을 수 있어요')
  const names = new Map<string, number>()
  const tmp = `${target}.part`
  const ws = createWriteStream(tmp)
  let at = 0
  let done = 0
  const put = async (b: Buffer) => { at += b.length; if (!ws.write(b)) await once(ws, 'drain') }
  const central: Buffer[] = []
  try {
    for (const f of list) {
      check()
      let name = f.name.normalize('NFC')
      const dup = names.get(name.toLowerCase()) ?? 0
      names.set(name.toLowerCase(), dup + 1)
      if (dup) name = name.replace(/(\.[^./]*)?$/, ` (${dup})$1`)
      const nameBuf = Buffer.from(name)
      const d = f.st.mtime
      const time = (d.getHours() << 11) | (d.getMinutes() << 5) | (d.getSeconds() >> 1)
      const date = (Math.max(0, d.getFullYear() - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate()
      const isDir = f.st.isDirectory()
      const method = isDir || STORED.has(extname(name).slice(1).toLowerCase()) ? 0 : 8
      const offset = at
      const local = Buffer.alloc(30)
      local.writeUInt32LE(0x04034b50, 0)
      local.writeUInt16LE(20, 4)
      local.writeUInt16LE(0x808, 6)
      local.writeUInt16LE(method, 8)
      local.writeUInt16LE(time, 10)
      local.writeUInt16LE(date, 12)
      local.writeUInt16LE(nameBuf.length, 26)
      await put(Buffer.concat([local, nameBuf]))
      let crc = 0
      let real = 0
      const start = at
      const count = new Transform({
        transform(c: Buffer, _, cb) {
          crc = crc32(c, crc)
          real += c.length
          done += c.length
          progress({ ratio: done / total, text: name })
          cb(cancelled ? Object.assign(new Error('멈췄어요'), { name: 'AbortError' }) : null, c)
        },
      })
      const src = isDir ? Readable.from([]) : createReadStream(f.path, { highWaterMark: 1 << 18 })
      const consume = async (it: AsyncIterable<Buffer>) => { for await (const c of it) await put(c) }
      await (method ? pipeline(src, count, createDeflateRaw({ level: 6 }), consume) : pipeline(src, count, consume))
      const packed = at - start
      const desc = Buffer.alloc(16)
      desc.writeUInt32LE(0x08074b50, 0)
      desc.writeUInt32LE(crc, 4)
      desc.writeUInt32LE(packed, 8)
      desc.writeUInt32LE(real, 12)
      await put(desc)
      const c = Buffer.alloc(46)
      c.writeUInt32LE(0x02014b50, 0)
      c.writeUInt16LE(20, 4)
      c.writeUInt16LE(20, 6)
      c.writeUInt16LE(0x808, 8)
      c.writeUInt16LE(method, 10)
      c.writeUInt16LE(time, 12)
      c.writeUInt16LE(date, 14)
      c.writeUInt32LE(crc, 16)
      c.writeUInt32LE(packed, 20)
      c.writeUInt32LE(real, 24)
      c.writeUInt16LE(nameBuf.length, 28)
      if (isDir) c.writeUInt32LE(0x10, 38)
      c.writeUInt32LE(offset, 42)
      central.push(Buffer.concat([c, nameBuf]))
    }
    const dirAt = at
    const dir = Buffer.concat(central)
    await put(dir)
    const end = Buffer.alloc(22)
    end.writeUInt32LE(0x06054b50, 0)
    end.writeUInt16LE(central.length, 8)
    end.writeUInt16LE(central.length, 10)
    end.writeUInt32LE(dir.length, 12)
    end.writeUInt32LE(dirAt, 16)
    await put(end)
    ws.end()
    await once(ws, 'close')
    await rename(tmp, target)
    return { path: target, size: at, original: total, count: central.length }
  } catch (e) {
    ws.destroy()
    await rm(tmp, { force: true })
    throw e
  }
}

async function measureDirs({ dirs, olderThan }: { dirs: string[]; olderThan: number }) {
  let size = 0
  let files = 0
  for (const d of dirs) for await (const { st } of walk(d, new Set())) if (st.mtimeMs < olderThan) { size += st.size; files++ }
  return { size, files }
}
async function emptyDirs({ dirs, olderThan }: { dirs: string[]; olderThan: number }) {
  let size = 0
  let files = 0
  let kept = 0
  for (const root of dirs) {
    const parents = new Set<string>()
    for await (const { path, st } of walk(root, new Set())) {
      if (st.mtimeMs >= olderThan) continue
      try { await rm(path); size += st.size; files++; parents.add(dirname(path)) } catch { kept++ }
      if (files % 50 === 0) progress({ text: basename(path), count: files })
    }
    // 비게 된 하위 폴더만 안쪽부터 지운다
    for (const p of [...parents].sort((a, b) => b.length - a.length))
      for (let d = p; d.length > root.length && d.startsWith(root); d = dirname(d)) if ((await readdir(d).catch(() => ['x'])).length) break; else await rm(d, { recursive: true }).catch(() => {})
  }
  return { size, files, kept }
}

const TASKS: Record<string, (d: never) => Promise<unknown>> = { duplicates, disk, hashes, encrypt, decrypt, zipList, unzip, zip, measureDirs, emptyDirs }

TASKS[workerData.task](workerData.data as never).then(
  (value) => parentPort!.postMessage({ type: 'done', value }),
  (e: NodeJS.ErrnoException & { user?: boolean }) => parentPort!.postMessage({ type: 'error', message: e.message, code: e.code, path: e.path, user: !!e.user, aborted: e.name === 'AbortError' }),
)
