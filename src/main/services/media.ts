import { app } from 'electron'
import { spawn } from 'node:child_process'
import { existsSync } from 'node:fs'
import { appendFile, rm, stat } from 'node:fs/promises'
import { basename, dirname, join } from 'node:path'
import { setPriority } from 'node:os'
import { safeName, stamp, stem } from '@shared/lib/format'
import type { MediaInfo, MediaJob } from '@shared/types'
import { abortError, job, type Report } from '../jobs'
import { UserError } from '../rpc'
import { newId } from '../store'
import { freePath, saveFolder } from './files'

const exe = process.platform === 'win32' ? 'ffmpeg.exe' : 'ffmpeg'
export const ffmpegPath = () => {
  const p = app.isPackaged ? join(process.resourcesPath, 'ffmpeg', exe) : join(app.getAppPath(), 'vendor', 'ffmpeg', `${process.platform}-${process.arch}`, exe)
  if (!existsSync(p)) throw new UserError('영상 변환기(ffmpeg)가 없어요. 앱을 다시 설치해 주세요')
  return p
}

function run(args: string[], opts: { signal?: AbortSignal; duration?: number; report?: Report; text?: string; from?: number; span?: number; okCode?: boolean } = {}): Promise<string> {
  return new Promise((resolve, reject) => {
    if (opts.signal?.aborted) return reject(abortError())
    const p = spawn(ffmpegPath(), ['-hide_banner', '-nostdin', ...(opts.report ? ['-progress', 'pipe:1', '-nostats'] : []), ...args], { windowsHide: true })
    if (p.pid) try { setPriority(p.pid, 10) } catch { /* 우선순위는 못 바꿔도 된다 */ }
    let log = ''
    const kill = () => p.kill()
    opts.signal?.addEventListener('abort', kill, { once: true })
    p.stderr.setEncoding('utf8').on('data', (d: string) => (log = (log + d).slice(-20000)))
    p.stdout.setEncoding('utf8').on('data', (d: string) => {
      const m = /out_time_us=(\d+)/.exec(d)
      if (m && opts.duration) opts.report?.({ ratio: (opts.from ?? 0) + Math.min(1, Number(m[1]) / 1e6 / opts.duration) * (opts.span ?? 1), text: opts.text })
    })
    p.on('error', reject)
    p.on('close', (code) => {
      opts.signal?.removeEventListener('abort', kill)
      if (opts.signal?.aborted) reject(abortError())
      else if (code === 0 || opts.okCode) resolve(log)
      else {
        console.error(log.slice(-3000))
        reject(new UserError(/Invalid data found|moov atom not found/.test(log) ? '읽을 수 없는 파일이에요. 손상됐거나 지원하지 않는 형식이에요' : /No space left/.test(log) ? '디스크에 남은 공간이 없어요' : /does not contain any stream/.test(log) ? '이 파일에는 바꿀 소리나 화면이 없어요' : `변환하지 못했어요: ${log.trim().split('\n').pop()}`))
      }
    })
  })
}

export function parseProbe(log: string): Omit<MediaInfo, 'path' | 'size'> {
  const d = /Duration: (\d+):(\d+):([\d.]+)/.exec(log)
  const v = /Stream #.*Video: (\w+)(?!.*attached pic).*?, (\d{2,5})x(\d{2,5})/.exec(log)
  const fps = /([\d.]+) fps/.exec(log)
  const a = /Stream #.*Audio: (\w+)/.exec(log)
  const turned = /rotation of (-?\d+)/.exec(log)
  const side = turned && Math.abs(Number(turned[1])) % 180 === 90
  return {
    duration: d ? Number(d[1]) * 3600 + Number(d[2]) * 60 + Number(d[3]) : 0,
    video: v ? { codec: v[1], w: Number(v[side ? 3 : 2]), h: Number(v[side ? 2 : 3]), fps: fps ? Number(fps[1]) : 0 } : undefined,
    audio: a ? { codec: a[1] } : undefined,
  }
}
const lastTime = (log: string) => { const t = [...log.matchAll(/time=(\d+):(\d+):(\d+(?:\.\d+)?)/g)].at(-1); return t ? Number(t[1]) * 3600 + Number(t[2]) * 60 + Number(t[3]) : 0 }
export async function probe(path: string): Promise<MediaInfo> {
  const size = (await stat(path)).size
  const r = parseProbe(await run(['-i', path], { okCode: true }))
  if (!r.video && !r.audio) throw new UserError(`영상이나 소리 파일이 아니에요: ${basename(path)}`)
  // 브라우저나 녹화 프로그램이 만든 WebM에는 길이가 적혀 있지 않을 때가 있어 끝까지 훑어서 잰다
  if (!r.duration) r.duration = lastTime(await run(['-i', path, '-map', '0', '-c', 'copy', '-f', 'null', '-'], { okCode: true }))
  return { path, size, ...r }
}

