// 웹 암호 API에는 MD5가 없어 직접 셈한다(RFC 1321). 오래된 체크섬을 맞춰 볼 때만 쓴다.
const K = Uint32Array.from({ length: 64 }, (_, i) => Math.floor(Math.abs(Math.sin(i + 1)) * 2 ** 32))
const S = [7, 12, 17, 22, 5, 9, 14, 20, 4, 11, 16, 23, 6, 10, 15, 21]
export function md5(data: Uint8Array): Uint8Array {
  const len = data.length
  const buf = new Uint8Array(((len + 8) >> 6) * 64 + 64)
  buf.set(data)
  buf[len] = 0x80
  const view = new DataView(buf.buffer)
  view.setUint32(buf.length - 8, (len << 3) >>> 0, true)
  view.setUint32(buf.length - 4, Math.floor(len / 2 ** 29), true)
  let [a0, b0, c0, d0] = [0x67452301, 0xefcdab89, 0x98badcfe, 0x10325476]
  for (let off = 0; off < buf.length; off += 64) {
    let [a, b, c, d] = [a0, b0, c0, d0]
    for (let i = 0; i < 64; i++) {
      const r = i >> 4
      const f = r === 0 ? (b & c) | (~b & d) : r === 1 ? (d & b) | (~d & c) : r === 2 ? b ^ c ^ d : c ^ (b | ~d)
      const g = r === 0 ? i : r === 1 ? (5 * i + 1) % 16 : r === 2 ? (3 * i + 5) % 16 : (7 * i) % 16
      const t = (a + f + K[i] + view.getUint32(off + g * 4, true)) | 0
      const s = S[r * 4 + (i % 4)]
      a = d; d = c; c = b
      b = (b + ((t << s) | (t >>> (32 - s)))) | 0
    }
    a0 = (a0 + a) | 0; b0 = (b0 + b) | 0; c0 = (c0 + c) | 0; d0 = (d0 + d) | 0
  }
  const out = new DataView(new ArrayBuffer(16))
  ;[a0, b0, c0, d0].forEach((v, i) => out.setInt32(i * 4, v, true))
  return new Uint8Array(out.buffer)
}
