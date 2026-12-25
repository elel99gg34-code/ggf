import { ArrowDown, ArrowUp, FilePlus2, History, Plus, X } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { ago, dirName, num } from '@shared/lib/format'
import { newRule, planRename, RULE_NAMES, type RenameRule, type RuleKind } from '@shared/lib/rename'
import type { FileInfo } from '@shared/types'
import { Bench, Button, confirm, cx, Dialog, Drop, Empty, IconBtn, Input, Num, Select, Tick } from '../../kit'
import { api } from '../../lib/bridge'
import { SLOW, useGuarded } from '../../lib/guard'
import { usePayload, useSaved } from '../../lib/hooks'
import { attempt, toast } from '../../lib/store'

const AT = [{ value: 'start' as const, label: '앞에' }, { value: 'end' as const, label: '뒤에' }]
const SEPS = [{ value: '_', label: '_' }, { value: '-', label: '-' }, { value: ' ', label: '한 칸' }, { value: '', label: '없음' }]
function RuleBody({ r, set }: { r: RenameRule; set: (p: Partial<RenameRule>) => void }) {
  switch (r.kind) {
    case 'replace': return <><Input autoFocus value={r.find} onChange={(e) => set({ find: e.target.value })} placeholder="찾을 말" aria-label="찾을 말" /><Input value={r.to} onChange={(e) => set({ to: e.target.value })} placeholder="바꿀 말(비우면 지워요)" aria-label="바꿀 말" /><div className="row"><Tick on={!r.matchCase} onChange={(v) => set({ matchCase: !v })} label="대소문자 무시" /><Tick on={r.regex} onChange={(regex) => set({ regex })} label="정규식" /></div></>
    case 'insert': return <><Input autoFocus value={r.text} onChange={(e) => set({ text: e.target.value })} placeholder="넣을 말" aria-label="넣을 말" /><div className="row"><Select value={r.at} aria-label="자리" onChange={(at) => set({ at })} options={[...AT, { value: 'index' as const, label: '몇 번째 글자 뒤' }]} />{r.at === 'index' && <Num className="grow" value={r.index} min={0} max={200} aria-label="몇 번째" onChange={(index) => set({ index })} />}</div></>
    case 'number': return <><div className="row"><Num className="grow" value={r.start} min={0} aria-label="시작 번호" unit="부터" onChange={(start) => set({ start })} /><Num className="grow" value={r.step} min={1} aria-label="늘어나는 수" unit="씩" onChange={(step) => set({ step })} /></div><div className="row"><Select value={r.digits} aria-label="자릿수" onChange={(digits) => set({ digits })} options={[1, 2, 3, 4, 5].map((n) => ({ value: n, label: '1'.padStart(n, '0') }))} /><Select value={r.at} aria-label="자리" onChange={(at) => set({ at })} options={[...AT, { value: 'only' as const, label: '번호만' }]} />{r.at !== 'only' && <Select value={r.sep} aria-label="사이 글자" onChange={(sep) => set({ sep })} options={SEPS} />}</div></>
    case 'date': return <><Select value={r.format} aria-label="날짜 모양" onChange={(format) => set({ format })} options={[{ value: 'YYYY-MM-DD' as const, label: '2026-12-24' }, { value: 'YYYYMMDD' as const, label: '20261224' }, { value: 'YYMMDD' as const, label: '261224' }, { value: 'YYYY-MM-DD_HHmm' as const, label: '2026-12-24_1530' }]} /><div className="row"><Select value={r.at} aria-label="자리" onChange={(at) => set({ at })} options={AT} /><Select value={r.sep} aria-label="사이 글자" onChange={(sep) => set({ sep })} options={SEPS} /></div><small className="muted">파일을 마지막으로 고친 날짜예요</small></>
    case 'case': return <Select value={r.mode} aria-label="바꿀 모양" onChange={(mode) => set({ mode })} options={[{ value: 'lower' as const, label: '소문자로' }, { value: 'upper' as const, label: '대문자로' }, { value: 'title' as const, label: '첫 글자만 대문자로' }]} />
    case 'remove': return <Select value={r.what} aria-label="지울 것" onChange={(what) => set({ what })} options={[{ value: 'copy' as const, label: "'- 복사본', '(1)' 꼬리" }, { value: 'brackets' as const, label: '괄호와 그 안의 글' }, { value: 'digits' as const, label: '숫자' }, { value: 'special' as const, label: '특수 문자' }, { value: 'spaces' as const, label: '공백' }]} />
    case 'cut': return <div className="row"><Select value={r.from} aria-label="자를 쪽" onChange={(from) => set({ from })} options={[{ value: 'start' as const, label: '앞에서' }, { value: 'end' as const, label: '뒤에서' }]} /><Num className="grow" buttons value={r.count} min={0} max={200} unit="글자" aria-label="글자 수" onChange={(count) => set({ count })} /></div>
    case 'ext': return <Input autoFocus value={r.to} onChange={(e) => set({ to: e.target.value })} placeholder="jpg" aria-label="새 확장자" />
    case 'nfc': return <small className="muted">맥에서 온 파일의 'ㅎㅏㄴㄱㅡㄹ'처럼 풀린 이름을 붙여요</small>
  }
}
export default function Rename() {
  const [files, setFiles] = useState<FileInfo[]>([])
  const [rules, setRules] = useSaved<RenameRule[]>('rename.rules', [])
  const [sort, setSort] = useState<'name' | 'date' | 'added'>('name')
  const [busy, setBusy] = useState(false)
  const [past, setPast] = useState<{ id: string; at: number; label: string; count: number }[] | null>(null)
  const [undoable, setUndoable] = useState(0)
  const add = (paths: string[]) => attempt(async () => { const got = await api.files.expand(paths); setFiles((l) => [...l, ...got.filter((g) => !l.some((x) => x.path === g.path))]) })
  usePayload((p) => { if (p.paths) void add(p.paths) })
  useEffect(() => { void api.files.undoList().then((l) => setUndoable(l.length)) }, [files])
  const sorted = useMemo(() => (sort === 'added' ? files : [...files].sort((a, b) => (sort === 'date' ? a.mtime - b.mtime : a.name.localeCompare(b.name, 'ko', { numeric: true })))), [files, sort])
  // 정규식 규칙이 있을 때만 따로 띄운 스레드에서 셈한다
  const risky = rules.some((r) => r.kind === 'replace' && r.regex && r.find)
  const guarded = useGuarded('rename', risky ? { files: sorted, rules } : null, [risky && sorted, risky && rules])
  const plan = useMemo(() => (risky ? (guarded.value ?? planRename(sorted, [])) : planRename(sorted, rules)), [risky, guarded.value, sorted, rules])
  const changed = plan.filter((p) => p.changed)
  const bad = plan.filter((p) => p.problem && (p.changed || p.problem === '같은 이름이 생겨요'))
  const go = () => attempt(async () => {
    setBusy(true)
    try {
      const r = await api.files.rename(changed.map((p) => [p.path, p.to]))
      const failed = new Set(r.failed.map((f) => f.path))
      const next = await api.files.info(plan.map((p) => (p.changed && !failed.has(p.path) ? p.path.slice(0, -p.from.length) + p.to : p.path)))
      setFiles(next)
      const last = (await api.files.undoList())[0]
      if (r.failed.length) toast(`${num(r.done)}개를 바꿨고, ${num(r.failed.length)}개는 못 바꿨어요. ${r.failed[0].error}`, 'bad')
      else toast(`${num(r.done)}개 이름을 바꿨어요`, 'ok', last && { label: '되돌리기', run: () => void undo(last.id) })
    } finally { setBusy(false) }
  })
  const undo = (id: string) => attempt(async () => { const r = await api.files.undo(id); toast(r.failed.length ? `${num(r.done)}개를 되돌렸고, ${num(r.failed.length)}개는 못 되돌렸어요` : `${num(r.done)}개를 되돌렸어요`, r.failed.length ? 'bad' : 'ok'); setPast(null); setUndoable((await api.files.undoList()).length); setFiles([]) })
  const set = (i: number, p: Partial<RenameRule>) => setRules(rules.map((r, j) => (j === i ? ({ ...r, ...p } as RenameRule) : r)))
  const move = (i: number, d: number) => { const l = [...rules]; [l[i], l[i + d]] = [l[i + d], l[i]]; setRules(l) }
  return (
    <Bench side={<>
      {rules.map((r, i) => <section key={r.id} className="rule"><header><b>{i + 1}. {RULE_NAMES[r.kind]}</b><span className="row"><IconBtn icon={ArrowUp} size={14} label="위로" disabled={!i} onClick={() => move(i, -1)} /><IconBtn icon={ArrowDown} size={14} label="아래로" disabled={i === rules.length - 1} onClick={() => move(i, 1)} /><IconBtn icon={X} size={14} label="규칙 빼기" onClick={() => setRules(rules.filter((_, j) => j !== i))} /></span></header><RuleBody r={r} set={(p) => set(i, p)} /></section>)}
      <section><h4 className="sideh">{rules.length ? '규칙 더 쌓기' : '어떻게 바꿀까요?'}</h4><div className="row wrap">{(Object.keys(RULE_NAMES) as RuleKind[]).map((k) => <button type="button" key={k} className="chip" onClick={() => setRules([...rules, newRule(k)])}><Plus size={13} />{RULE_NAMES[k]}</button>)}</div></section>
    </>} foot={<>{risky && guarded.slow && <p className="bad small">{SLOW}</p>}{bad.length > 0 && <p className="bad small">{num(bad.length)}개에 문제가 있어요: {bad[0].problem}</p>}<Button kind="primary" wide busy={busy} disabled={!changed.length || !!bad.length || (risky && guarded.busy)} onClick={() => void go()}>{changed.length ? `${num(changed.length)}개 이름 바꾸기` : '바뀔 이름이 없어요'}</Button>{undoable > 0 && <Button wide kind="ghost" icon={History} onClick={() => void api.files.undoList().then(setPast)}>지난 작업 되돌리기</Button>}</>}>
      {!files.length ? <Drop onPaths={(p) => void add(p)} title="이름을 바꿀 파일을 놓으세요" hint="누르면 고를 수 있어요. 폴더를 놓으면 그 안의 파일을 담아요" />
        : <><div className="row between"><div className="row"><Button small icon={FilePlus2} onClick={() => void attempt(async () => { const p = await api.files.pick({ multi: true }); if (p.length) await add(p) })}>더 담기</Button><Select value={sort} aria-label="차례" onChange={setSort} options={[{ value: 'name', label: '이름순' }, { value: 'date', label: '날짜순' }, { value: 'added', label: '담은 순서' }]} /></div><div className="row"><span className="muted small tnum">{num(files.length)}개</span><Button small kind="ghost" onClick={() => setFiles([])}>비우기</Button></div></div>
          <div className="list fill" onDragOver={(e) => e.preventDefault()}><table className="rename"><thead><tr><th>지금 이름</th><th>새 이름</th><th /></tr></thead><tbody>{plan.slice(0, 1500).map((p) => <tr key={p.path} className={cx(p.changed && 'chg')}><td className="clip" title={`${dirName(p.path)}\n${p.from}`}>{p.from}</td><td className="clip" title={p.to}>{p.to}{p.problem && p.changed && <span className="tag no">{p.problem}</span>}</td><td className="r"><IconBtn icon={X} size={14} label="목록에서 빼기" onClick={() => setFiles((l) => l.filter((x) => x.path !== p.path))} /></td></tr>)}</tbody></table>{plan.length > 1500 && <p className="pad muted small">미리보기는 1,500개까지 보여요. 바꾸기는 {num(plan.length)}개 모두에 적용돼요.</p>}</div></>}
      <Dialog open={!!past} onClose={() => setPast(null)} title="지난 작업 되돌리기" width={460}>{past?.length ? <ul className="list">{past.map((u) => <li key={u.id} className="filerow"><div className="filerow-main"><span>{u.label}</span><small>{ago(u.at)}</small></div><Button small onClick={() => void confirm(`${u.label}를 되돌릴까요?`, { body: '파일이 원래 이름과 자리로 돌아가요.', ok: '되돌리기' }).then((ok) => { if (ok) void undo(u.id) })}>되돌리기</Button></li>)}</ul> : <Empty title="되돌릴 작업이 없어요" />}</Dialog>
    </Bench>
  )
}
