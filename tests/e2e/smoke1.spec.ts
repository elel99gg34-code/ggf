import { smoke } from './smoke'
smoke(1, process.env.TTUK_THEME === 'dark' ? 'dark' : 'light')
