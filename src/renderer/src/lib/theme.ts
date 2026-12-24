import type { Settings } from '@shared/types'
const dark = matchMedia('(prefers-color-scheme: dark)')
let mode: Settings['theme'] = 'system'
const paint = () => { document.documentElement.dataset.theme = mode === 'system' ? (dark.matches ? 'dark' : 'light') : mode }
dark.addEventListener('change', paint)
export const applyTheme = (m: Settings['theme']) => { mode = m; paint() }
paint()
