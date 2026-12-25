import { clock } from '@shared/lib/format'
import { api, on } from '../lib/bridge'
import '../base.css'
import './recbar.css'

const root = document.getElementById('root')!
root.innerHTML = '<div class="bar"><i></i><output>00:00</output><button id="pause">멈춤</button><button id="stop">끝내기</button></div>'
const $ = <T extends HTMLElement>(q: string) => root.querySelector<T>(q)!
let state: 'recording' | 'paused' | 'saving' = 'recording'
on('rec-state', (s) => {
  state = s.state
  root.dataset.state = s.state
  $('output').textContent = s.state === 'saving' ? '저장하는 중' : clock(s.ms)
  $('#pause').textContent = s.state === 'paused' ? '이어서' : '멈춤'
})
$('#pause').addEventListener('click', () => void api.capture.recCommand(state === 'paused' ? 'resume' : 'pause'))
$('#stop').addEventListener('click', () => void api.capture.recCommand('stop'))
