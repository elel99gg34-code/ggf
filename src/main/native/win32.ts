// Win32 API 바인딩. PowerShell이나 명령 출력 해석 없이 직접 불러서 빠르고, 윈도우 언어에 영향받지 않는다.
import koffi from 'koffi'
import type { Rect, SnapSpot, WinInfo } from '@shared/types'

type Ptr = bigint | number | null
const isWin = process.platform === 'win32'
const lazy = <T,>(make: () => T) => { let v: T | undefined; return () => (v ??= make()) }

const T = lazy(() => {
  const RECT = koffi.struct('RECT', { left: 'int32', top: 'int32', right: 'int32', bottom: 'int32' })
  const POINT = koffi.struct('POINT', { x: 'int32', y: 'int32' })
  const MOUSEINPUT = koffi.struct('MOUSEINPUT', { dx: 'int32', dy: 'int32', mouseData: 'uint32', dwFlags: 'uint32', time: 'uint32', dwExtraInfo: 'uintptr_t' })
  const KEYBDINPUT = koffi.struct('KEYBDINPUT', { wVk: 'uint16', wScan: 'uint16', dwFlags: 'uint32', time: 'uint32', dwExtraInfo: 'uintptr_t' })
  const INPUT_U = koffi.union('INPUT_U', { mi: MOUSEINPUT, ki: KEYBDINPUT })
  const INPUT = koffi.struct('INPUT', { type: 'uint32', u: INPUT_U })
  const MONITORINFO = koffi.struct('MONITORINFO', { cbSize: 'uint32', rcMonitor: RECT, rcWork: RECT, dwFlags: 'uint32' })
  const PROCESSENTRY32W = koffi.struct('PROCESSENTRY32W', {
    dwSize: 'uint32', cntUsage: 'uint32', th32ProcessID: 'uint32', th32DefaultHeapID: 'uintptr_t', th32ModuleID: 'uint32', cntThreads: 'uint32',
    th32ParentProcessID: 'uint32', pcPriClassBase: 'int32', dwFlags: 'uint32', szExeFile: koffi.array('char16', 260, 'String'),
  })
  const PMC = koffi.struct('PMC', {
    cb: 'uint32', PageFaultCount: 'uint32', PeakWorkingSetSize: 'size_t', WorkingSetSize: 'size_t', QuotaPeakPagedPoolUsage: 'size_t', QuotaPagedPoolUsage: 'size_t',
    QuotaPeakNonPagedPoolUsage: 'size_t', QuotaNonPagedPoolUsage: 'size_t', PagefileUsage: 'size_t', PeakPagefileUsage: 'size_t',
  })
  const FILETIME = koffi.struct('FILETIME', { lo: 'uint32', hi: 'uint32' })
  const BATTERY = koffi.struct('SYSTEM_POWER_STATUS', { ac: 'uint8', flag: 'uint8', percent: 'uint8', saver: 'uint8', life: 'uint32', full: 'uint32' })
  const RECYCLE = koffi.struct('SHQUERYRBINFO', { cbSize: 'uint32', size: 'int64', items: 'int64' })
  return { RECT, POINT, INPUT, MONITORINFO, PROCESSENTRY32W, PMC, FILETIME, BATTERY, RECYCLE }
})

