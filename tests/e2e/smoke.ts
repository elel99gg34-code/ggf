import { expect, test } from '@playwright/test'
import { join } from 'node:path'
import { TOOLS } from '../../src/shared/tools'
import { call, launch, open, shots, skipWelcome, type Run } from './app'

/** 도구 화면을 하나씩 열어 오류와 잘림이 없는지 본다. 셋으로 나눠 동시에 돌린다. */
export function smoke(part: number, theme: 'light' | 'dark') {
  let r: Run
  test.beforeAll(async () => { r = await launch(); await skipWelcome(r); await call(r, 'app.set', { theme }) })
  test.afterAll(() => r?.close())
  for (const t of TOOLS.filter((_, i) => i % 3 === part)) test(`${t.name} 화면이 열린다`, async () => {
    r.errors.length = 0
    const v = await open(r, t.id)
    await r.page.waitForTimeout(250)
    await r.page.screenshot({ path: join(shots, `${theme}-${t.id}.png`) })
    const over = await v.locator('.view-body').evaluate((b) => b.scrollWidth - b.clientWidth)
    expect(over, '옆으로 넘친 픽셀').toBeLessThanOrEqual(1)
    expect(r.errors).toEqual([])
  })
}
