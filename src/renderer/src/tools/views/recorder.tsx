import { AppWindow, Circle, Monitor, RefreshCw, SquareDashedMousePointer } from 'lucide-react'
import { useCallback, useEffect, useRef, useState } from 'react'
import { bytes, clock } from '@shared/lib/format'
import type { Rect, ScreenSource } from '@shared/types'
import { Bench, Button, cx, Done, Group, IconBtn, Progress, Seg, Select, Switch } from '../../kit'
import { api } from '../../lib/bridge'
import { useEvent, useJob, useSaved, useTool } from '../../lib/hooks'
import { attempt, setBusy, toast } from '../../lib/store'

interface Live { r: MediaRecorder; id: string; tracks: MediaStreamTrack[]; ctx: AudioContext | null; tail: Promise<unknown>; from: number; sum: number; crop?: Rect; tick: number }
/** 재생이 쉬운 H.264를 먼저 쓰고, 안 되면 VP9 */
const mime = () => ['video/webm;codecs=h264,opus', 'video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus'].find((m) => MediaRecorder.isTypeSupported(m)) ?? 'video/webm'
export default function Recorder() {
  const { active } = useTool()
  const [src, setSrc] = useState<ScreenSource[]>([])
  const [at, setAt] = useState('area')
  const [o, setO] = useSaved('recorder', { sound: true, mic: false, micId: '', fps: 30, output: 'mp4' as 'mp4' | 'gif' | 'webm', cursor: true, wait: 3 })
  const [mics, setMics] = useState<MediaDeviceInfo[]>([])
  const [state, setState] = useState<'idle' | 'wait' | 'on'>('idle')
  const [left, setLeft] = useState(0)
  const [done, setDone] = useState<{ path: string; size: number; url: string } | null>(null)
  const live = useRef<Live | null>(null)
  const job = useJob()
  const load = useCallback(() => void attempt(api.capture.sources()).then((s) => { if (s) { setSrc(s); setAt((a) => (a === 'area' || s.some((x) => x.id === a) ? a : 'area')) } }), [])
  useEffect(() => { if (active && state === 'idle') load() }, [active, state, load])
  useEffect(() => { void navigator.mediaDevices.enumerateDevices().then((d) => setMics(d.filter((x) => x.kind === 'audioinput' && x.deviceId !== 'communications'))) }, [o.mic])
  const elapsed = () => { const l = live.current; return l ? l.sum + (l.from ? performance.now() - l.from : 0) : 0 }

  const begin = async (sourceId: string, crop?: Rect) => {
    setDone(null)
    setBusy('recorder', true)
    let stream: MediaStream | null = null
    let mic: MediaStream | null = null
    let id = ''
    try {
      if (o.mic) try { mic = await navigator.mediaDevices.getUserMedia({ audio: { deviceId: mics.some((m) => m.deviceId === o.micId) ? { exact: o.micId } : undefined } }) } catch { toast('마이크를 쓸 수 없어서 마이크 없이 녹화해요', 'bad') }
      setState('wait')
      for (let i = o.wait; i > 0; i--) { setLeft(i); await new Promise((r) => setTimeout(r, 1000)) }
      await api.app.hideSelf()
      await new Promise((r) => setTimeout(r, 250))
      const grab = async (sound: boolean) => {
        await api.capture.arm(sourceId, sound)
        return navigator.mediaDevices.getDisplayMedia({ video: { frameRate: { ideal: o.fps, max: o.fps }, cursor: o.cursor ? 'always' : 'never' } as MediaTrackConstraints, audio: sound })
      }
      // 스피커가 없는 PC에서는 소리를 달라고 하면 화면까지 못 받는다
      stream = await grab(o.sound).catch((e: Error) => { if (!o.sound) throw e; toast('PC 소리를 담을 수 없어서 소리 없이 녹화해요', 'bad'); return grab(false) })
      const video = stream.getVideoTracks()[0]
      const audios = [stream, mic].filter((s): s is MediaStream => !!s?.getAudioTracks().length)
      let ctx: AudioContext | null = null
      let sound: MediaStreamTrack[] = []
      if (audios.length === 1) sound = audios[0].getAudioTracks()
      if (audios.length === 2) { ctx = new AudioContext(); const out = ctx.createMediaStreamDestination(); for (const a of audios) ctx.createMediaStreamSource(new MediaStream(a.getAudioTracks())).connect(out); sound = out.stream.getAudioTracks() }
      const { width = 1920, height = 1080 } = video.getSettings()
      id = await api.media.recordBegin()
      const r = new MediaRecorder(new MediaStream([video, ...sound]), { mimeType: mime(), videoBitsPerSecond: Math.min(60e6, Math.max(8e6, width * height * o.fps * 0.16)), audioBitsPerSecond: 192000 })
      const l: Live = { r, id, tracks: [...stream.getTracks(), ...(mic?.getTracks() ?? [])], ctx, tail: Promise.resolve(), from: performance.now(), sum: 0, crop, tick: 0 }
      live.current = l
      r.ondataavailable = (e) => { if (e.data.size) l.tail = l.tail.then(async () => api.media.recordChunk(id, new Uint8Array(await e.data.arrayBuffer()))) }
      // 녹화하던 창이 닫히면 거기까지 저장한다
      video.addEventListener('ended', () => void end(true))
      r.start(1000)
      setState('on')
      await api.capture.recbar(true)
      l.tick = window.setInterval(() => void api.capture.recState(l.from ? 'recording' : 'paused', elapsed()), 250)
    } catch (e) {
      stream?.getTracks().forEach((t) => t.stop())
      mic?.getTracks().forEach((t) => t.stop())
      if (id) void api.media.recordCancel(id)
      live.current = null
      setState('idle'); setBusy('recorder', false)
      await api.app.open('recorder')
      toast((e as Error).name === 'NotAllowedError' ? '이 화면은 녹화할 수 없어요. 창이 닫혔을 수 있어요' : `녹화를 시작하지 못했어요: ${(e as Error).message}`, 'bad')
    }
  }
  const end = async (keep: boolean) => {
    const l = live.current
    if (!l) return
    live.current = null
    const seconds = (l.sum + (l.from ? performance.now() - l.from : 0)) / 1000
    clearInterval(l.tick)
    void api.capture.recState('saving', seconds * 1000)
    if (l.r.state !== 'inactive') await new Promise<void>((ok) => { l.r.onstop = () => ok(); l.r.stop() })
    l.tracks.forEach((t) => t.stop())
    void l.ctx?.close()
    await l.tail.catch(() => {})
    await api.capture.recbar(false)
    await api.app.open('recorder')
    setState('idle')
    if (!keep) { setBusy('recorder', false); return void api.media.recordCancel(l.id) }
    const r = await job.run((jid) => api.media.recordFinish(jid, l.id, { output: o.output, crop: l.crop, seconds, kind: '녹화' }))
    if (r) setDone({ ...r, url: await api.files.url(r.path) })
  }
  const pause = (on: boolean) => { const l = live.current; if (!l || on === !l.from) return; if (on) { l.r.pause(); l.sum += performance.now() - l.from; l.from = 0 } else { l.r.resume(); l.from = performance.now() } }
  useEvent('rec-command', (c) => { if (c === 'stop') void end(true); else if (c === 'cancel') void end(false); else pause(c === 'pause') })
  useEvent('record-area', (a) => { if (a) void attempt(async () => { const id = await api.capture.sourceOfDisplay(a.displayId); if (!id) throw new Error('모니터를 찾지 못했어요'); await begin(id, { x: a.rect.x, y: a.rect.y, w: Math.max(2, a.rect.w & ~1), h: Math.max(2, a.rect.h & ~1) }) }) })
  const go = () => (at === 'area' ? void attempt(api.capture.start('record')) : void begin(at))
  const locked = state !== 'idle' || job.running
  const Card = ({ s }: { s: ScreenSource }) => <button type="button" role="radio" aria-checked={at === s.id} disabled={locked} className={cx('srccard', at === s.id && 'on')} onClick={() => setAt(s.id)}><img src={s.thumb} alt="" /><span>{s.icon ? <img src={s.icon} alt="" width={16} height={16} /> : s.display ? <Monitor size={15} /> : <AppWindow size={15} />}<b className="clip" title={s.name}>{s.name}</b></span></button>
  const wins = src.filter((s) => !s.display)
  return (
    <Bench side={<><Switch on={o.sound} disabled={locked} onChange={(sound) => setO({ ...o, sound })} label="PC 소리" hint="들리는 소리를 모두 담아요" /><Switch on={o.mic} disabled={locked} onChange={(mic) => setO({ ...o, mic })} label="마이크" />{o.mic && mics.length > 1 && <Select value={mics.some((m) => m.deviceId === o.micId) ? o.micId : mics[0].deviceId} aria-label="마이크 고르기" onChange={(micId) => setO({ ...o, micId })} options={mics.map((m, i) => ({ value: m.deviceId, label: m.label || `마이크 ${i + 1}` }))} />}<Switch on={o.cursor} disabled={locked} onChange={(cursor) => setO({ ...o, cursor })} label="마우스 커서" />
      <Group label="부드럽기"><Seg wide label="부드럽기" value={o.fps} onChange={(fps) => setO({ ...o, fps })} options={[15, 30, 60].map((value) => ({ value, label: `${value}fps` }))} /></Group><Group label="형식" hint={o.output === 'gif' ? '소리 없이 짧은 장면에 어울려요. 1분을 넘기면 파일이 아주 커져요' : undefined}><Seg wide label="형식" value={o.output} onChange={(output) => setO({ ...o, output })} options={[{ value: 'mp4', label: 'MP4' }, { value: 'webm', label: 'WebM' }, { value: 'gif', label: 'GIF' }]} /></Group><Group label="시작하기 전에"><Seg wide label="시작하기 전에" value={o.wait} onChange={(wait) => setO({ ...o, wait })} options={[{ value: 0, label: '바로' }, { value: 3, label: '3초' }, { value: 5, label: '5초' }]} /></Group></>}
      foot={state === 'on' ? <><p className="small muted">화면 오른쪽 아래 막대에서도 끝낼 수 있어요</p><Button kind="danger" wide onClick={() => void end(true)}>끝내고 저장</Button></> : <Button kind="primary" wide icon={Circle} busy={locked} onClick={go}>{at === 'area' ? '영역 고르고 녹화' : '녹화 시작'}</Button>}>
      {done && <><Done title={`녹화를 저장했어요 (${bytes(done.size)})`} path={done.path} onClose={() => setDone(null)} />{o.output === 'gif' ? <img className="recplay" src={done.url} alt="녹화한 화면" /> : <video className="recplay" src={done.url} controls />}</>}
      {job.progress && <Progress p={job.progress} onCancel={job.cancel} label="저장하는 중" />}
      {state === 'wait' ? <div className="countdown" role="timer"><strong>{left || '시작'}</strong><span>곧 이 창이 숨고 녹화를 시작해요</span></div> : state === 'on' ? <div className="countdown"><strong>녹화 중</strong><span className="tnum">{clock(elapsed())}</span></div>
        : <><div className="row between"><h3 className="sect">무엇을 녹화할까요?</h3><IconBtn icon={RefreshCw} label="다시 살펴보기" onClick={load} /></div><div className="srcs" role="radiogroup" aria-label="녹화할 것"><button type="button" role="radio" aria-checked={at === 'area'} className={cx('srccard', at === 'area' && 'on')} onClick={() => setAt('area')}><div className="area-ph"><SquareDashedMousePointer size={34} strokeWidth={1.3} /></div><span><b>영역 고르기</b></span></button>{src.filter((s) => s.display).map((s) => <Card key={s.id} s={s} />)}{wins.map((s) => <Card key={s.id} s={s} />)}</div></>}
    </Bench>
  )
}