const user32 = lazy(() => {
  const t = T()
  const l = koffi.load('user32.dll')
  const f = (name: string, ret: string, args: Parameters<typeof l.func>[2]) => l.func('__stdcall', name, ret, args as never)
  const proto = koffi.proto('__stdcall', 'EnumWindowsProc', 'bool', ['void *', 'intptr_t'])
  return {
    proto,
    EnumWindows: f('EnumWindows', 'bool', [koffi.pointer(proto), 'intptr_t'] as never),
    IsWindow: f('IsWindow', 'bool', ['void *'] as never),
    IsWindowVisible: f('IsWindowVisible', 'bool', ['void *'] as never),
    IsIconic: f('IsIconic', 'bool', ['void *'] as never),
    IsZoomed: f('IsZoomed', 'bool', ['void *'] as never),
    GetWindowTextW: f('GetWindowTextW', 'int', ['void *', 'void *', 'int'] as never),
    GetWindowTextLengthW: f('GetWindowTextLengthW', 'int', ['void *'] as never),
    GetClassNameW: f('GetClassNameW', 'int', ['void *', 'void *', 'int'] as never),
    GetWindowRect: f('GetWindowRect', 'bool', ['void *', koffi.out(koffi.pointer(t.RECT))] as never),
    GetWindowLongPtrW: f('GetWindowLongPtrW', 'intptr_t', ['void *', 'int'] as never),
    SetWindowLongPtrW: f('SetWindowLongPtrW', 'intptr_t', ['void *', 'int', 'intptr_t'] as never),
    GetWindowThreadProcessId: f('GetWindowThreadProcessId', 'uint32', ['void *', koffi.out(koffi.pointer('uint32'))] as never),
    SetWindowPos: f('SetWindowPos', 'bool', ['void *', 'intptr_t', 'int', 'int', 'int', 'int', 'uint32'] as never),
    ShowWindow: f('ShowWindow', 'bool', ['void *', 'int'] as never),
    PostMessageW: f('PostMessageW', 'bool', ['void *', 'uint32', 'uintptr_t', 'intptr_t'] as never),
    SetForegroundWindow: f('SetForegroundWindow', 'bool', ['void *'] as never),
    GetForegroundWindow: f('GetForegroundWindow', 'void *', [] as never),
    SetLayeredWindowAttributes: f('SetLayeredWindowAttributes', 'bool', ['void *', 'uint32', 'uint8', 'uint32'] as never),
    GetLayeredWindowAttributes: f('GetLayeredWindowAttributes', 'bool', ['void *', koffi.out(koffi.pointer('uint32')), koffi.out(koffi.pointer('uint8')), koffi.out(koffi.pointer('uint32'))] as never),
    MonitorFromWindow: f('MonitorFromWindow', 'void *', ['void *', 'uint32'] as never),
    GetMonitorInfoW: f('GetMonitorInfoW', 'bool', ['void *', koffi.inout(koffi.pointer(t.MONITORINFO))] as never),
    SendInput: f('SendInput', 'uint32', ['uint32', koffi.pointer(t.INPUT), 'int'] as never),
    SetCursorPos: f('SetCursorPos', 'bool', ['int', 'int'] as never),
    GetCursorPos: f('GetCursorPos', 'bool', [koffi.out(koffi.pointer(t.POINT))] as never),
    GetClipboardSequenceNumber: f('GetClipboardSequenceNumber', 'uint32', [] as never),
    LockWorkStation: f('LockWorkStation', 'bool', [] as never),
    GetAsyncKeyState: f('GetAsyncKeyState', 'int16', ['int'] as never),
  }
})
const kernel32 = lazy(() => {
  const t = T()
  const l = koffi.load('kernel32.dll')
  const f = (name: string, ret: string, args: unknown[]) => l.func('__stdcall', name, ret, args as never)
  return {
    CreateToolhelp32Snapshot: f('CreateToolhelp32Snapshot', 'void *', ['uint32', 'uint32']),
    Process32FirstW: f('Process32FirstW', 'bool', ['void *', koffi.inout(koffi.pointer(t.PROCESSENTRY32W))]),
    Process32NextW: f('Process32NextW', 'bool', ['void *', koffi.inout(koffi.pointer(t.PROCESSENTRY32W))]),
    CloseHandle: f('CloseHandle', 'bool', ['void *']),
    OpenProcess: f('OpenProcess', 'void *', ['uint32', 'bool', 'uint32']),
    TerminateProcess: f('TerminateProcess', 'bool', ['void *', 'uint32']),
    GetProcessTimes: f('GetProcessTimes', 'bool', ['void *', ...Array(4).fill(0).map(() => koffi.out(koffi.pointer(t.FILETIME)))]),
    QueryFullProcessImageNameW: f('QueryFullProcessImageNameW', 'bool', ['void *', 'uint32', 'void *', koffi.inout(koffi.pointer('uint32'))]),
    K32GetProcessMemoryInfo: f('K32GetProcessMemoryInfo', 'bool', ['void *', koffi.out(koffi.pointer(t.PMC)), 'uint32']),
    GetSystemPowerStatus: f('GetSystemPowerStatus', 'bool', [koffi.out(koffi.pointer(t.BATTERY))]),
    GetVolumeInformationW: f('GetVolumeInformationW', 'bool', ['str16', 'void *', 'uint32', 'void *', 'void *', 'void *', 'void *', 'uint32']),
    GetDriveTypeW: f('GetDriveTypeW', 'uint32', ['str16']),
    GetLogicalDrives: f('GetLogicalDrives', 'uint32', []),
    GetLastError: f('GetLastError', 'uint32', []),
  }
})
const advapi32 = lazy(() => {
  const l = koffi.load('advapi32.dll')
  const f = (name: string, args: unknown[]) => l.func('__stdcall', name, 'int32', args as never)
  const pu32 = () => koffi.inout(koffi.pointer('uint32'))
  return {
    RegOpenKeyExW: f('RegOpenKeyExW', ['intptr_t', 'str16', 'uint32', 'uint32', koffi.out(koffi.pointer('void *'))]),
    RegCreateKeyExW: f('RegCreateKeyExW', ['intptr_t', 'str16', 'uint32', 'void *', 'uint32', 'uint32', 'void *', koffi.out(koffi.pointer('void *')), 'void *']),
    RegCloseKey: f('RegCloseKey', ['void *']),
    RegEnumValueW: f('RegEnumValueW', ['void *', 'uint32', 'void *', pu32(), 'void *', pu32(), 'void *', pu32()]),
    RegQueryValueExW: f('RegQueryValueExW', ['void *', 'str16', 'void *', pu32(), 'void *', pu32()]),
    RegSetValueExW: f('RegSetValueExW', ['void *', 'str16', 'uint32', 'uint32', 'void *', 'uint32']),
    RegDeleteTreeW: f('RegDeleteTreeW', ['intptr_t', 'str16']),
  }
})
const shell32 = lazy(() => {
  const l = koffi.load('shell32.dll')
  return {
    SHQueryRecycleBinW: l.func('__stdcall', 'SHQueryRecycleBinW', 'int32', ['str16', koffi.inout(koffi.pointer(T().RECYCLE))] as never),
    SHEmptyRecycleBinW: l.func('__stdcall', 'SHEmptyRecycleBinW', 'int32', ['void *', 'str16', 'uint32'] as never),
  }
})

