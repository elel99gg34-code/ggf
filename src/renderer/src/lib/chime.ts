/** 알림 소리. 파일 없이 그 자리에서 만든다. */
export function chime(kind: 'timer' | 'alarm') {
  const ctx = new AudioContext()
  const notes = kind === 'timer' ? [784, 988, 1175] : [880, 880, 1175, 880]
  const loops = kind === 'timer' ? 2 : 3
  for (let l = 0; l < loops; l++) notes.forEach((f, i) => {
    const at = ctx.currentTime + l * (notes.length * 0.17 + 0.35) + i * 0.17
    for (const [mul, vol] of [[1, 0.22], [2.76, 0.06]]) {
      const o = ctx.createOscillator()
      const g = ctx.createGain()
      o.frequency.value = f * mul
      g.gain.setValueAtTime(0, at)
      g.gain.linearRampToValueAtTime(vol, at + 0.008)
      g.gain.exponentialRampToValueAtTime(0.0001, at + 0.7)
      o.connect(g).connect(ctx.destination)
      o.start(at)
      o.stop(at + 0.75)
    }
  })
  setTimeout(() => void ctx.close(), 5000)
}
