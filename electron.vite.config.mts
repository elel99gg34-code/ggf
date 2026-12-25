import { resolve } from 'node:path'
import { defineConfig } from 'electron-vite'
import react from '@vitejs/plugin-react'

const shared = resolve(import.meta.dirname, 'src/shared')
const page = (name: string) => resolve(import.meta.dirname, `src/renderer/${name}.html`)

export default defineConfig({
  main: {
    resolve: { alias: { '@shared': shared } },
    build: {
      externalizeDeps: true,
      rollupOptions: { input: { index: resolve(import.meta.dirname, 'src/main/index.ts') } },
    },
  },
  preload: {
    resolve: { alias: { '@shared': shared } },
    build: {
      externalizeDeps: false,
      rollupOptions: {
        input: { index: resolve(import.meta.dirname, 'src/preload/index.ts') },
        output: { format: 'cjs', entryFileNames: '[name].js' },
      },
    },
  },
  renderer: {
    root: resolve(import.meta.dirname, 'src/renderer'),
    resolve: { alias: { '@shared': shared, '@': resolve(import.meta.dirname, 'src/renderer/src') } },
    // 개발 서버용 웹소켓 허용은 배포판에서 뺀다
    plugins: [react(), { name: 'csp', apply: 'build', transformIndexHtml: (h) => h.replace(' ws://localhost:*', '') }],
    worker: { format: 'es' },
    optimizeDeps: { exclude: ['@jsquash/jpeg', '@jsquash/webp', '@jsquash/avif', '@jsquash/oxipng'] },
    build: {
      target: 'esnext',
      chunkSizeWarningLimit: 4000,
      rollupOptions: {
        input: {
          index: page('index'),
          launcher: page('launcher'),
          overlay: page('overlay'),
          sticky: page('sticky'),
          pin: page('pin'),
          recbar: page('recbar'),
        },
      },
    },
  },
})