const CRF = { high: 19, normal: 24, small: 30 }
export async function convert(j: MediaJob, out: string, signal: AbortSignal, report: Report): Promise<void> {
  const src = await probe(j.input)
  const start = j.start ?? 0
  const end = j.end ?? src.duration
  const speed = j.speed ?? 1
  const length = src.duration ? Math.max(0.05, (end - start) / speed) : 0
  const input = [...(start > 0 ? ['-ss', start.toFixed(3)] : []), ...(j.end !== undefined && src.duration ? ['-t', (end - start).toFixed(3)] : []), '-i', j.input]
  const tmpArgs = ['-y', '-map_metadata', '-1']
  const af = [speed !== 1 && `atempo=${speed}`, j.volume !== undefined && j.volume !== 1 && `volume=${j.volume}`].filter(Boolean).join(',')
  const filters = [
    j.crop && `crop=${even(j.crop.w)}:${even(j.crop.h)}:${Math.round(j.crop.x)}:${Math.round(j.crop.y)}`,
    j.height && src.video && j.height < src.video.h && `scale=-2:${even(j.height)}:flags=lanczos`,
    speed !== 1 && `setpts=PTS/${speed}`, j.fps && `fps=${j.fps}`,
  ].filter(Boolean) as string[]
  const go = (args: string[], text: string, from = 0, span = 1) => run([...input, ...args], { signal, report, duration: length, text, from, span })

  if (['mp3', 'm4a', 'wav'].includes(j.output)) {
    if (!src.audio) throw new UserError('소리가 들어 있지 않은 파일이에요')
    const rate = { high: '256k', normal: '160k', small: '96k' }[j.quality]
    const codec = { mp3: ['-c:a', 'libmp3lame', '-b:a', rate], m4a: ['-c:a', 'aac', '-b:a', rate, '-movflags', '+faststart'], wav: ['-c:a', 'pcm_s16le'] }[j.output as 'mp3' | 'm4a' | 'wav']
    await go(['-vn', ...(af ? ['-af', af] : []), ...codec, ...tmpArgs, out], '소리를 뽑는 중')
    return
  }
  if (!src.video) throw new UserError('화면이 없는 소리 파일이에요. MP3·M4A·WAV로 바꿀 수 있어요')
  if (j.output === 'gif') {
    const fps = j.fps ?? { high: 20, normal: 12, small: 8 }[j.quality]
    const h = j.height ?? Math.min(src.video.h, { high: 540, normal: 400, small: 280 }[j.quality])
    const chain = [...filters.filter((f) => !f.startsWith('fps') && !f.startsWith('scale')), `fps=${fps}`, `scale=-2:${even(Math.min(h, src.video.h))}:flags=lanczos`].join(',')
    await go(['-an', '-filter_complex', `${chain},split[a][b];[a]palettegen=stats_mode=diff[p];[b][p]paletteuse=dither=bayer:bayer_scale=3:diff_mode=rectangle`, ...tmpArgs, out], 'GIF로 바꾸는 중')
    return
  }
  // 홀수 크기는 H.264가 못 받는다
  const vf = ['-vf', [...filters, 'crop=trunc(iw/2)*2:trunc(ih/2)*2', 'format=yuv420p'].join(',')]
  const audio = j.mute || !src.audio ? ['-an'] : j.output === 'webm' ? ['-c:a', 'libopus', '-b:a', '128k'] : ['-c:a', 'aac', '-b:a', j.quality === 'small' || j.targetMB ? '96k' : '160k']
  if (af && !j.mute && src.audio) audio.push('-af', af)
  if (j.targetMB && length) {
    const audioK = audio[0] === '-an' ? 0 : 96
    const totalK = (j.targetMB * 8 * 1024 * 1.024 * 0.965) / length
    const videoK = Math.floor(totalK - audioK)
    if (videoK < 60) throw new UserError(`${j.targetMB}MB에 담기에는 영상이 너무 길어요. 길이를 줄이거나 용량을 늘려 주세요`)
    const log = join(app.getPath('temp'), `ttuk-${newId()}`)
    const enc = j.output === 'webm' ? ['-c:v', 'libvpx-vp9', '-row-mt', '1', '-cpu-used', '3'] : ['-c:v', 'libx264', '-preset', 'medium']
    const rate = ['-b:v', `${videoK}k`, '-maxrate', `${Math.floor(videoK * 1.5)}k`, '-bufsize', `${videoK * 2}k`, '-passlogfile', log]
    try {
      await go([...vf, ...enc, ...rate, '-pass', '1', '-an', '-f', 'null', process.platform === 'win32' ? 'NUL' : '/dev/null'], '영상을 살펴보는 중 (1/2)', 0, 0.45)
      await go([...vf, ...enc, ...rate, '-pass', '2', ...audio, ...(j.output === 'mp4' ? ['-movflags', '+faststart'] : []), ...tmpArgs, out], '용량에 맞춰 담는 중 (2/2)', 0.45, 0.55)
    } finally {
      await Promise.all(['-0.log', '-0.log.mbtree'].map((s) => rm(log + s, { force: true })))
    }
    return
  }
  const crf = CRF[j.quality]
  await go([...vf, ...(j.output === 'webm' ? ['-c:v', 'libvpx-vp9', '-crf', String(crf + 8), '-b:v', '0', '-row-mt', '1', '-cpu-used', '3'] : ['-c:v', 'libx264', '-preset', 'medium', '-crf', String(crf), '-movflags', '+faststart']), ...audio, ...tmpArgs, out], '변환하는 중')
}
const even = (n: number) => Math.max(2, Math.floor(n / 2) * 2)

