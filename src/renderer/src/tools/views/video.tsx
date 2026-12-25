import { Clapperboard, Music, Pause, Play } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { baseName, bytes, clock, num } from '@shared/lib/format'
import { AUDIO_EXT, VIDEO_EXT } from '@shared/tools'
import type { MediaInfo, MediaJob } from '@shared/types'
import { Bench, Button, cx, Done, Drop, Group, IconBtn, Num, Progress, Seg, Select, Stat, Tick } from '../../kit'
import { api } from '../../lib/bridge'
import { useJob, usePayload, useSaved } from '../../lib/hooks'
import { attempt, toast } from '../../lib/store'

const fmt = (s: number) => { const m = Math.floor(s / 60); return `${m}:${(s % 60).toFixed(1).padStart(4, '0')}` }
const parse = (t: string) => { const p = t.trim().split(':').map(Number); return p.some(Number.isNaN) || !p.length ? null : p.reduce((a, b) => a * 60 + b, 0) }
function TimeIn({ value, onChange, label }: { value: number; onChange: (v: number) => void; label: string }) {
  const [d, set] = useState<string | null>(null)
  return <input className="input tnum time" aria-label={label} value={d ?? fmt(value)} onChange={(e) => set(e.target.value)} onFocus={(e) => e.target.select()} onBlur={() => { const v = d === null ? null : parse(d); if (v !== null) onChange(v); set(null) }} onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur(); if (e.key === 'ArrowUp' || e.key === 'ArrowDown') { e.preventDefault(); onChange(Math.max(0, value + (e.key === 'ArrowUp' ? 0.1 : -0.1))); set(null) } }} />
}
const TARGETS = [{ value: 10, label: '디스코드 10MB' }, { value: 25, label: '메일 25MB' }, { value: 100, label: '100MB' }, { value: 300, label: '카카오톡 300MB' }]
export default function Video() {
  const [info, setInfo] = useState<MediaInfo | null>(null)
  const [rest, setRest] = useState<string[]>([])
  const [url, setUrl] = useState('')
  const [cut, setCut] = useState<[number, number]>([0, 0])
  const [o, setO] = useSaved('video', { output: 'mp4' as MediaJob['output'], by: 'quality' as 'quality' | 'size', quality: 'normal' as MediaJob['quality'], mb: 25, height: 0, fps: 0, mute: false, speed: 1, volume: 1 })
  const [now, setNow] = useState(0)
  const [play, setPlay] = useState(false)
  const [bad, setBad] = useState(false)
  const [done, setDone] = useState<{ path: string; size: number; before: number; more?: number } | null>(null)
  const el = useRef<HTMLVideoElement>(null)
  const job = useJob()
  const load = (paths: string[]) => attempt(async () => {
    const files = await api.files.expand(paths, [...VIDEO_EXT, ...AUDIO_EXT])
    if (!files.length) return toast('영상이나 소리 파일이 없어요', 'bad')
    const i = await api.media.probe(files[0].path)
    setDone(null); setBad(false); setInfo(i); setRest(files.slice(1).map((f) => f.path)); setCut([0, i.duration]); setNow(0); setUrl(await api.files.url(i.path))
    if (!i.video && ['mp4', 'webm', 'gif'].includes(o.output)) setO((x) => ({ ...x, output: 'mp3' }))
  })
  usePayload((p) => { if (p.paths) void load(p.paths) })
  const v = info?.video
  const audioOnly = ['mp3', 'm4a', 'wav'].includes(o.output)
  const length = info ? (cut[1] - cut[0]) / o.speed : 0
  const trimmed = !!info && (cut[0] > 0.05 || cut[1] < info.duration - 0.05)
  useEffect(() => { if (el.current) { el.current.playbackRate = o.speed; el.current.muted = o.mute } }, [o.speed, o.mute, url])
  const seek = (t: number) => { if (el.current) el.current.currentTime = t; setNow(t) }
  const go = () => job.run(async (id) => {
    const make = (input: string, whole: boolean): MediaJob => ({
      input, output: o.output, quality: o.quality, ...(whole || !trimmed ? {} : { start: cut[0], end: cut[1] }), ...(audioOnly ? {} : { height: o.height || undefined, fps: o.fps || undefined, mute: o.mute }), speed: o.speed, volume: o.volume,
      targetMB: !audioOnly && o.output !== 'gif' && o.by === 'size' ? o.mb : undefined,
    })
    let r = await api.media.convert(id, make(info!.path, false))
    for (const p of rest) { const x = await api.media.convert(id, make(p, true)); r = { path: x.path, size: r.size + x.size, before: r.before + x.before } }
    setDone({ ...r, more: rest.length })
  })
  if (!info) return <Drop exts={[...VIDEO_EXT, ...AUDIO_EXT]} onPaths={(p) => void load(p)} icon={Clapperboard} title="영상이나 소리 파일을 놓으세요" hint="MP4, MOV, MKV, AVI, WebM, MP3, WAV 등. 원본은 그대로 두고 새 파일을 만들어요" />
  const total = info.duration || 1
  const pct = (t: number) => `${(t / total) * 100}%`
  const heights = [2160, 1440, 1080, 720, 480, 360].filter((h) => v && h < v.h)
  return (
    <Bench side={<>
      <Group label="무엇으로"><Select value={o.output} aria-label="형식" onChange={(output) => setO({ ...o, output })} options={[...(v ? [{ value: 'mp4' as const, label: 'MP4 영상' }, { value: 'webm' as const, label: 'WebM 영상' }, { value: 'gif' as const, label: '움직이는 GIF' }] : []), { value: 'mp3' as const, label: 'MP3 소리' }, { value: 'm4a' as const, label: 'M4A 소리' }, { value: 'wav' as const, label: 'WAV 소리(무손실)' }]} /></Group>
      {!audioOnly && o.output !== 'gif' && <Group label="줄이는 기준"><Seg wide label="줄이는 기준" value={o.by} onChange={(by) => setO({ ...o, by })} options={[{ value: 'quality', label: '화질' }, { value: 'size', label: '용량' }]} />
        {o.by === 'size' && <><Num value={o.mb} min={1} max={20000} unit="MB 안으로" aria-label="용량" onChange={(mb) => setO({ ...o, mb })} /><div className="row wrap">{TARGETS.map((t) => <button type="button" key={t.value} className="chip" onClick={() => setO({ ...o, mb: t.value })}>{t.label}</button>)}</div></>}</Group>}
      {(audioOnly ? o.output !== 'wav' : o.output === 'gif' || o.by === 'quality') && <Group label={audioOnly ? '음질' : '화질'}><Seg wide label="품질" value={o.quality} onChange={(quality) => setO({ ...o, quality })} options={[{ value: 'high', label: '좋게' }, { value: 'normal', label: '보통' }, { value: 'small', label: '작게' }]} /></Group>}
      {!audioOnly && v && <><Group label="화면 크기"><Select value={o.height && heights.includes(o.height) ? o.height : 0} aria-label="화면 크기" onChange={(height) => setO({ ...o, height })} options={[{ value: 0, label: o.output === 'gif' ? '알아서' : `그대로 (${v.w}×${v.h})` }, ...heights.map((h) => ({ value: h, label: `${h}p` }))]} /></Group>
        <Group label="초당 장면"><Select value={o.fps} aria-label="초당 장면" onChange={(fps) => setO({ ...o, fps })} options={[{ value: 0, label: o.output === 'gif' ? '알아서' : `그대로 (${num(v.fps, 2)})` }, ...[60, 30, 24, 15, 10].filter((f) => f < v.fps).map((f) => ({ value: f, label: `${f}` }))]} /></Group></>}
      <Group label="빠르기"><Select value={o.speed} aria-label="빠르기" onChange={(speed) => setO({ ...o, speed })} options={[0.5, 0.75, 1, 1.25, 1.5, 2].map((s) => ({ value: s, label: s === 1 ? '그대로' : `${s}배` }))} /></Group>
      {info.audio && o.output !== 'gif' && <><Group label="소리 크기"><Select value={o.volume} aria-label="소리 크기" onChange={(volume) => setO({ ...o, volume })} options={[0.5, 1, 1.5, 2, 3].map((s) => ({ value: s, label: s === 1 ? '그대로' : `${Math.round(s * 100)}%` }))} /></Group>{!audioOnly && <Tick on={o.mute} onChange={(mute) => setO({ ...o, mute })} label="소리 빼기" />}</>}
    </>} foot={<><Button kind="primary" wide busy={job.running} onClick={() => void go()}>{rest.length ? `${num(rest.length + 1)}개 만들기` : `${o.output.toUpperCase()} 만들기`}</Button></>}>
      {done && <Done title={done.more ? `${num(done.more + 1)}개를 만들었어요` : '만들었어요'} path={done.path} onClose={() => setDone(null)}><small className="tnum">{bytes(done.before)} → {bytes(done.size)}{done.before > done.size && ` (${Math.round((1 - done.size / done.before) * 100)}% 줄었어요)`}</small></Done>}
      {job.progress && <Progress p={job.progress} onCancel={job.cancel} label="준비하는 중" />}
      <div className={cx('player', !v && 'sound')}>{!v && <Music size={42} strokeWidth={1.3} />}{bad ? <p>이 형식은 미리 볼 수 없지만 변환은 할 수 있어요</p> : null}<video ref={el} src={url} hidden={bad} onError={() => setBad(true)} onPlay={() => setPlay(true)} onPause={() => setPlay(false)} onClick={() => (play ? el.current?.pause() : void el.current?.play())} onTimeUpdate={(e) => { const t = e.currentTarget.currentTime; setNow(t); if (play && t >= cut[1] - 0.03) { e.currentTarget.pause(); seek(cut[0]) } }} /></div>
      <div className="trim"><IconBtn icon={play ? Pause : Play} label={play ? '멈춤' : '재생'} disabled={bad} onClick={() => { const e = el.current!; if (play) return e.pause(); if (e.currentTime < cut[0] || e.currentTime >= cut[1] - 0.1) seek(cut[0]); void e.play() }} />
        <div className="trimbar" onPointerDown={(e) => { const b = e.currentTarget.getBoundingClientRect(); const t = ((e.clientX - b.left) / b.width) * total; const side = Math.abs(t - cut[0]) < (total * 10) / b.width ? 0 : Math.abs(t - cut[1]) < (total * 10) / b.width ? 1 : -1; e.currentTarget.setPointerCapture(e.pointerId); e.currentTarget.dataset.side = String(side); if (side < 0) seek(t) }}
          onPointerMove={(e) => { if (!e.buttons) return; const b = e.currentTarget.getBoundingClientRect(); const t = Math.min(total, Math.max(0, ((e.clientX - b.left) / b.width) * total)); const side = Number(e.currentTarget.dataset.side); if (side < 0) return seek(t); const next: [number, number] = side ? [cut[0], Math.max(cut[0] + 0.1, t)] : [Math.min(cut[1] - 0.1, t), cut[1]]; setCut(next); seek(next[side]) }}><i className="keep" style={{ left: pct(cut[0]), right: `${100 - (cut[1] / total) * 100}%` }} /><i className="head" style={{ left: pct(now) }} /></div></div>
      <div className="row between wrap"><div className="row"><TimeIn label="시작" value={cut[0]} onChange={(t) => { const s = Math.min(cut[1] - 0.1, Math.max(0, t)); setCut([s, cut[1]]); seek(s) }} /><span className="muted">부터</span><TimeIn label="끝" value={cut[1]} onChange={(t) => setCut([cut[0], Math.min(info.duration, Math.max(cut[0] + 0.1, t))])} /><span className="muted">까지</span>{trimmed && <Button small kind="ghost" onClick={() => setCut([0, info.duration])}>자르지 않기</Button>}</div><Button small kind="ghost" onClick={() => { setInfo(null); setUrl('') }}>다른 파일</Button></div>
      <div className="stats"><Stat label="파일" value={<span className="small">{baseName(info.path)}{rest.length > 0 && ` 외 ${rest.length}개`}</span>} /><Stat label="원본" value={<span className="small tnum">{bytes(info.size)}, {clock(info.duration * 1000)}</span>} /><Stat label="결과 길이" value={<span className="small tnum">{clock(length * 1000)}</span>} /></div>
      {rest.length > 0 && trimmed && <p className="note">자르기는 첫 파일에만 적용돼요</p>}
    </Bench>
  )
}