const wide = (buf: Buffer, chars: number) => buf.toString('utf16le', 0, Math.max(0, chars) * 2)
/** 포인터가 가리키는 곳을 복사해 온다(Electron은 외부 메모리를 직접 못 본다) */
const bytesAt = (p: Ptr, len: number): Buffer => Buffer.from(koffi.decode(p, 'uint8', len) as Uint8Array)
const nil = (p: Ptr) => p === null || BigInt(p) === 0n

// ── 창 ──────────────────────────────────────────────────────
const GWL_EXSTYLE = -20
const WS_EX_TOPMOST = 0x8n
const WS_EX_TOOLWINDOW = 0x80n
const WS_EX_LAYERED = 0x80000n
const WS_EX_NOACTIVATE = 0x8000000n
const dwmCloaked = lazy(() => koffi.load('dwmapi.dll').func('__stdcall', 'DwmGetWindowAttribute', 'int32', ['void *', 'uint32', 'void *', 'uint32'] as never))

/** 보이지 않는 그림자 테두리를 뺀 실제 창 크기 */
function frame(hwnd: Ptr): Rect {
  const buf = Buffer.alloc(16)
  try {
    if (dwmCloaked()(hwnd, 9, buf, 16) === 0) {
      const [l, t, r, b] = [0, 4, 8, 12].map((o) => buf.readInt32LE(o))
      if (r > l) return { x: l, y: t, w: r - l, h: b - t }
    }
  } catch { /* 아래로 */ }
  const r = {} as { left: number; top: number; right: number; bottom: number }
  user32().GetWindowRect(hwnd, r)
  return { x: r.left, y: r.top, w: r.right - r.left, h: r.bottom - r.top }
}
const cloaked = (hwnd: Ptr) => {
  try {
    const buf = Buffer.alloc(4)
    return dwmCloaked()(hwnd, 14, buf, 4) === 0 && buf.readUInt32LE() !== 0
  } catch { return false }
}
const titleOf = (hwnd: Ptr) => {
  const n = user32().GetWindowTextLengthW(hwnd) as number
  if (!n) return ''
  const buf = Buffer.alloc((n + 1) * 2)
  return wide(buf, user32().GetWindowTextW(hwnd, buf, n + 1))
}
const classOf = (hwnd: Ptr) => { const b = Buffer.alloc(512); return wide(b, user32().GetClassNameW(hwnd, b, 256)) }
const exStyle = (hwnd: Ptr) => BigInt(user32().GetWindowLongPtrW(hwnd, GWL_EXSTYLE))
const pidOf = (hwnd: Ptr) => { const p = [0]; user32().GetWindowThreadProcessId(hwnd, p); return p[0] }

