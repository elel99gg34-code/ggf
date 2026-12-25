import { app, clipboard, dialog, nativeImage, shell, type OpenDialogOptions } from 'electron'
import { constants } from 'node:fs'
import { access, copyFile, mkdir, readdir, readFile, rename, rm, stat, writeFile } from 'node:fs/promises'
import { basename, dirname, extname, join, resolve } from 'node:path'
import { safeName, stamp } from '@shared/lib/format'
import { AUDIO_EXT, IMAGE_EXT, VIDEO_EXT } from '@shared/tools'
import type { CleanTarget, DiskReport, DupGroup, FileInfo, MovePlan, ZipEntry } from '@shared/types'
import { inWorker, job } from '../jobs'
import { emptyRecycle, recycleInfo } from '../native/win32'
import { callerWindow, UserError } from '../rpc'
import { settings, undoLog } from '../settings'
import { newId } from '../store'
import { readClipImage, writeClipImage } from './clip-io'
import { allow } from './media-protocol'

const isWin = process.platform === 'win32'
export const exists = (p: string) => access(p, constants.F_OK).then(() => true, () => false)
export async function freePath(path: string): Promise<string> {
  const ext = extname(path)
  const base = path.slice(0, path.length - ext.length)
  for (let i = 0; ; i++) {
    const p = i ? `${base} (${i})${ext}` : path
    if (!(await exists(p))) return p
  }
}
/** 비어 있는 이름을 찾아 쓴다. 여러 파일을 한꺼번에 저장해도 서로 덮어쓰지 않는다. */
async function writeFree(path: string, data: Uint8Array | string): Promise<string> {
  for (;;) {
    const p = await freePath(path)
    try { await writeFile(p, data, { flag: 'wx' }); return p } catch (e) { if ((e as NodeJS.ErrnoException).code !== 'EEXIST') throw e }
  }
}
export async function saveFolder(sub: string) {
  const dir = join(settings.get().saveDir, sub)
  await mkdir(dir, { recursive: true })
  return dir
}
const info = async (path: string): Promise<FileInfo> => {
  const st = await stat(path)
  return { path, name: basename(path) || path, size: st.isDirectory() ? 0 : st.size, mtime: st.mtimeMs, dir: st.isDirectory() }
}

/** 여러 개를 한꺼번에 옮긴다. 서로 이름을 맞바꾸는 경우도 임시 이름을 거쳐 안전하게 처리한다. */
async function moveMany(moves: [string, string][], label: string) {
  const same = (p: string) => (isWin ? p.toLowerCase() : p)
  const sources = new Set(moves.map(([a]) => same(a)))
  const done: [string, string][] = []
  const failed: { path: string; error: string }[] = []
  const staged: [string, string, string][] = []
  for (const [from, to] of moves) {
    try {
      if (same(from) !== same(to) && !sources.has(same(to)) && (await exists(to))) throw new Error('같은 이름이 이미 있어요')
      if (sources.has(same(to))) {
        const tmp = join(dirname(from), `.ttuk-${newId()}`)
        await rename(from, tmp)
        staged.push([from, tmp, to])
      } else {
        await mkdir(dirname(to), { recursive: true })
        await rename(from, to)
        done.push([from, to])
      }
    } catch (e) {
      failed.push({ path: from, error: (e as Error).message.includes('이미') ? '같은 이름이 이미 있어요' : '옮기지 못했어요. 다른 프로그램이 쓰는 중일 수 있어요' })
    }
  }
  // 못 옮긴 파일이 자리를 차지하고 있으면 그 뒤로 줄줄이 막힌다. 아무것도 놓기 전에 막힌 것부터 제자리로 돌려놓아야
  // 되돌아온 파일이 이미 옮긴 파일을 덮어쓰지 않는다.
  const putBack = async (from: string, tmp: string) => {
    const home = await freePath(from)
    const ok = await rename(tmp, home).then(() => true, () => false)
    failed.push({ path: from, error: !ok ? `이름을 되돌리지 못했어요. '${basename(tmp)}' 파일로 남아 있어요` : home === from ? '같은 이름이 이미 있어요' : `이름이 겹쳐서 '${basename(home)}'에 뒀어요` })
  }
  let waiting = staged
  for (;;) {
    const blocked = new Set<string>()
    for (const [, tmp, to] of waiting) if (await exists(to)) blocked.add(tmp)
    if (!blocked.size) break
    for (const [from, tmp] of waiting) if (blocked.has(tmp)) await putBack(from, tmp)
    waiting = waiting.filter(([, tmp]) => !blocked.has(tmp))
  }
  for (const [from, tmp, to] of waiting) {
    try {
      if (await exists(to)) throw new Error()
      await rename(tmp, to)
      done.push([from, to])
    } catch { await putBack(from, tmp) }
  }
  if (done.length) undoLog.update((l) => [{ id: newId(), at: Date.now(), label, moves: done }, ...l].slice(0, 20))
  return { done: done.length, failed }
}

