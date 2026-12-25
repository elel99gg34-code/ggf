import { Check, ChevronDown, Copy, FilePlus2, LoaderCircle, Minus, Plus, X, type LucideIcon } from 'lucide-react'
import { useEffect, useId, useRef, useState, type ButtonHTMLAttributes, type ComponentProps, type CSSProperties, type ReactNode, type SelectHTMLAttributes } from 'react'
import { create } from 'zustand'
import { baseName, bytes } from '@shared/lib/format'
import type { JobProgress } from '@shared/types'
import { api } from '../lib/bridge'
import { attempt, copy, dismiss, useApp } from '../lib/store'
export { ToolIcon } from './icon'

type Cls = string | false | null | undefined
export const cx = (...c: Cls[]) => c.filter(Boolean).join(' ')

// ── 단추 ────────────────────────────────────────────────────
type BtnProps = ButtonHTMLAttributes<HTMLButtonElement> & { kind?: 'primary' | 'plain' | 'ghost' | 'danger'; icon?: LucideIcon; small?: boolean; busy?: boolean; wide?: boolean }
export function Button({ kind = 'plain', icon: I, small, busy, wide, className, children, disabled, ...rest }: BtnProps) {
  return (
    <button type="button" className={cx('btn', `btn-${kind}`, small && 'btn-sm', wide && 'btn-wide', className)} disabled={disabled || busy} {...rest}>
      {busy ? <LoaderCircle size={16} className="spin" /> : I && <I size={small ? 15 : 17} strokeWidth={1.9} aria-hidden />}
      {children}
    </button>
  )
}
export function IconBtn({ icon: I, label, on, size = 17, className, ...rest }: Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'children'> & { icon: LucideIcon; label: string; on?: boolean; size?: number }) {
  return <button type="button" className={cx('iconbtn', on && 'on', className)} aria-label={label} aria-pressed={on} title={label} {...rest}><I size={size} strokeWidth={1.8} aria-hidden /></button>
}
export function CopyBtn({ text, label, small = true, what }: { text: string | (() => string); label?: string; small?: boolean; what?: string }) {
  const [ok, set] = useState(false)
  const go = () => { void copy(typeof text === 'function' ? text() : text, what); set(true); setTimeout(() => set(false), 1200) }
  return label ? <Button small={small} icon={ok ? Check : Copy} onClick={go} disabled={text === ''}>{label}</Button> : <IconBtn icon={ok ? Check : Copy} label="복사" onClick={go} disabled={text === ''} />
}

// ── 입력 ────────────────────────────────────────────────────
export function Field({ label, hint, children, inline, error }: { label: ReactNode; hint?: ReactNode; children: ReactNode; inline?: boolean; error?: string }) {
  return <label className={cx('field', inline && 'inline')}><span className="field-label">{label}</span>{children}{error ? <span className="field-error">{error}</span> : hint && <span className="field-hint">{hint}</span>}</label>
}
/** 여러 단추가 든 묶음처럼 label로 감쌀 수 없는 것 */
export function Group({ label, hint, children, action }: { label: ReactNode; hint?: ReactNode; children: ReactNode; action?: ReactNode }) {
  return <div className="field" role="group" aria-label={typeof label === 'string' ? label : undefined}><span className="field-label">{label}{action}</span>{children}{hint && <span className="field-hint">{hint}</span>}</div>
}
export const Input = ({ className, mono, ...p }: ComponentProps<'input'> & { mono?: boolean }) => <input className={cx('input', mono && 'mono', className)} spellCheck={false} autoComplete="off" {...p} />
export const Area = ({ className, mono, ...p }: ComponentProps<'textarea'> & { mono?: boolean }) => <textarea className={cx('input area', mono && 'mono', className)} spellCheck={false} {...p} />

