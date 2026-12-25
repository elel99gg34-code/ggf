import { api, on } from '../lib/bridge'
import '../base.css'
import './pin.css'

const root = document.getElementById('root')!
root.innerHTML = '<img alt="고정한 그림" draggable="false"><button title="닫기 (Esc)" aria-label="닫기">✕</button>'
const img = root.querySelector('img')!
let png: Uint8Array | null = null
on('pin', (p) => { png = p.png; img.src = URL.createObjectURL(new Blob([p.png as BlobPart], { type: 'image/png' })) })
let faint = 1
const close = () => void api.capture.closePin()
root.querySelector('button')!.addEventListener('click', close)
root.addEventListener('dblclick', close)
window.addEventListener('keydown', (e) => { if (e.key === 'Escape') close(); if (e.ctrlKey && e.code === 'KeyC' && png) void api.files.copyImage(png) })
root.addEventListener('wheel', (e) => { faint = Math.min(1, Math.max(0.2, faint - Math.sign(e.deltaY) * 0.1)); img.style.opacity = String(faint) })
