import { app, dialog, Notification, powerMonitor, powerSaveBlocker, screen } from 'electron'
import { execFile } from 'node:child_process'
import { readdir, readFile, statfs } from 'node:fs/promises'
import { arch, cpus, freemem, hostname, networkInterfaces, release, totalmem, uptime, version } from 'node:os'
import { basename, join } from 'node:path'
import { promisify } from 'node:util'
import type { ClickerConfig, ClickerState, DriveInfo, PowerAction, PowerState, ProcInfo, SnapSpot, StartupItem, SystemSnap } from '@shared/types'
import * as w from '../native/win32'
import { broadcast, UserError } from '../rpc'

const isWin = process.platform === 'win32'
const exec = promisify(execFile)

// ── 상태 ────────────────────────────────────────────────────
let lastCpu = cpus()
let lastNet = { rx: 0, tx: 0, at: 0 }
let lastProc = new Map<number, number>()
let lastProcAt = 0

async function net() {
  if (isWin) return w.netBytes()
  const rows = (await readFile('/proc/net/dev', 'utf8').catch(() => '')).split('\n').slice(2)
  return rows.map((l) => l.trim().split(/[\s:]+/)).filter((c) => c[0] && c[0] !== 'lo').reduce((s, c) => ({ rx: s.rx + Number(c[1]), tx: s.tx + Number(c[9]) }), { rx: 0, tx: 0 })
}
async function rawProcs(): Promise<w.RawProc[]> {
  if (isWin) return w.listProcesses()
  const out: w.RawProc[] = []
  for (const pid of (await readdir('/proc')).filter((d) => /^\d+$/.test(d))) {
    const s = await readFile(`/proc/${pid}/stat`, 'utf8').catch(() => '')
    const m = /\((.*)\) (.*)/.exec(s)
    if (!m) continue
    const f = m[2].split(' ')
    out.push({ pid: Number(pid), name: m[1], cpuMs: (Number(f[11]) + Number(f[12])) * 10, mem: Number(f[21]) * 4096 })
  }
  return out
}

// ── 전원 ────────────────────────────────────────────────────
let blocker = -1
let awakeTimer: NodeJS.Timeout | undefined
let planTimer: NodeJS.Timeout | undefined
let warnTimer: NodeJS.Timeout | undefined
const power: PowerState = { awake: false, awakeUntil: null, plan: null }
const ACTION: Record<PowerAction, string> = { shutdown: '종료', restart: '다시 시작', sleep: '절전', lock: '잠금' }
const pushPower = () => { broadcast('power', power); onPowerChange?.() }
export let onPowerChange: (() => void) | undefined
export const setPowerListener = (f: () => void) => { onPowerChange = f }
export const powerState = () => power

async function runPower(a: PowerAction) {
  power.plan = null
  pushPower()
  if (process.env.TTUK_TEST) return console.log(`[시험] 전원 동작: ${a}`)
  if (!isWin) return
  if (a === 'lock') w.lockScreen()
  else if (a === 'sleep') w.suspend()
  else await exec('shutdown', [a === 'shutdown' ? '/s' : '/r', '/t', '0'])
}

// ── 자동 클릭 ─────────────────────────────────────────────────
let clicker: ClickerState = { running: false, done: 0, config: null }
let clickTimer: NodeJS.Timeout | undefined
let picking: NodeJS.Timeout | undefined
export const clickerState = () => clicker
export function stopClicker() {
  clearTimeout(clickTimer)
  if (!clicker.running) return
  clicker = { ...clicker, running: false }
  broadcast('clicker', clicker)
}
export function startClicker(c: ClickerConfig) {
  clearTimeout(clickTimer)
  const vk = c.action === 'key' ? w.vkOf(c.key) : null
  if (c.action === 'key' && vk === null) throw new UserError('누를 키를 골라 주세요')
  clicker = { running: true, done: 0, config: c }
  broadcast('clicker', clicker)
  let lastPush = 0
  const step = () => {
    if (!clicker.running) return
    const at = c.points.length ? c.points[clicker.done % c.points.length] : undefined
    if (c.action === 'key') w.pressCombo([vk!])
    else w.click(c.action === 'right' ? 'right' : 'left', c.action === 'double' ? 2 : 1, at)
    clicker.done++
    if (c.count && clicker.done >= c.count) return stopClicker()
    if (Date.now() - lastPush > 200) { lastPush = Date.now(); broadcast('clicker', clicker) }
    const wait = Math.max(10, c.interval + (c.jitter ? (Math.random() * 2 - 1) * c.jitter : 0))
    clickTimer = setTimeout(step, wait)
  }
  clickTimer = setTimeout(step, Math.max(300, c.interval))
}
export const toggleClicker = () => { if (clicker.running) stopClicker(); else if (clicker.config) startClicker(clicker.config) }

