import { smoke } from './smoke'
smoke(2, process.env.TTUK_THEME === 'dark' ? 'dark' : 'light')