const comma = (n: number) => (Number.isFinite(n) ? n.toLocaleString('ko-KR', { maximumFractionDigits: 6 }) : '')
/** 쉼표가 저절로 붙는 숫자 칸. 위아래 화살표로 한 칸씩 바꾼다. */
export function Num({ value, onChange, min = -Infinity, max = Infinity, step = 1, unit, className, buttons, plain, ...rest }: { plain?: boolean; value: number; onChange: (n: number) => void; min?: number; max?: number; step?: number; unit?: string; buttons?: boolean; className?: string } & Omit<ComponentProps<'input'>, 'value' | 'onChange' | 'min' | 'max' | 'step'>) {
  const [draft, set] = useState<string | null>(null)
  const clamp = (n: number) => Math.min(max, Math.max(min, n))
  const show = plain ? String : comma // 연도에는 쉼표를 찍지 않는다
  const nudge = (d: number) => { onChange(clamp(Number((value + d).toFixed(6)))); set(null) }
  return (
    <span className={cx('num', className)}>
      {buttons && <button type="button" tabIndex={-1} aria-label="줄이기" onClick={() => nudge(-step)}><Minus size={14} /></button>}
      <input
        inputMode="decimal" value={draft ?? show(value)} spellCheck={false} {...rest}
        onFocus={(e) => e.target.select()}
        onChange={(e) => {
          const raw = e.target.value.replace(/[^\d.,-]/g, '')
          const n = Number(raw.replace(/,/g, ''))
          set(/[.]\d*0*$|^-?$/.test(raw) ? raw : raw === '' ? '' : show(n))
          if (raw !== '' && Number.isFinite(n)) onChange(clamp(n))
          else if (raw === '') onChange(clamp(0))
        }}
        onBlur={() => set(null)}
        onKeyDown={(e) => { if (e.key === 'ArrowUp' || e.key === 'ArrowDown') { e.preventDefault(); nudge((e.key === 'ArrowUp' ? 1 : -1) * step * (e.shiftKey ? 10 : 1)) } }}
      />
      {unit && <span className="num-unit">{unit}</span>}
      {buttons && <button type="button" tabIndex={-1} aria-label="늘리기" onClick={() => nudge(step)}><Plus size={14} /></button>}
    </span>
  )
}
export function Select<T extends string | number>({ value, onChange, options, className, ...rest }: Omit<SelectHTMLAttributes<HTMLSelectElement>, 'value' | 'onChange'> & { value: T; onChange: (v: T) => void; options: { value: T; label: string }[] }) {
  return <span className={cx('select', className)}><select value={value} onChange={(e) => onChange(options[e.target.selectedIndex].value)} {...rest}>{options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}</select><ChevronDown size={15} aria-hidden /></span>
}
export function Seg<T extends string | number>({ value, onChange, options, label, wide }: { value: T; onChange: (v: T) => void; options: { value: T; label: ReactNode; title?: string }[]; label?: string; wide?: boolean }) {
  const name = useId()
  return <span className={cx('seg', wide && 'wide')} role="radiogroup" aria-label={label}>{options.map((o) => <label key={o.value} title={o.title} className={cx(o.value === value && 'on')}><input type="radio" name={name} checked={o.value === value} onChange={() => onChange(o.value)} />{o.label}</label>)}</span>
}
export function Switch({ on, onChange, label, hint, disabled }: { on: boolean; onChange: (v: boolean) => void; label: ReactNode; hint?: ReactNode; disabled?: boolean }) {
  return <label className={cx('switch', disabled && 'off')}><span>{label}{hint && <small>{hint}</small>}</span><input type="checkbox" role="switch" checked={on} disabled={disabled} onChange={(e) => onChange(e.target.checked)} /></label>
}
export const Tick = ({ on, onChange, label, ...rest }: { on: boolean; onChange: (v: boolean) => void; label: ReactNode; disabled?: boolean }) => <label className="tick"><input type="checkbox" checked={on} onChange={(e) => onChange(e.target.checked)} {...rest} /><span>{label}</span></label>
export function Range({ value, onChange, min, max, step = 1, show, label }: { value: number; onChange: (n: number) => void; min: number; max: number; step?: number; show?: (n: number) => string; label?: string }) {
  return <span className="range"><input type="range" aria-label={label} min={min} max={max} step={step} value={value} style={{ '--p': `${((value - min) / (max - min)) * 100}%` } as CSSProperties} onChange={(e) => onChange(Number(e.target.value))} /><output>{show ? show(value) : value}</output></span>
}

