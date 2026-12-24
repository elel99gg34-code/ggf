import type { HotkeyId } from './tools'

export interface Settings {
  theme: 'system' | 'light' | 'dark'
  hotkeys: Record<HotkeyId, string>
  launchAtLogin: boolean
  closeToTray: boolean
  clipboard: { enabled: boolean; max: number; images: boolean }
  saveDir: string
  captureSound: boolean
  favorites: string[]
  recents: string[]
  welcomed: boolean
}

export interface FileInfo { path: string; name: string; size: number; mtime: number; dir: boolean }
export interface ClipItem { id: string; kind: 'text' | 'image'; text: string; at: number; pinned: boolean; w?: number; h?: number; bytes: number }
export interface Note { id: string; body: string; color: NoteColor; updated: number; pinned: boolean; sticky?: { x: number; y: number; w: number; h: number; open: boolean } }
export type NoteColor = 'yellow' | 'green' | 'blue' | 'pink' | 'gray'
export interface Snippet { id: string; name: string; body: string; used: number }

export interface TimerItem { id: string; label: string; total: number; endsAt: number | null; left: number; done: boolean; kind: 'timer' | 'focus' | 'rest'; round?: number }
export interface Alarm { id: string; label: string; time: string; days: number[]; date?: string; on: boolean; lastFired?: string }

export interface JobProgress { id: string; ratio?: number; text?: string; count?: number }

export interface DupGroup { size: number; files: { path: string; mtime: number }[] }
export interface DiskNode { name: string; size: number; files: number; dir: boolean; path: string; children?: DiskNode[] }
export interface DiskReport { root: DiskNode; big: { path: string; size: number; mtime: number }[]; exts: { ext: string; size: number; count: number }[]; skipped: number }
export interface MovePlan { from: string; to: string; group: string; size: number }
export interface UndoEntry { id: string; at: number; label: string; moves: [from: string, to: string][] }
export interface CleanTarget { id: string; name: string; desc: string; size: number; files: number; note?: string }
export interface ZipEntry { name: string; size: number; dir: boolean; encrypted: boolean }

export interface MediaInfo { path: string; duration: number; size: number; video?: { w: number; h: number; fps: number; codec: string }; audio?: { codec: string }; }
export interface MediaJob {
  input: string; output: 'mp4' | 'webm' | 'gif' | 'mp3' | 'm4a' | 'wav'
  start?: number; end?: number; height?: number; fps?: number
  quality: 'high' | 'normal' | 'small'; targetMB?: number; mute?: boolean; speed?: number; volume?: number
  crop?: { x: number; y: number; w: number; h: number }
}

export interface CaptureItem { id: string; at: number; w: number; h: number; path: string; name: string }
export type OverlayMode = 'capture' | 'ocr' | 'picker' | 'measure' | 'record'
export interface Rect { x: number; y: number; w: number; h: number }
export interface OverlayInit { mode: OverlayMode; displayId: number; scale: number; w: number; h: number; pw: number; ph: number; pixels: Uint8Array; windows: (Rect & { title: string })[]; cursor: { x: number; y: number } | null }
export interface ScreenSource { id: string; name: string; thumb: string; icon?: string; display: boolean; w: number; h: number }

export interface ProcInfo { pid: number; name: string; cpu: number; mem: number; count?: number }
export interface SystemSnap {
  at: number; cpu: number; cores: number[]; memTotal: number; memFree: number; rx: number; tx: number; uptime: number
  battery?: { percent: number; charging: boolean }
}
export interface DriveInfo { mount: string; label: string; total: number; free: number }
export interface WinInfo { hwnd: string; title: string; exe: string; pid: number; topmost: boolean; minimized: boolean; opacity: number; rect: Rect }
export type SnapSpot = 'left' | 'right' | 'top' | 'bottom' | 'tl' | 'tr' | 'bl' | 'br' | 'third1' | 'third2' | 'third3' | 'twothird' | 'center' | 'max'
export interface ClickerConfig { action: 'left' | 'right' | 'double' | 'key'; key: string; interval: number; jitter: number; count: number; points: { x: number; y: number }[] }
export interface ClickerState { running: boolean; done: number; config: ClickerConfig | null }
export interface StartupItem { id: string; name: string; command: string; scope: 'user' | 'machine' | 'folder'; enabled: boolean; editable: boolean }
export interface PowerState { awake: boolean; awakeUntil: number | null; plan: { action: PowerAction; at: number } | null }
export type PowerAction = 'shutdown' | 'restart' | 'sleep' | 'lock'
export interface AppEntry { name: string; target: string; kind: 'lnk' | 'uwp' }
export interface HttpRequest { method: string; url: string; headers: [string, string][]; body: string }
export interface HttpResponse { status: number; statusText: string; headers: [string, string][]; body: string; bytes: number; ms: number; binary: boolean }
export interface Rates { base: string; at: number; fetched: number; rates: Record<string, number> }

/** 메인 → 화면 알림 */
export interface EventMap {
  job: JobProgress
  settings: Settings
  'open-tool': { id: string; payload?: ToolPayload }
  clipboard: null
  notes: null
  timers: TimerItem[]
  chime: { kind: 'timer' | 'alarm' }
  alarms: Alarm[]
  power: PowerState
  clicker: ClickerState
  'clicker-point': { x: number; y: number }
  captured: CaptureItem | null
  picked: { hex: string }
  measured: { w: number; h: number }
  'ocr-image': { png: Uint8Array }
  'record-area': { displayId: number; rect: Rect; scale: number } | null
  'rec-command': 'stop' | 'pause' | 'resume' | 'cancel'
  'rec-state': { state: 'recording' | 'paused' | 'saving'; ms: number }
  overlay: OverlayInit
  pin: { png: Uint8Array; w: number; h: number }
  launcher: { clip: string }
  toast: { text: string; tone?: 'ok' | 'bad' }
}
export interface ToolPayload { paths?: string[]; text?: string; png?: Uint8Array; tab?: string; captureId?: string }
