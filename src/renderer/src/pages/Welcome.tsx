import { useState } from 'react'
import type { AppInfo } from '../App'
import { Button, Dialog, Kbd, Switch } from '../kit'
import { attempt, patchSettings, useApp } from '../lib/store'

export function Welcome({ info }: { info: AppInfo }) {
  const s = useApp((x) => x.settings!)
  const [login, setLogin] = useState(true)
  const [clip, setClip] = useState(false)
  const done = (ok: boolean) => void attempt(patchSettings({ welcomed: true, ...(ok ? { launchAtLogin: login, clipboard: { ...s.clipboard, enabled: clip } } : {}) }))
  return (
    <Dialog open onClose={() => done(false)} title="뚝딱을 설치했어요" width={480} foot={<Button kind="primary" autoFocus onClick={() => done(true)}>시작하기</Button>}>
      <p>창을 닫아도 화면 오른쪽 아래 알림 영역에 남아서, 단축키로 바로 불러 쓸 수 있어요.</p>
      <ul className="stack tight"><li className="row between">실행기 열기 <Kbd keys={s.hotkeys.launcher} /></li><li className="row between">영역 캡처 <Kbd keys={s.hotkeys.capture} /></li><li className="row between">화면 글자 추출 <Kbd keys={s.hotkeys.ocr} /></li></ul>
      <Switch on={login} onChange={setLogin} label="윈도우를 켤 때 함께 시작" hint="창은 띄우지 않고 조용히 준비해요" disabled={info.platform !== 'win32'} />
      <Switch on={clip} onChange={setClip} label="클립보드 기록 켜기" hint="복사한 글과 그림을 이 PC에만 암호화해서 모아 둬요. 비밀번호 관리 앱의 내용은 담지 않아요" />
    </Dialog>
  )
}
