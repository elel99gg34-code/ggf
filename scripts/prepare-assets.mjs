// 글자 인식 엔진과 언어 데이터처럼 덩치 큰 파일을 화면 쪽 public 폴더로 옮긴다.
import { cp, mkdir, readdir, readFile, rm, stat, writeFile } from 'node:fs/promises'
import { join } from 'node:path'

const root = join(import.meta.dirname, '..')
const nm = join(root, 'node_modules')
const ocr = join(root, 'src/renderer/public/ocr')
const copy = async (from, to) => {
  const [a, b] = await Promise.all([stat(from), stat(to).catch(() => null)])
  if (!b || a.size !== b.size) await cp(from, to)
}
await mkdir(ocr, { recursive: true })
await Promise.all([
  copy(join(nm, 'tesseract.js/dist/worker.min.js'), join(ocr, 'worker.min.js')),
  ...['tesseract-core-simd-lstm.wasm.js', 'tesseract-core-lstm.wasm.js', 'tesseract-core-relaxedsimd-lstm.wasm.js'].map((f) => copy(join(nm, 'tesseract.js-core', f), join(ocr, f))),
  ...['kor', 'eng'].map((l) => copy(join(nm, `@tesseract.js-data/${l}/4.0.0_best_int/${l}.traineddata.gz`), join(ocr, `${l}.traineddata.gz`))),
])

// PDF 한글 글꼴 표(CMap)와 기본 글꼴
const pdf = join(root, 'src/renderer/public/pdf')
await rm(pdf, { recursive: true, force: true })
await mkdir(pdf, { recursive: true })
for (const d of ['cmaps', 'standard_fonts', 'wasm']) await cp(join(nm, 'pdfjs-dist', d), join(pdf, d), { recursive: true })

// 함께 배포하는 오픈소스 고지
const deps = ['electron', 'react', 'react-dom', 'zustand', 'lucide-react', 'koffi', 'pdf-lib', 'pdfjs-dist', 'tesseract.js', 'tesseract.js-core', 'qrcode', 'jsqr', 'heic-to', '@jsquash/jpeg', '@jsquash/webp', '@jsquash/avif', '@jsquash/oxipng', 'pretendard', '@fontsource/do-hyeon', 'd2coding', 'marked', 'dompurify', 'js-yaml', '@tesseract.js-data/kor', '@tesseract.js-data/eng']
const parts = [`뚝딱에 들어 있는 오픈소스

FFmpeg (GPL v3): 영상과 소리 변환에 별도 실행 파일로 함께 배포합니다.
  소스: https://ffmpeg.org/download.html · https://github.com/eugeneware/ffmpeg-static (b6.1.1)
  라이선스: https://www.gnu.org/licenses/gpl-3.0.html

heic-to는 libheif와 libde265(LGPL v3)를 포함합니다.
  소스: https://github.com/hoppergee/heic-to · https://github.com/strukturag/libheif`]
for (const d of deps) {
  const p = JSON.parse(await readFile(join(nm, d, 'package.json'), 'utf8'))
  const file = (await readdir(join(nm, d))).find((f) => /^licen[cs]e/i.test(f))
  const text = file ? (await readFile(join(nm, d, file), 'utf8')).trim() : ''
  parts.push(`${'─'.repeat(60)}\n${p.name} ${p.version} (${typeof p.license === 'string' ? p.license : (p.license?.type ?? '')})\n${text.length > 12000 ? text.slice(0, 12000) + '\n…' : text}`)
}
await writeFile(join(root, 'build/THIRD-PARTY.txt'), parts.join('\n\n') + '\n')
console.log('에셋 준비 완료')