// ── 틀 ──────────────────────────────────────────────────────
/** 왼쪽 작업대 + 오른쪽 설정. 가장 중요한 단추는 설정 아래에 늘 보인다. */
export function Bench({ children, side, foot, wide }: { children: ReactNode; side?: ReactNode; foot?: ReactNode; wide?: boolean }) {
  return <div className={cx('bench', !side && 'solo', wide && 'wide')}><div className="bench-main">{children}</div>{side && <aside className="bench-side"><div className="bench-opts">{side}</div>{foot && <div className="bench-foot">{foot}</div>}</aside>}</div>
}
export function Panel({ title, actions, children, className, flush }: { title?: ReactNode; actions?: ReactNode; children: ReactNode; className?: string; flush?: boolean }) {
  return <section className={cx('panel', flush && 'flush', className)}>{(title || actions) && <header className="panel-head">{title && <h3>{title}</h3>}{actions && <div className="row">{actions}</div>}</header>}<div className="panel-body">{children}</div></section>
}
export const Empty = ({ icon: I, title, children }: { icon?: LucideIcon; title: string; children?: ReactNode }) => <div className="empty">{I && <I size={28} strokeWidth={1.5} aria-hidden />}<strong>{title}</strong>{children && <div>{children}</div>}</div>
export const Stat = ({ label, value, sub, big }: { label: string; value: ReactNode; sub?: ReactNode; big?: boolean }) => <div className={cx('stat', big && 'big')}><span>{label}</span><strong>{value}</strong>{sub && <small>{sub}</small>}</div>
export const Kbd = ({ keys }: { keys: string }) => <span className="kbd">{keys.split('+').map((k) => <kbd key={k}>{k === 'Space' ? '스페이스' : k}</kbd>)}</span>

export function Progress({ p, onCancel, label }: { p: JobProgress; onCancel?: () => void; label?: string }) {
  const pct = p.ratio === undefined ? null : Math.round(p.ratio * 100)
  return (
    <div className="progress" role="status">
      <div className="progress-top"><span className="clip">{p.text ?? label ?? '작업 중'}</span><b>{pct !== null ? `${pct}%` : p.count !== undefined ? `${p.count.toLocaleString('ko-KR')}개` : ''}</b></div>
      <div className={cx('progress-bar', pct === null && 'loose')}><i style={{ width: pct === null ? undefined : `${pct}%` }} /></div>
      {onCancel && <Button small onClick={onCancel}>멈추기</Button>}
    </div>
  )
}