const HIDDEN_CLASS = new Set(['Progman', 'WorkerW', 'Shell_TrayWnd', 'Shell_SecondaryTrayWnd', 'Windows.UI.Core.CoreWindow'])

/** 위에 있는 창부터. ignorePid의 창은 뺀다. */
export function listWindows(ignorePid?: number): WinInfo[] {
  if (!isWin) return []
  const found: Ptr[] = []
  const cb = koffi.register((h: Ptr) => { found.push(h); return true }, koffi.pointer(user32().proto))
  try { user32().EnumWindows(cb, 0) } finally { koffi.unregister(cb) }
  const names = new Map<number, string>()
  const out: WinInfo[] = []
  for (const h of found) {
    if (!user32().IsWindowVisible(h)) continue
    const title = titleOf(h)
    const ex = exStyle(h)
    if (!title || (ex & WS_EX_TOOLWINDOW) !== 0n || (ex & WS_EX_NOACTIVATE) !== 0n || HIDDEN_CLASS.has(classOf(h)) || cloaked(h)) continue
    const pid = pidOf(h)
    if (pid === ignorePid) continue
    if (!names.has(pid)) names.set(pid, imagePath(pid).split('\\').pop() ?? '')
    let opacity = 100
    if (ex & WS_EX_LAYERED) {
      const [c, a, fl] = [[0], [255], [0]]
      if (user32().GetLayeredWindowAttributes(h, c, a, fl) && fl[0] & 2) opacity = Math.round((a[0] / 255) * 100)
    }
    out.push({ hwnd: String(BigInt(h as bigint)), title, exe: names.get(pid)!, pid, topmost: (ex & WS_EX_TOPMOST) !== 0n, minimized: user32().IsIconic(h), opacity, rect: frame(h) })
  }
  return out
}
const hw = (s: string) => {
  const h = BigInt(s)
  if (!user32().IsWindow(h)) throw new Error('이미 닫힌 창이에요')
  return h
}
const SWP = { NOSIZE: 1, NOMOVE: 2, NOZORDER: 4, NOACTIVATE: 16 }
export function setTopmost(hwnd: string, on: boolean) {
  const h = hw(hwnd)
  if (!user32().SetWindowPos(h, on ? -1 : -2, 0, 0, 0, 0, SWP.NOMOVE | SWP.NOSIZE | SWP.NOACTIVATE)) throw new Error('이 창은 바꿀 수 없어요. 관리자 권한으로 실행된 프로그램일 수 있어요')
}
export function setOpacity(hwnd: string, percent: number) {
  const h = hw(hwnd)
  const ex = exStyle(h)
  if (percent >= 100) {
    user32().SetLayeredWindowAttributes(h, 0, 255, 2)
    user32().SetWindowLongPtrW(h, GWL_EXSTYLE, ex & ~WS_EX_LAYERED)
  } else {
    user32().SetWindowLongPtrW(h, GWL_EXSTYLE, ex | WS_EX_LAYERED)
    user32().SetLayeredWindowAttributes(h, 0, Math.round(Math.max(20, percent) * 2.55), 2)
  }
}
export function snapWindow(hwnd: string, spot: SnapSpot) {
  const h = hw(hwnd)
  const u = user32()
  if (spot === 'max') { u.ShowWindow(h, 3); return }
  if (u.IsIconic(h) || u.IsZoomed(h)) u.ShowWindow(h, 9)
  const mi = { cbSize: koffi.sizeof(T().MONITORINFO) } as { cbSize: number; rcWork: { left: number; top: number; right: number; bottom: number } }
  u.GetMonitorInfoW(u.MonitorFromWindow(h, 2), mi)
  const { left, top, right, bottom } = mi.rcWork
  const [W, H] = [right - left, bottom - top]
  const now = frame(h)
  const at: Record<Exclude<SnapSpot, 'max'>, [number, number, number, number]> = {
    left: [0, 0, 0.5, 1], right: [0.5, 0, 0.5, 1], top: [0, 0, 1, 0.5], bottom: [0, 0.5, 1, 0.5], tl: [0, 0, 0.5, 0.5], tr: [0.5, 0, 0.5, 0.5], bl: [0, 0.5, 0.5, 0.5], br: [0.5, 0.5, 0.5, 0.5],
    third1: [0, 0, 1 / 3, 1], third2: [1 / 3, 0, 1 / 3, 1], third3: [2 / 3, 0, 1 / 3, 1], twothird: [0, 0, 2 / 3, 1],
    center: [(1 - Math.min(1, now.w / W)) / 2, (1 - Math.min(1, now.h / H)) / 2, Math.min(1, now.w / W), Math.min(1, now.h / H)],
  }
  const [fx, fy, fw, fh] = at[spot]
  // 윈도우 10/11 창은 눈에 안 보이는 테두리가 있어 그만큼 넓혀야 딱 붙는다
  const o = {} as { left: number; top: number; right: number; bottom: number }
  u.GetWindowRect(h, o)
  const pad = { l: now.x - o.left, t: now.y - o.top, r: o.right - (now.x + now.w), b: o.bottom - (now.y + now.h) }
  const x = Math.round(left + fx * W)
  const y = Math.round(top + fy * H)
  const x2 = Math.round(left + (fx + fw) * W)
  const y2 = Math.round(top + (fy + fh) * H)
  u.SetWindowPos(h, 0, x - pad.l, y - pad.t, x2 - x + pad.l + pad.r, y2 - y + pad.t + pad.b, SWP.NOZORDER | SWP.NOACTIVATE)
}
export function windowAction(hwnd: string, action: 'focus' | 'minimize' | 'close') {
  const h = hw(hwnd)
  if (action === 'close') user32().PostMessageW(h, 0x10, 0, 0)
  else if (action === 'minimize') user32().ShowWindow(h, 6)
  else { if (user32().IsIconic(h)) user32().ShowWindow(h, 9); user32().SetForegroundWindow(h) }
}
export const foreground = (): string | null => {
  if (!isWin) return null
  const h = user32().GetForegroundWindow() as Ptr
  return nil(h) ? null : String(BigInt(h as bigint))
}
export const focusWindow = (hwnd: string) => { if (isWin && user32().IsWindow(BigInt(hwnd))) user32().SetForegroundWindow(BigInt(hwnd)) }
export const windowTitle = (hwnd: string) => titleOf(BigInt(hwnd))
export const isTopmost = (hwnd: string) => (exStyle(BigInt(hwnd)) & WS_EX_TOPMOST) !== 0n
export const windowPid = (hwnd: string) => pidOf(BigInt(hwnd))