const GROUPS: [string, string[]][] = [
  ['그림', [...IMAGE_EXT, 'psd', 'ai', 'raw', 'tif', 'tiff']], ['동영상', VIDEO_EXT], ['소리', AUDIO_EXT],
  ['문서', ['pdf', 'doc', 'docx', 'hwp', 'hwpx', 'txt', 'md', 'rtf', 'odt', 'epub', 'pages']], ['표·발표', ['xls', 'xlsx', 'csv', 'ppt', 'pptx', 'key', 'numbers', 'cell', 'show']],
  ['압축', ['zip', '7z', 'rar', 'tar', 'gz', 'alz', 'egg', 'iso']], ['설치 파일', ['exe', 'msi', 'msix', 'apk', 'dmg']], ['글꼴', ['ttf', 'otf', 'woff', 'woff2']],
  ['코드', ['js', 'ts', 'py', 'java', 'c', 'cpp', 'cs', 'html', 'css', 'json', 'xml', 'sql', 'ipynb', 'sh', 'bat']],
]
const groupOf = (ext: string) => GROUPS.find(([, l]) => l.includes(ext))?.[0] ?? '그 밖'

const DAY = 86400000
function cleanDirs(): Record<string, { name: string; desc: string; dirs: string[]; age: number; note?: string }> {
  const local = process.env.LOCALAPPDATA ?? join(app.getPath('home'), '.cache')
  const browser = (base: string) => ['Default', 'Profile 1', 'Profile 2', 'Profile 3'].flatMap((p) => ['Cache', 'Code Cache', 'GPUCache'].map((c) => join(local, base, 'User Data', p, c)))
  return {
    temp: { name: '임시 폴더', desc: '프로그램이 쓰고 남긴 파일. 하루 넘은 것만 지워요', dirs: [app.getPath('temp')], age: DAY },
    crash: { name: '오류 기록', desc: '프로그램이 멈췄을 때 남은 덤프 파일', dirs: [join(local, 'CrashDumps'), join(local, 'Microsoft', 'Windows', 'WER')], age: 0 },
    chrome: { name: '크롬 캐시', desc: '웹 페이지 임시 파일. 로그인은 풀리지 않아요', dirs: browser('Google\\Chrome'.split('\\').join('/')), age: 0, note: '크롬을 닫고 지워야 다 지워져요' },
    edge: { name: '엣지 캐시', desc: '웹 페이지 임시 파일. 로그인은 풀리지 않아요', dirs: browser('Microsoft/Edge'), age: 0, note: '엣지를 닫고 지워야 다 지워져요' },
    whale: { name: '웨일 캐시', desc: '웹 페이지 임시 파일. 로그인은 풀리지 않아요', dirs: browser('Naver/Naver Whale'), age: 0, note: '웨일을 닫고 지워야 다 지워져요' },
  }
}

