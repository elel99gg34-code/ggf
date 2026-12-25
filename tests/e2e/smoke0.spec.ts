import { smoke } from './smoke'
smoke(0, process.env.TTUK_THEME === 'dark' ? 'dark' : 'light')