// ── 입력 ────────────────────────────────────────────────────
const key = (vk: number, up: boolean) => ({ type: 1, u: { ki: { wVk: vk, wScan: 0, dwFlags: up ? 2 : 0, time: 0, dwExtraInfo: 0 } } })
const mouse = (flags: number) => ({ type: 0, u: { mi: { dx: 0, dy: 0, mouseData: 0, dwFlags: flags, time: 0, dwExtraInfo: 0 } } })
const sendInput = (list: object[]) => user32().SendInput(list.length, list, koffi.sizeof(T().INPUT))
export function pressCombo(vks: number[]) {
  if (isWin) sendInput([...vks.map((v) => key(v, false)), ...[...vks].reverse().map((v) => key(v, true))])
}
/** 단축키를 누른 채라면 Ctrl·Shift·Alt가 섞이지 않게 떼어 준 뒤 붙여넣는다 */
export function pasteKeys() {
  if (!isWin) return
  const held = [0x10, 0x12, 0x5b, 0x5c].filter((v) => user32().GetAsyncKeyState(v) < 0)
  sendInput([...held.map((v) => key(v, true)), key(0x11, false), key(0x56, false), key(0x56, true), key(0x11, true)])
}
export function click(button: 'left' | 'right', times = 1, at?: { x: number; y: number }) {
  if (!isWin) return
  if (at) user32().SetCursorPos(Math.round(at.x), Math.round(at.y))
  const [d, u] = button === 'left' ? [2, 4] : [8, 16]
  sendInput(Array.from({ length: times }, () => [mouse(d), mouse(u)]).flat())
}
export const cursorPos = () => { const p = {} as { x: number; y: number }; if (isWin) user32().GetCursorPos(p); return isWin ? { x: p.x, y: p.y } : { x: 0, y: 0 } }