export const files = {
  async pick(opts: { multi?: boolean; dir?: boolean; exts?: string[]; title?: string } = {}): Promise<string[]> {
    const props: OpenDialogOptions['properties'] = [opts.dir ? 'openDirectory' : 'openFile']
    if (opts.multi) props.push('multiSelections')
    const r = await dialog.showOpenDialog(callerWindow(), {
      title: opts.title, properties: props, filters: opts.exts?.length && !opts.dir ? [{ name: '지원하는 파일', extensions: opts.exts }, { name: '모든 파일', extensions: ['*'] }] : undefined,
    })
    return r.filePaths
  },
  async info(paths: string[]): Promise<FileInfo[]> {
    const all = await Promise.all(paths.map((p) => info(p).catch(() => null)))
    return all.filter((x): x is FileInfo => !!x)
  },
  /** 폴더를 펼쳐 파일 목록으로 */
  async expand(paths: string[], exts?: string[], deep = false): Promise<FileInfo[]> {
    const out: FileInfo[] = []
    const visit = async (p: string, level: number) => {
      const i = await info(p).catch(() => null)
      if (!i || out.length >= 20000) return
      if (i.dir) {
        if (level > 0 && !deep) return
        for (const n of (await readdir(p).catch(() => [])).sort((a, b) => a.localeCompare(b, 'ko', { numeric: true }))) await visit(join(p, n), level + 1)
      } else if (!exts || exts.includes(extname(p).slice(1).toLowerCase())) out.push(i)
    }
    for (const p of paths) await visit(p, 0)
    return out
  },
  async read(path: string): Promise<Uint8Array> {
    if ((await stat(path)).size > 1.5 * 1024 ** 3) throw new UserError('파일이 너무 커요(1.5GB까지)')
    return new Uint8Array(await readFile(path))
  },
  /** 한글 윈도우의 옛 인코딩(CP949)도 알아서 읽는다 */
  async readText(path: string): Promise<string> {
    if ((await stat(path)).size > 50 * 1024 ** 2) throw new UserError('글 파일이 너무 커요(50MB까지)')
    const b = await readFile(path)
    if (b[0] === 0xff && b[1] === 0xfe) return new TextDecoder('utf-16le').decode(b)
    try { return new TextDecoder('utf-8', { fatal: true }).decode(b) } catch { return new TextDecoder('euc-kr').decode(b) }
  },
  async save(opts: { name: string; data: Uint8Array | string; ask?: boolean; sub?: string; dir?: string }): Promise<string | null> {
    const name = safeName(opts.name)
    if (opts.ask) {
      const ext = extname(name).slice(1)
      const r = await dialog.showSaveDialog(callerWindow(), { defaultPath: join(await saveFolder(opts.sub ?? ''), name), filters: ext ? [{ name: ext.toUpperCase(), extensions: [ext] }, { name: '모든 파일', extensions: ['*'] }] : undefined })
      if (r.canceled || !r.filePath) return null
      await writeFile(r.filePath, opts.data)
      return r.filePath
    }
    return writeFree(join(opts.dir ?? (await saveFolder(opts.sub ?? '')), name), opts.data)
  },
  /** 원본과 같은 폴더에 새 이름으로 저장 */
  async saveBeside(source: string, name: string, data: Uint8Array): Promise<string> {
    return writeFree(join(dirname(source), safeName(name)), data)
  },
  reveal: async (path: string) => { if ((await stat(path).catch(() => null))?.isDirectory()) await shell.openPath(path); else shell.showItemInFolder(path) },
  open: async (path: string) => { const err = await shell.openPath(path); if (err) throw new UserError('열 수 있는 프로그램이 없거나 파일이 없어요') },
  async trash(paths: string[]) {
    const failed: string[] = []
    for (const p of paths) await shell.trashItem(resolve(p)).catch(() => failed.push(p))
    return { done: paths.length - failed.length, failed }
  },
  /** 화면에서 파일을 직접 보여 줄 때 쓰는 주소 */
  url: (path: string) => allow(path),
  async icon(path: string) {
    const img = await app.getFileIcon(path, { size: 'normal' }).catch(() => nativeImage.createEmpty())
    return img.isEmpty() ? null : img.toDataURL()
  },
  copyText: (text: string) => clipboard.writeText(text),
  copyImage: (png: Uint8Array) => writeClipImage(png),
  pasteText: () => clipboard.readText(),
  pasteImage: () => readClipImage(),
  drag(path: string) {
    const icon = nativeImage.createFromPath(path).resize({ width: 64 })
    callerWindow().webContents.startDrag({ file: path, icon: icon.isEmpty() ? nativeImage.createFromPath(join(__dirname, '../renderer/icon.png')).resize({ width: 48 }) : icon })
  },

  // 이름 바꾸기·정리
  rename: (moves: [string, string][]) => moveMany(moves.map(([p, name]) => [p, join(dirname(p), safeName(name) === name ? name : safeName(name))]), `이름 바꾸기 ${moves.length}개`),
  undoList: () => undoLog.get().map(({ id, at, label, moves }) => ({ id, at, label, count: moves.length })),
  async undo(id: string) {
    const e = undoLog.get().find((x) => x.id === id)
    if (!e) throw new UserError('되돌릴 기록이 없어요')
    const r = await moveMany([...e.moves].reverse().map(([a, b]) => [b, a]), e.label)
    undoLog.update((l) => l.filter((x) => x.id !== id).filter((x, i) => !(i === 0 && x.label === e.label && x.at > Date.now() - 5000 && r.done > 0)))
    // 정리하면서 만든 폴더가 비었으면 치운다
    for (const d of new Set(e.moves.map(([, b]) => dirname(b)))) if (!e.moves.some(([a]) => dirname(a) === d) && !(await readdir(d).catch(() => ['x'])).length) await rm(d, { recursive: true }).catch(() => {})
    return r
  },
  async organizePlan(dir: string, by: 'type' | 'month' | 'ext'): Promise<MovePlan[]> {
    const items = await files.expand([dir])
    return items.filter((f) => !/^(desktop\.ini|thumbs\.db)$/i.test(f.name) && !f.name.startsWith('.') && !/\.(crdownload|part|tmp)$/i.test(f.name)).map((f) => {
      const ext = extname(f.name).slice(1).toLowerCase()
      const d = new Date(f.mtime)
      const group = by === 'type' ? groupOf(ext) : by === 'ext' ? ext.toUpperCase() || '확장자 없음' : `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`
      return { from: f.path, to: join(dir, group, f.name), group, size: f.size }
    })
  },
  async organize(plans: MovePlan[]) {
    const taken = new Set<string>()
    const moves: [string, string][] = []
    for (const p of plans) {
      let to = await freePath(p.to)
      for (let i = 1; taken.has(to.toLowerCase()); i++) to = p.to.replace(/(\.[^.\\/]+)?$/, ` (${i})$1`)
      taken.add(to.toLowerCase())
      moves.push([p.from, to])
    }
    return moveMany(moves, `폴더 정리 ${moves.length}개`)
  },

  // 별도 스레드 작업
  duplicates: (id: string, o: { roots: string[]; minSize: number; skipDev: boolean }) => job(id, (s, r) => inWorker<DupGroup[]>('duplicates', o, s, r)),
  disk: (id: string, root: string) => job(id, (s, r) => inWorker<DiskReport>('disk', { root: resolve(root) }, s, r)),
  hashes: (id: string, paths: string[], algos: string[]) => job(id, (s, r) => inWorker<{ path: string; size: number; values: Record<string, string> }[]>('hashes', { paths, algos }, s, r)),
  lock: (id: string, paths: string[], password: string) => job(id, (s, r) => inWorker<string[]>('encrypt', { paths, password }, s, r)),
  unlock: (id: string, paths: string[], password: string) => job(id, (s, r) => inWorker<string[]>('decrypt', { paths, password }, s, r)),
  zipList: (path: string, encoding: 'auto' | 'cp949' | 'utf8') => job(`zl-${path}`, (s, r) => inWorker<ZipEntry[]>('zipList', { path, encoding }, s, r)),
  unzip: (id: string, path: string, encoding: 'auto' | 'cp949' | 'utf8') =>
    job(id, (s, r) => inWorker<{ dir: string; count: number }>('unzip', { path, encoding, outDir: path.replace(/\.zip$/i, '') === path ? `${path}_풀림` : path.replace(/\.zip$/i, '') }, s, r)),
  zip: (id: string, paths: string[]) => job(id, (s, r) => {
    const first = paths[0]
    const name = paths.length === 1 ? basename(first).replace(/(.)\.[^.]+$/, '$1') : basename(dirname(first)) || `묶음 ${stamp()}`
    return inWorker<{ path: string; size: number; original: number; count: number }>('zip', { paths, out: join(dirname(first), `${name}.zip`) }, s, r)
  }),

  async cleanScan(id: string): Promise<CleanTarget[]> {
    return job(id, async (s, r) => {
      const out: CleanTarget[] = []
      for (const [key, t] of Object.entries(cleanDirs())) {
        const dirs: string[] = []
        for (const d of t.dirs) if (await exists(d)) dirs.push(d)
        if (!dirs.length) continue
        const m = await inWorker<{ size: number; files: number }>('measureDirs', { dirs, olderThan: Date.now() - t.age }, s, r)
        if (m.files) out.push({ id: key, name: t.name, desc: t.desc, note: t.note, ...m })
      }
      if (isWin) {
        const b = recycleInfo()
        if (b.items) out.push({ id: 'recycle', name: '휴지통', desc: '비우면 되돌릴 수 없어요', size: b.size, files: b.items })
      }
      return out
    })
  },
  async clean(id: string, ids: string[]) {
    return job(id, async (s, r) => {
      const sum = { size: 0, files: 0, kept: 0 }
      const all = cleanDirs()
      for (const key of ids) {
        if (key === 'recycle') {
          const b = recycleInfo()
          emptyRecycle()
          const left = recycleInfo()
          sum.size += b.size - left.size
          sum.files += b.items - left.items
          sum.kept += left.items
          continue
        }
        const t = Object.hasOwn(all, key) ? all[key] : undefined
        if (!t) continue
        const m = await inWorker<typeof sum>('emptyDirs', { dirs: t.dirs, olderThan: Date.now() - t.age }, s, r)
        for (const k of ['size', 'files', 'kept'] as const) sum[k] += m[k]
      }
      return sum
    })
  },
  backupCopy: async (from: string, to: string) => copyFile(from, await freePath(to)),
}