// ── 파일 받기 ────────────────────────────────────────────────
export function pathsOf(list: FileList | File[]) { return [...list].map((f) => window.bridge.pathOf(f)).filter(Boolean) }
export function Drop({ onPaths, exts, multi = true, dir, title, hint, compact, icon: I = FilePlus2 }: { onPaths: (p: string[]) => void; exts?: string[]; multi?: boolean; dir?: boolean; title: string; hint?: ReactNode; compact?: boolean; icon?: LucideIcon }) {
  const [over, set] = useState(false)
  const depth = useRef(0)
  return (
    <button
      type="button" className={cx('drop', over && 'over', compact && 'compact')}
      onClick={() => void attempt(async () => { const p = await api.files.pick({ multi, dir, exts }); if (p.length) onPaths(p) })}
      onDragEnter={() => { depth.current++; set(true) }} onDragLeave={() => { if (--depth.current <= 0) set(false) }} onDragOver={(e) => e.preventDefault()}
      onDrop={(e) => { e.preventDefault(); e.stopPropagation(); depth.current = 0; set(false); const p = pathsOf(e.dataTransfer.files); if (p.length) onPaths(multi ? p : p.slice(0, 1)) }}
    >
      <I size={compact ? 18 : 26} strokeWidth={1.6} aria-hidden /><strong>{title}</strong>{hint && <span>{hint}</span>}
    </button>
  )
}
export function FileRow({ path, size, sub, onRemove, children, thumb }: { path: string; size?: number; sub?: ReactNode; onRemove?: () => void; children?: ReactNode; thumb?: ReactNode }) {
  return <li className="filerow">{thumb}<div className="filerow-main"><span className="clip" title={path}>{baseName(path)}</span><small>{sub ?? (size !== undefined ? bytes(size) : '')}</small></div>{children}{onRemove && <IconBtn icon={X} label="목록에서 빼기" onClick={onRemove} />}</li>
}
/** 저장한 결과를 알리고 바로 열어 볼 수 있게 한다 */
export function Done({ title, path, children, onClose }: { title: ReactNode; path?: string; children?: ReactNode; onClose?: () => void }) {
  return (
    <div className="done"><Check size={18} strokeWidth={2.4} aria-hidden /><div className="done-main"><strong>{title}</strong>{path && <small className="clip" title={path}>{path}</small>}{children}</div>
      {path && <Button small onClick={() => void attempt(api.files.open(path))}>열기</Button>}{path && <Button small onClick={() => void attempt(api.files.reveal(path))}>폴더 보기</Button>}{onClose && <IconBtn icon={X} label="닫기" onClick={onClose} />}</div>
  )
}

// ── 대화 상자 ─────────────────────────────────────────────────
export function Dialog({ open, onClose, title, children, foot, width = 440 }: { open: boolean; onClose: () => void; title: string; children: ReactNode; foot?: ReactNode; width?: number }) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => { const d = ref.current; if (!d) return; if (open && !d.open) { d.showModal(); d.querySelector<HTMLElement>(".dialog-body :is(input:not([type='checkbox'], [type='radio']), textarea, select), footer .btn:last-child:not(:disabled)")?.focus() } if (!open && d.open) d.close() }, [open])
  if (!open) return null
  return <dialog ref={ref} className="dialog" style={{ width }} onCancel={(e) => { e.preventDefault(); onClose() }} onMouseDown={(e) => { if (e.target === ref.current) onClose() }}><div className="dialog-in"><header><h2>{title}</h2><IconBtn icon={X} label="닫기" onClick={onClose} /></header><div className="dialog-body">{children}</div>{foot && <footer>{foot}</footer>}</div></dialog>
}
interface Ask { title: string; body?: string; ok: string; danger?: boolean; done: (v: boolean) => void }
const useAsk = create<{ ask: Ask | null }>(() => ({ ask: null }))
export const confirm = (title: string, o: { body?: string; ok?: string; danger?: boolean } = {}) => new Promise<boolean>((done) => useAsk.setState({ ask: { title, ok: '확인', ...o, done } }))
export function Confirmer() {
  const a = useAsk((s) => s.ask)
  const end = (v: boolean) => { a?.done(v); useAsk.setState({ ask: null }) }
  return <Dialog open={!!a} onClose={() => end(false)} title={a?.title ?? ''} width={400} foot={<><Button onClick={() => end(false)}>취소</Button><Button kind={a?.danger ? 'danger' : 'primary'} autoFocus onClick={() => end(true)}>{a?.ok}</Button></>}>{a?.body && <p className="pre">{a.body}</p>}</Dialog>
}
export function Toasts() {
  const list = useApp((s) => s.toasts)
  return <div className="toasts" aria-live="polite">{list.map((t) => <div key={t.id} className={cx('toast', t.tone)}><span>{t.text}</span>{t.action && <button type="button" onClick={() => { t.action!.run(); dismiss(t.id) }}>{t.action.label}</button>}<IconBtn icon={X} size={14} label="닫기" onClick={() => dismiss(t.id)} /></div>)}</div>
}