const NAMED: Record<string, number> = { Space: 0x20, Enter: 0x0d, Tab: 0x09, Esc: 0x1b, Backspace: 0x08, Delete: 0x2e, Up: 0x26, Down: 0x28, Left: 0x25, Right: 0x27, Home: 0x24, End: 0x23, PageUp: 0x21, PageDown: 0x22 }
export const vkOf = (name: string): number | null =>
  NAMED[name] ?? (/^[A-Z0-9]$/.test(name) ? name.charCodeAt(0) : /^F([1-9]|1[0-2])$/.test(name) ? 0x6f + Number(name.slice(1)) : null)

export const clipboardSeq = () => (isWin ? (user32().GetClipboardSequenceNumber() as number) : -1)
export const lockScreen = () => { if (isWin) user32().LockWorkStation() }
export const suspend = () => { if (isWin) koffi.load('powrprof.dll').func('__stdcall', 'SetSuspendState', 'bool', ['bool', 'bool', 'bool'] as never)(false, false, false) }

// ── 프로세스 ─────────────────────────────────────────────────
function imagePath(pid: number): string {
  const k = kernel32()
  const h = k.OpenProcess(0x1000, false, pid) as Ptr
  if (nil(h)) return ''
  try {
    const buf = Buffer.alloc(2048)
    const n = [1024]
    return k.QueryFullProcessImageNameW(h, 0, buf, n) ? wide(buf, n[0]) : ''
  } finally { k.CloseHandle(h) }
}
export interface RawProc { pid: number; name: string; cpuMs: number; mem: number }
export function listProcesses(): RawProc[] {
  const k = kernel32()
  const snap = k.CreateToolhelp32Snapshot(2, 0) as Ptr
  const out: RawProc[] = []
  const size = koffi.sizeof(T().PROCESSENTRY32W)
  const e = { dwSize: size } as { dwSize: number; th32ProcessID: number; szExeFile: string }
  const ms = (f: { lo: number; hi: number }) => (f.hi * 2 ** 32 + f.lo) / 1e4
  try {
    for (let ok = k.Process32FirstW(snap, e); ok; e.dwSize = size, ok = k.Process32NextW(snap, e)) {
      const pid = e.th32ProcessID
      if (!pid) continue
      const p: RawProc = { pid, name: e.szExeFile, cpuMs: 0, mem: 0 }
      const h = k.OpenProcess(0x1000, false, pid) as Ptr
      if (!nil(h)) {
        const [c, x, kt, ut] = [{}, {}, {}, {}] as { lo: number; hi: number }[]
        if (k.GetProcessTimes(h, c, x, kt, ut)) p.cpuMs = ms(kt) + ms(ut)
        const m = {} as { WorkingSetSize: number }
        if (k.K32GetProcessMemoryInfo(h, m, koffi.sizeof(T().PMC))) p.mem = Number(m.WorkingSetSize)
        k.CloseHandle(h)
      }
      out.push(p)
    }
  } finally { k.CloseHandle(snap) }
  return out
}
export function killProcess(pid: number): boolean {
  const k = kernel32()
  const h = k.OpenProcess(1, false, pid) as Ptr
  if (nil(h)) return false
  try { return k.TerminateProcess(h, 1) } finally { k.CloseHandle(h) }
}