const recordings = new Map<string, string>()

export const media = {
  probe: (path: string) => probe(path),
  convert: (id: string, j: MediaJob) => job(id, async (signal, report) => {
    const ext = j.output
    const out = await freePath(join(dirname(j.input), `${stem(j.input)}${ext === stemExt(j.input) || j.targetMB ? '_줄임' : ''}.${ext}`))
    try { await convert(j, out, signal, report) } catch (e) { await rm(out, { force: true }); throw e }
    return { path: out, size: (await stat(out)).size, before: (await stat(j.input)).size }
  }),
  // 녹화·녹음: 조각이 생길 때마다 디스크에 쓴다. 오래 녹화해도 메모리가 차지 않고, 도중에 꺼져도 조각이 남는다.
  recordBegin() {
    const id = newId()
    recordings.set(id, join(app.getPath('temp'), `ttuk-rec-${id}.webm`))
    return id
  },
  async recordChunk(id: string, data: Uint8Array) {
    const p = recordings.get(id)
    if (p) await appendFile(p, data)
  },
  async recordCancel(id: string) {
    const p = recordings.get(id)
    recordings.delete(id)
    if (p) await rm(p, { force: true })
  },
  recordFinish: (jobId: string, id: string, o: { output: MediaJob['output']; crop?: MediaJob['crop']; seconds: number; kind: '녹화' | '녹음' }) => job(jobId, async (signal, report) => {
    const raw = recordings.get(id)
    if (!raw || !existsSync(raw)) throw new UserError('녹화된 내용이 없어요')
    const out = await freePath(join(await saveFolder(o.kind), safeName(`${o.kind} ${stamp()}.${o.output}`)))
    try {
      // 브라우저 녹화본에는 길이 정보가 없으므로 잰 시간을 진행률에 쓴다
      const src = { input: raw, output: o.output, quality: o.output === 'gif' ? 'normal' : 'high', crop: o.crop } satisfies MediaJob
      await convert(src, out, signal, (p) => report(p))
      await rm(raw, { force: true })
    } catch (e) {
      await rm(out, { force: true })
      throw e
    }
    recordings.delete(id)
    return { path: out, size: (await stat(out)).size }
  }),
}
const stemExt = (p: string) => /\.([^.\\/]+)$/.exec(p)?.[1].toLowerCase() ?? ''
