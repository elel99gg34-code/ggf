import { Mic, Pause, Play, Square, Trash2 } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { bytes, clock } from '@shared/lib/format'
import { Button, Done, Progress, Seg, Select } from '../../kit'
import { api } from '../../lib/bridge'
import { useJob, useObjectUrl, useSaved } from '../../lib/hooks'
import { attempt, setBusy, toast } from '../../lib/store'

export default function Voice() {
  const [mics, setMics] = useState<{ value: string; label: string }[]>([])
  const [o, setO] = useSaved('voice', { mic: '', output: 'mp3' as 'mp3' | 'm4a' | 'wav', clean: true })
  const [state, setState] = useState<'idle' | 'on' | 'paused'>('idle')
  const [ms, setMs] = useState(0)
  const [done, setDone] = useState<{ path: string; size: number; data: Uint8Array } | null>(null)
  const cv = useRef<HTMLCanvasElement>(null)
  const rec = useRef<{ r: MediaRecorder; id: string; stream: MediaStream; ctx: AudioContext; tail: Promise<unknown>; raf: number; from: number; sum: number; peaks: number[] } | null>(null)
  const job = useJob()
  const url = useObjectUrl(done?.data, o.output === 'wav' ? 'audio/wav' : 'audio/mpeg')
  const list = async () => setMics((await navigator.mediaDevices.enumerateDevices()).filter((d) => d.kind === 'audioinput' && d.deviceId !== 'communications').map((d, i) => ({ value: d.deviceId, label: d.label.replace(/^Default - /, '기본: ') || `마이크 ${i + 1}` })))
  useEffect(() => { void list(); navigator.mediaDevices.addEventListener('devicechange', list); return () => { navigator.mediaDevices.removeEventListener('devicechange', list); const x = rec.current; if (x) { cancelAnimationFrame(x.raf); x.stream.getTracks().forEach((t) => t.stop()); void x.ctx.close(); void api.media.recordCancel(x.id); rec.current = null; setBusy('voice', false) } } }, [])
  const elapsed = () => { const x = rec.current; return x ? x.sum + (x.from ? performance.now() - x.from : 0) : 0 }
  const start = () => attempt(async () => {
    setDone(null)
    let stream: MediaStream
    try { stream = await navigator.mediaDevices.getUserMedia({ audio: { deviceId: mics.some((m) => m.value === o.mic) ? { exact: o.mic } : undefined, noiseSuppression: o.clean, echoCancellation: o.clean, autoGainControl: o.clean } }) } catch (e) { return toast((e as Error).name === 'NotFoundError' ? '마이크를 찾을 수 없어요. 꽂혀 있는지 확인해 주세요' : '마이크를 쓸 수 없어요. 윈도우 설정의 개인 정보 > 마이크를 확인해 주세요', 'bad') }
    void list()
    const id = await api.media.recordBegin()
    const r = new MediaRecorder(stream, { mimeType: 'audio/webm;codecs=opus', audioBitsPerSecond: 192000 })
    const ctx = new AudioContext()
    const an = ctx.createAnalyser()
    an.fftSize = 2048
    ctx.createMediaStreamSource(stream).connect(an)
    const buf = new Float32Array(an.fftSize)
    const x = { r, id, stream, ctx, tail: Promise.resolve() as Promise<unknown>, raf: 0, from: performance.now(), sum: 0, peaks: [] as number[] }
    rec.current = x
    r.ondataavailable = (e) => { if (e.data.size) x.tail = x.tail.then(async () => api.media.recordChunk(id, new Uint8Array(await e.data.arrayBuffer()))) }
    r.start(1000)
    setBusy('voice', true); setState('on')
    let last = 0
    const loop = (t: number) => {
      x.raf = requestAnimationFrame(loop)
      if (t - last < 45) return
      last = t
      setMs(elapsed())
      if (x.from) { an.getFloatTimeDomainData(buf); let p = 0; for (const v of buf) p = Math.max(p, Math.abs(v)); x.peaks.push(p) }
      const c = cv.current
      if (!c) return
      const k = devicePixelRatio
      if (c.width !== c.clientWidth * k) { c.width = c.clientWidth * k; c.height = c.clientHeight * k }
      const g = c.getContext('2d')!
      g.clearRect(0, 0, c.width, c.height)
      g.fillStyle = getComputedStyle(c).color
      const n = Math.floor(c.width / (5 * k))
      const view = x.peaks.slice(-n)
      view.forEach((p, i) => { const h = Math.max(3 * k, Math.min(1, p * 1.6) * c.height * 0.92); g.beginPath(); g.roundRect(c.width - (view.length - i) * 5 * k, (c.height - h) / 2, 3 * k, h, 1.5 * k); g.fill() })
    }
    x.raf = requestAnimationFrame(loop)
  })
  const pause = () => { const x = rec.current!; if (x.from) { x.r.pause(); x.sum += performance.now() - x.from; x.from = 0; setState('paused') } else { x.r.resume(); x.from = performance.now(); setState('on') } }
  const end = async (keep: boolean) => {
    const x = rec.current
    if (!x) return
    const seconds = elapsed() / 1000
    cancelAnimationFrame(x.raf)
    await new Promise<void>((ok) => { x.r.onstop = () => ok(); x.r.stop() })
    x.stream.getTracks().forEach((t) => t.stop())
    void x.ctx.close()
    await x.tail
    rec.current = null
    setState('idle'); setMs(0); setBusy('voice', false)
    if (!keep) return void api.media.recordCancel(x.id)
    const r = await job.run((id) => api.media.recordFinish(id, x.id, { output: o.output, seconds, kind: '녹음' }))
    if (r) setDone({ ...r, data: await api.files.read(r.path) })
  }
  return (
    <div className="narrow stack voice">
      <div className="voice-face" data-state={state}><canvas ref={cv} aria-hidden /><strong role="timer">{clock(ms, true)}</strong>
        <div className="row">{state === 'idle' ? <Button kind="primary" icon={Mic} disabled={job.running} onClick={() => void start()}>녹음 시작</Button> : <><Button kind="primary" icon={Square} onClick={() => void end(true)}>끝내고 저장</Button><Button icon={state === 'on' ? Pause : Play} onClick={pause}>{state === 'on' ? '멈춤' : '이어서'}</Button><Button kind="ghost" icon={Trash2} onClick={() => void end(false)}>버리기</Button></>}</div></div>
      {job.progress && <Progress p={job.progress} label="저장하는 중" />}
      {done && <><Done title={`저장했어요 (${bytes(done.size)})`} path={done.path} onClose={() => setDone(null)} /><audio controls src={url} /></>}
      <fieldset className="stack" disabled={state !== 'idle'}><div className="cols2"><label className="field"><span className="field-label">마이크</span><Select value={mics.some((m) => m.value === o.mic) ? o.mic : (mics[0]?.value ?? '')} onChange={(mic) => setO({ ...o, mic })} options={mics.length ? mics : [{ value: '', label: '마이크 없음' }]} /></label><div className="field"><span className="field-label">형식</span><Seg wide label="형식" value={o.output} onChange={(output) => setO({ ...o, output })} options={[{ value: 'mp3', label: 'MP3' }, { value: 'm4a', label: 'M4A' }, { value: 'wav', label: 'WAV' }]} /></div></div>
        <label className="tick"><input type="checkbox" checked={o.clean} onChange={(e) => setO({ ...o, clean: e.target.checked })} /><span>잡음 줄이고 소리 크기 맞추기 (악기나 노래는 끄는 편이 좋아요)</span></label></fieldset>
      <p className="muted small">녹음하는 동안 조각조각 저장해서 오래 녹음해도 괜찮아요.</p>
    </div>
  )
}