// ── 장치 ────────────────────────────────────────────────────
export function battery() {
  if (!isWin) return undefined
  const b = {} as { ac: number; flag: number; percent: number }
  if (!kernel32().GetSystemPowerStatus(b) || b.flag & 128 || b.percent > 100) return undefined
  return { percent: b.percent, charging: b.ac === 1 }
}
export function drives(): { mount: string; label: string; type: number }[] {
  const k = kernel32()
  const mask = k.GetLogicalDrives() as number
  return Array.from({ length: 26 }, (_, i) => i).filter((i) => mask & (1 << i)).map((i) => {
    const mount = `${String.fromCharCode(65 + i)}:\\`
    const type = k.GetDriveTypeW(mount) as number
    const buf = Buffer.alloc(522)
    const ok = type === 3 || type === 2 ? k.GetVolumeInformationW(mount, buf, 261, null, null, null, null, 0) : false
    const s = buf.toString('utf16le')
    return { mount, type, label: ok ? s.slice(0, s.indexOf('\0')) : '' }
  })
}
const ifTable = lazy(() => {
  const l = koffi.load('iphlpapi.dll')
  return { get: l.func('__stdcall', 'GetIfTable2', 'uint32', [koffi.out(koffi.pointer('void *'))] as never), free: l.func('__stdcall', 'FreeMibTable', 'void', ['void *'] as never) }
})
/** 켜져 있는 실제 네트워크 장치의 누적 송수신량 */
export function netBytes(): { rx: number; tx: number } {
  const p = [null] as [Ptr]
  if (ifTable().get(p) !== 0 || nil(p[0])) return { rx: 0, tx: 0 }
  try {
    const count = bytesAt(p[0], 8).readUInt32LE()
    const SIZE = 1352
    const v = bytesAt(p[0], 8 + count * SIZE)
    let rx = 0
    let tx = 0
    for (let i = 0; i < count; i++) {
      const b = 8 + i * SIZE
      const type = v.readUInt32LE(b + 1128)
      const flags = v[b + 1152]
      const up = v.readUInt32LE(b + 1156) === 1
      // 이더넷(6)·와이파이(71)·모바일(243) 중 필터 드라이버가 아닌 실제 장치만
      if (!up || ![6, 71, 243, 244].includes(type) || flags & 2 || !(flags & 1)) continue
      rx += Number(v.readBigUInt64LE(b + 1208))
      tx += Number(v.readBigUInt64LE(b + 1280))
    }
    return { rx, tx }
  } finally { ifTable().free(p[0]) }
}
export function recycleInfo() {
  const r = { cbSize: koffi.sizeof(T().RECYCLE) } as { cbSize: number; size: number; items: number }
  return shell32().SHQueryRecycleBinW(null, r) === 0 ? { size: Number(r.size), items: Number(r.items) } : { size: 0, items: 0 }
}
export const emptyRecycle = () => { shell32().SHEmptyRecycleBinW(null, null, 7) }

// ── 레지스트리 ────────────────────────────────────────────────
export const HKCU = -2147483647n
export const HKLM = -2147483646n
export type Hive = typeof HKCU | typeof HKLM
const READ = 0x20019
const WOW64_64 = 0x100
export interface RegValue { name: string; type: number; data: Buffer }
export const regText = (v: RegValue) => v.data.toString('utf16le').replace(/\0+$/, '')

