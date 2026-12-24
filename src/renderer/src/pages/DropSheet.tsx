import { File, Folder } from 'lucide-react'
import { useEffect, useState } from 'react'
import { bytes, extName } from '@shared/lib/format'
import { toolsFor } from '@shared/tools'
import type { FileInfo } from '@shared/types'
import { Dialog, ToolIcon } from '../kit'
import { api } from '../lib/bridge'
import { openTool } from '../lib/store'

export function DropSheet({ paths, onClose }: { paths: string[]; onClose: () => void }) {
  const [files, set] = useState<FileInfo[]>([])
  useEffect(() => { void api.files.info(paths).then(set) }, [paths])
  if (!files.length) return null
  // 모든 파일에 쓸 수 있는 도구만 권한다
  const lists = files.slice(0, 200).map((f) => toolsFor(extName(f.name), f.dir))
  const one = lists.reduce((a, b) => a.filter((t) => b.includes(t)))
  const isZip = files.length === 1 && extName(files[0].name) === 'zip'
  const isLocked = files.every((f) => extName(f.name) === 'ttuk')
  const label = (id: string, d?: string) => (id === 'zip' && isZip ? '압축 풀기' : id === 'lock' && isLocked ? '잠금 풀기' : d)
  const tools = isZip || isLocked ? [...one].sort((a, b) => Number(b.id === (isZip ? 'zip' : 'lock')) - Number(a.id === (isZip ? 'zip' : 'lock'))) : one
  return (
    <Dialog open onClose={onClose} title={files.length === 1 ? '이 파일로 무엇을 할까요?' : `${files.length}개로 무엇을 할까요?`} width={560}>
      <ul className="list pick-files">{files.slice(0, 30).map((f) => <li key={f.path} className="filerow">{f.dir ? <Folder size={18} /> : <File size={18} />}<div className="filerow-main"><span className="clip">{f.name}</span><small>{f.dir ? '폴더' : bytes(f.size)}</small></div></li>)}</ul>
      <ul className="pick-tools">{tools.map((t) => <li key={t.id} className="toolrow"><button type="button" onClick={() => { onClose(); openTool(t.id, { paths }) }}><span className="badge"><ToolIcon name={t.icon} size={20} /></span><strong>{label(t.id, t.dropLabel) ?? t.name}</strong><span className="d">{t.name}</span></button></li>)}</ul>
    </Dialog>
  )
}
