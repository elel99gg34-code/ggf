import { defineConfig } from '@playwright/test'
export default defineConfig({ testDir: '.', timeout: 60_000, expect: { timeout: 8_000 }, workers: Number(process.env.TTUK_WORKERS ?? 4), fullyParallel: false, use: { actionTimeout: 10_000 }, reporter: [['list']], outputDir: '../../test-results' })
