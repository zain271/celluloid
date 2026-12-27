import { expect, test } from '@playwright/test'

const ready = 'Spring Boot is connected to PostgreSQL.'

test('the built preview reaches PostgreSQL through the API', async ({ page }) => {
  const response = page.waitForResponse('**/actuator/health/readiness')
  await page.goto('/')
  await expect(page.getByRole('heading', { name: 'CEL-18 failure drill' })).toBeVisible()
  const health = await response
  expect(health.status()).toBe(200)
  expect(await health.json()).toEqual({ status: 'UP' })
  await expect(page.getByRole('status')).toHaveText(ready)

  const grain = page.getByRole('button', { name: 'Film grain' })
  await expect(grain).toHaveAttribute('aria-pressed', 'true')
  await grain.click()
  await expect(grain).toHaveAttribute('aria-pressed', 'false')
})

test('a mobile viewer can retry after an unavailable database', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  const endpoint = '**/actuator/health/readiness'
  // Only the initial readiness request is simulated. The retry reaches Spring Boot.
  await page.route(endpoint, route => route.fulfill({ status: 503, json: { status: 'DOWN' } }))
  await page.goto('/')
  const status = page.getByRole('status')
  await expect(status).toContainText('The API is running but not ready.')
  await page.unroute(endpoint)
  await page.getByRole('button', { name: 'Check again' }).click()
  await expect(status).toHaveText(ready)
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)
})