function withKey<R>(hive: Hive, path: string, access: number, fn: (h: Ptr) => R): R | undefined {
  const out = [null] as [Ptr]
  if (advapi32().RegOpenKeyExW(hive, path, 0, access, out) !== 0) return undefined
  try { return fn(out[0]) } finally { advapi32().RegCloseKey(out[0]) }
}
export function regValues(hive: Hive, path: string, view = WOW64_64): RegValue[] {
  return withKey(hive, path, READ | view, (h) => {
    const list: RegValue[] = []
    for (let i = 0; ; i++) {
      const name = Buffer.alloc(32768)
      const data = Buffer.alloc(65536)
      const [nl, type, dl] = [[16383], [0], [data.length]]
      if (advapi32().RegEnumValueW(h, i, name, nl, null, type, data, dl) !== 0) return list
      list.push({ name: wide(name, nl[0]), type: type[0], data: Buffer.from(data.subarray(0, dl[0])) })
    }
  }) ?? []
}
export function regGet(hive: Hive, path: string, name: string): RegValue | undefined {
  return withKey(hive, path, READ | WOW64_64, (h) => {
    const data = Buffer.alloc(65536)
    const [type, len] = [[0], [data.length]]
    return advapi32().RegQueryValueExW(h, name, null, type, data, len) === 0 ? { name, type: type[0], data: Buffer.from(data.subarray(0, len[0])) } : undefined
  })
}
export const regString = (hive: Hive, path: string, name: string) => { const v = regGet(hive, path, name); return v && (v.type === 1 || v.type === 2) ? regText(v) : undefined }
export function regSet(path: string, name: string | null, value: string | Buffer) {
  const out = [null] as [Ptr]
  if (advapi32().RegCreateKeyExW(HKCU, path, 0, null, 0, 0x20006, null, out, null) !== 0) throw new Error('설정을 바꿀 권한이 없어요')
  const data = typeof value === 'string' ? Buffer.from(value + '\0', 'utf16le') : value
  try { if (advapi32().RegSetValueExW(out[0], name, 0, typeof value === 'string' ? 1 : 3, data, data.length) !== 0) throw new Error('설정을 바꾸지 못했어요') } finally { advapi32().RegCloseKey(out[0]) }
}
export const regDeleteTree = (path: string) => { advapi32().RegDeleteTreeW(HKCU, path) }

// ── 저장된 와이파이 ───────────────────────────────────────────
/** 이 PC에 저장된 와이파이 이름과 비밀번호. 권한이 없으면 비밀번호가 빈다. */
export function wifiProfiles(): { name: string; key?: string; auth?: string }[] {
  let l: ReturnType<typeof koffi.load>
  try { l = koffi.load('wlanapi.dll') } catch { return [] }
  const f = (name: string, args: unknown[]) => l.func('__stdcall', name, 'uint32', args as never)
  const ppv = () => koffi.out(koffi.pointer('void *'))
  const free = l.func('__stdcall', 'WlanFreeMemory', 'void', ['void *'] as never)
  const close = f('WlanCloseHandle', ['void *', 'void *'])
  const h = [null] as [Ptr]
  if (f('WlanOpenHandle', ['uint32', 'void *', koffi.out(koffi.pointer('uint32')), ppv()])(2, null, [0], h) !== 0) return []
  const text = (b: Buffer) => { const s = b.toString('utf16le'); const z = s.indexOf('\0'); return z < 0 ? s : s.slice(0, z) }
  const found = new Map<string, { name: string; key?: string; auth?: string }>()
  try {
    const list = [null] as [Ptr]
    if (f('WlanEnumInterfaces', ['void *', 'void *', ppv()])(h[0], null, list) !== 0) return []
    const n = bytesAt(list[0], 8).readUInt32LE()
    const IFACE = 16 + 512 + 4
    const table = bytesAt(list[0], 8 + n * IFACE)
    const guids = Array.from({ length: n }, (_, i) => table.subarray(8 + i * IFACE, 8 + i * IFACE + 16))
    free(list[0])
    const getProfile = f('WlanGetProfile', ['void *', 'void *', 'str16', 'void *', koffi.out(koffi.pointer('str16')), koffi.inout(koffi.pointer('uint32')), koffi.out(koffi.pointer('uint32'))])
    for (const g of guids) {
      const pl = [null] as [Ptr]
      if (f('WlanGetProfileList', ['void *', 'void *', 'void *', ppv()])(h[0], g, null, pl) !== 0) continue
      const count = bytesAt(pl[0], 8).readUInt32LE()
      const raw = bytesAt(pl[0], 8 + count * 516)
      free(pl[0])
      for (let i = 0; i < count; i++) {
        const name = text(raw.subarray(8 + i * 516, 8 + i * 516 + 512))
        const [xml, flags] = [[null] as [string | null], [4]]
        const ok = getProfile(h[0], g, name, null, xml, flags, [0]) === 0
        const tag = (t: string) => new RegExp(`<${t}>([^<]*)</${t}>`).exec(xml[0] ?? '')?.[1].replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, '&')
        found.set(name, { name, auth: ok ? tag('authentication') : undefined, key: ok && tag('protected') === 'false' ? tag('keyMaterial') : undefined })
      }
    }
  } finally { close(h[0], null) }
  return [...found.values()]
}