// ── 시작 프로그램 ──────────────────────────────────────────────
const RUN = 'Software\\Microsoft\\Windows\\CurrentVersion\\Run'
const RUN32 = 'Software\\WOW6432Node\\Microsoft\\Windows\\CurrentVersion\\Run'
const APPROVED = 'Software\\Microsoft\\Windows\\CurrentVersion\\Explorer\\StartupApproved\\'
const isOn = (vals: w.RegValue[], name: string) => { const v = vals.find((x) => x.name === name); return !v || (v.data[0] & 1) === 0 }

const MENU_KEYS = ['Software\\Classes\\*\\shell\\Ttukttak', 'Software\\Classes\\Directory\\shell\\Ttukttak']

export const system = {
  async snap(): Promise<SystemSnap> {
    const now = cpus()
    const cores = now.map((c, i) => {
      const p = lastCpu[i]?.times ?? c.times
      const sum = (t: typeof c.times) => t.user + t.nice + t.sys + t.idle + t.irq
      const total = sum(c.times) - sum(p)
      return total > 0 ? Math.max(0, Math.min(1, 1 - (c.times.idle - p.idle) / total)) : 0
    })
    lastCpu = now
    const n = await net()
    const at = Date.now()
    const dt = (at - lastNet.at) / 1000
    const rx = lastNet.at && dt > 0 ? Math.max(0, (n.rx - lastNet.rx) / dt) : 0
    const tx = lastNet.at && dt > 0 ? Math.max(0, (n.tx - lastNet.tx) / dt) : 0
    lastNet = { ...n, at }
    return { at, cpu: cores.reduce((a, b) => a + b, 0) / (cores.length || 1), cores, memTotal: totalmem(), memFree: freemem(), rx, tx, uptime: uptime(), battery: w.battery() }
  },
  /** 같은 이름의 프로세스는 하나로 합쳐 보여 준다 */
  async processes(): Promise<ProcInfo[]> {
    const list = await rawProcs()
    const now = Date.now()
    const dt = lastProcAt ? now - lastProcAt : 0
    const n = cpus().length || 1
    const map = new Map<string, ProcInfo & { count: number }>()
    const next = new Map<number, number>()
    for (const p of list) {
      next.set(p.pid, p.cpuMs)
      const before = lastProc.get(p.pid)
      const cpu = dt && before !== undefined ? Math.max(0, (p.cpuMs - before) / dt / n) : 0
      const g = map.get(p.name) ?? { pid: p.pid, name: p.name, cpu: 0, mem: 0, count: 0 }
      g.cpu += cpu
      g.mem += p.mem
      g.count++
      map.set(p.name, g)
    }
    lastProc = next
    lastProcAt = now
    return [...map.values()].sort((a, b) => b.mem - a.mem)
  },
  async kill(name: string) {
    const CORE = /^(system|registry|smss|csrss|wininit|winlogon|services|lsass|svchost|dwm|fontdrvhost|memory compression|secure system|systemd|init)(\.exe)?$/i
    if (CORE.test(name)) throw new UserError('윈도우가 돌아가는 데 꼭 필요한 프로그램이라 끌 수 없어요')
    if (name.toLowerCase() === basename(process.execPath).toLowerCase()) throw new UserError('뚝딱 자신은 여기서 끌 수 없어요')
    const mine = (await rawProcs()).filter((p) => p.name === name)
    const killed = mine.filter((p) => { try { return isWin ? w.killProcess(p.pid) : process.kill(p.pid) } catch { return false } }).length
    if (mine.length && !killed) throw new UserError('관리자 권한으로 실행된 프로그램이라 끌 수 없어요')
    return killed
  },
  async drives(): Promise<DriveInfo[]> {
    const list = isWin ? w.drives().filter((d) => d.type === 3 || d.type === 2 || d.type === 4) : [{ mount: '/', label: '' }]
    const out = await Promise.all(list.map(async (d) => {
      const s = await statfs(d.mount).catch(() => null)
      return s && s.blocks ? { mount: d.mount, label: d.label, total: s.blocks * s.bsize, free: s.bavail * s.bsize } : null
    }))
    return out.filter((x): x is DriveInfo => !!x)
  },
  async specs(): Promise<[string, string][]> {
    const rows: [string, string][] = []
    const add = (k: string, v?: string | false | null) => { if (v && v.trim()) rows.push([k, v.trim().replace(/\s+/g, ' ')]) }
    const c = cpus()
    const NT = 'SOFTWARE\\Microsoft\\Windows NT\\CurrentVersion'
    const BIOS = 'HARDWARE\\DESCRIPTION\\System\\BIOS'
    if (isWin) {
      const build = Number(w.regString(w.HKLM, NT, 'CurrentBuild') ?? 0)
      const name = w.regString(w.HKLM, NT, 'ProductName') ?? version()
      // 윈도우 11도 레지스트리에는 Windows 10으로 적혀 있다
      add('운영체제', `${build >= 22000 ? name.replace('Windows 10', 'Windows 11') : name} ${w.regString(w.HKLM, NT, 'DisplayVersion') ?? ''} (빌드 ${build}, ${arch()})`)
      const maker = [w.regString(w.HKLM, BIOS, 'SystemManufacturer'), w.regString(w.HKLM, BIOS, 'SystemProductName')].filter((x) => x && !/to be filled|system (manufacturer|product)|default string/i.test(x)).join(' ')
      add('제품', maker)
      add('메인보드', [w.regString(w.HKLM, BIOS, 'BaseBoardManufacturer'), w.regString(w.HKLM, BIOS, 'BaseBoardProduct')].filter(Boolean).join(' '))
    } else add('운영체제', `${version()} (${release()}, ${arch()})`)
    add('프로세서', c[0] && `${c[0].model.replace(/\((R|TM)\)/gi, '')} (${c.length}스레드)`)
    add('메모리', `${Math.round(totalmem() / 1024 ** 3)} GB`)
    if (isWin) {
      const CLASS = 'SYSTEM\\CurrentControlSet\\Control\\Class\\{4d36e968-e325-11ce-bfc1-08002be10318}\\'
      const gpus = new Map<string, number>()
      for (let i = 0; i < 12; i++) {
        const key = CLASS + String(i).padStart(4, '0')
        const n = w.regString(w.HKLM, key, 'DriverDesc')
        if (!n || /basic (display|render)|remote|virtual|mirage/i.test(n)) continue
        const m = w.regGet(w.HKLM, key, 'HardwareInformation.qwMemorySize')
        gpus.set(n, Math.max(gpus.get(n) ?? 0, m && m.data.length >= 8 ? Number(m.data.readBigUInt64LE()) : 0))
      }
      ;[...gpus].forEach(([n, m], i) => add(gpus.size > 1 ? `그래픽 ${i + 1}` : '그래픽', n + (m > 5e8 ? ` ${Math.round(m / 1024 ** 3)} GB` : '')))
    } else {
      const g = (await app.getGPUInfo('basic').catch(() => null)) as { gpuDevice?: { vendorString?: string; deviceString?: string }[] } | null
      add('그래픽', g?.gpuDevice?.map((x) => x.deviceString || x.vendorString).filter(Boolean).join(', '))
    }
    for (const d of await system.drives()) add(`디스크 ${d.mount.replace('\\', '')}`, `${d.label ? d.label + ' ' : ''}${Math.round(d.total / 1e9)} GB (남은 공간 ${Math.round(d.free / 1e9)} GB)`)
    screen.getAllDisplays().forEach((d, i, a) => add(a.length > 1 ? `모니터 ${i + 1}` : '모니터', `${d.label ? d.label + ' ' : ''}${Math.round(d.size.width * d.scaleFactor)}×${Math.round(d.size.height * d.scaleFactor)} ${Math.round(d.displayFrequency)}Hz, 배율 ${Math.round(d.scaleFactor * 100)}%`))
    const b = w.battery()
    if (b) add('배터리', `${b.percent}%${b.charging ? ' (충전 중)' : ''}`)
    add('컴퓨터 이름', hostname())
    return rows
  },

  powerState: () => power,
  setAwake(on: boolean, minutes?: number) {
    clearTimeout(awakeTimer)
    if (powerSaveBlocker.isStarted(blocker)) powerSaveBlocker.stop(blocker)
    power.awake = on
    power.awakeUntil = on && minutes ? Date.now() + minutes * 60000 : null
    if (on) {
      blocker = powerSaveBlocker.start('prevent-display-sleep')
      if (minutes) awakeTimer = setTimeout(() => system.setAwake(false), minutes * 60000)
    }
    pushPower()
    return power
  },
  planPower(plan: { action: PowerAction; at: number } | null) {
    clearTimeout(planTimer)
    clearTimeout(warnTimer)
    if (plan && (plan.at <= Date.now() || plan.at > Date.now() + 86400000)) throw new UserError('지금부터 24시간 안의 시각을 골라 주세요')
    power.plan = plan
    if (plan) {
      const left = plan.at - Date.now()
      planTimer = setTimeout(() => void runPower(plan.action), left)
      if (left > 70000) warnTimer = setTimeout(() => {
        const n = new Notification({ title: `1분 뒤 ${ACTION[plan.action]}`, body: '취소하려면 이 알림을 누르세요. 작업 중인 파일을 저장해 두세요.' })
        n.on('click', () => { system.planPower(null) })
        n.show()
      }, left - 60000)
    }
    pushPower()
    return power
  },

  windows: () => w.listWindows(process.pid),
  setTopmost: (hwnd: string, on: boolean) => w.setTopmost(hwnd, on),
  setOpacity: (hwnd: string, v: number) => w.setOpacity(hwnd, v),
  snapWindow: (hwnd: string, spot: SnapSpot) => w.snapWindow(hwnd, spot),
  windowAction: (hwnd: string, a: 'focus' | 'minimize' | 'close') => w.windowAction(hwnd, a),

  clicker: () => clicker,
  clickerConfig: (c: ClickerConfig) => { if (!clicker.running) clicker = { running: false, done: 0, config: c } },
  clickerStart: (c: ClickerConfig) => startClicker(c),
  clickerStop: () => stopClicker(),
  /** 3초 뒤 마우스가 있는 자리를 기억한다 */
  pickPoint() {
    clearTimeout(picking)
    return new Promise<{ x: number; y: number }>((r) => (picking = setTimeout(() => r(w.cursorPos()), 3000)))
  },

  async startup(): Promise<StartupItem[]> {
    if (!isWin) return []
    const out: StartupItem[] = []
    const from = (hive: w.Hive, path: string, sub: string, scope: StartupItem['scope']) => {
      const ok = w.regValues(hive, APPROVED + sub)
      for (const v of w.regValues(hive, path)) if (v.name && (v.type === 1 || v.type === 2)) out.push({ id: `${scope}|${sub}|${v.name}`, name: v.name, command: w.regText(v), scope, enabled: isOn(ok, v.name), editable: scope === 'user' })
    }
    from(w.HKCU, RUN, 'Run', 'user')
    from(w.HKLM, RUN, 'Run', 'machine')
    from(w.HKLM, RUN32, 'Run32', 'machine')
    const dir = join(app.getPath('appData'), 'Microsoft', 'Windows', 'Start Menu', 'Programs', 'Startup')
    const ok = w.regValues(w.HKCU, APPROVED + 'StartupFolder')
    for (const f of await readdir(dir).catch(() => [])) if (f.toLowerCase() !== 'desktop.ini') out.push({ id: `folder|StartupFolder|${f}`, name: f.replace(/\.lnk$/i, ''), command: join(dir, f), scope: 'folder', enabled: isOn(ok, f), editable: true })
    return out
  },
  /** 작업 관리자와 똑같은 자리에 켬/끔을 적는다. 등록 자체는 지우지 않는다. */
  setStartup(id: string, on: boolean) {
    const [scope, sub, ...rest] = id.split('|')
    if (scope === 'machine' || !['Run', 'StartupFolder'].includes(sub)) throw new UserError('모든 사용자용 항목은 작업 관리자에서 바꿔 주세요')
    const data = Buffer.alloc(12)
    data[0] = on ? 2 : 3
    if (!on) data.writeBigUInt64LE(BigInt(Date.now() + 11644473600000) * 10000n, 4)
    w.regSet(APPROVED + sub, rest.join('|'), data)
  },
  contextMenu: () => isWin && w.regGet(w.HKCU, MENU_KEYS[0], '') !== undefined,
  setContextMenu(on: boolean) {
    if (!isWin) return false
    for (const k of MENU_KEYS) {
      if (!on) { w.regDeleteTree(k); continue }
      w.regSet(k, null, '뚝딱으로 열기')
      w.regSet(k, 'Icon', process.execPath)
      w.regSet(`${k}\\command`, null, `"${process.execPath}" "%1"`)
    }
    return on
  },
  interfaces: () => Object.entries(networkInterfaces()).flatMap(([name, l]) => (l ?? []).filter((a) => !a.internal).map((a) => ({ name, address: a.address, family: a.family, mac: a.mac, netmask: a.netmask }))),
  wifi: () => (isWin ? w.wifiProfiles() : []),
}

export function watchPower() {
  powerMonitor.on('resume', () => {
    // 자는 동안 지나간 예약은 실행하지 않는다
    if (power.plan && power.plan.at < Date.now()) system.planPower(null)
  })
}
export async function confirmBox(message: string, detail: string, ok: string) {
  return (await dialog.showMessageBox({ type: 'question', message, detail, buttons: [ok, '취소'], cancelId: 1, defaultId: 1, noLink: true })).response === 0
}
