import { File as FileIcon } from 'lucide-react'
import { useEffect, useState } from 'react'
import { api } from '../../lib/bridge'

/** 그림 파일은 작은 미리보기, 나머지는 파일 모양 */
export function FileThumb({ path, size = 38 }: { path: string; size?: number }) {
  const [url, set] = useState('')
  const [bad, setBad] = useState(false)
  const image = /\.(png|jpe?g|webp|gif|bmp|avif|svg|ico)$/i.test(path)
  useEffect(() => { let on = true; if (image) void api.files.url(path).then((u) => on && set(u)); return () => { on = false } }, [path, image])
  return <span className="fthumb" style={{ width: size, height: size }}>{url && !bad ? <img src={url} alt="" loading="lazy" decoding="async" onError={() => setBad(true)} /> : <FileIcon size={size * 0.5} strokeWidth={1.5} />}</span>
}
