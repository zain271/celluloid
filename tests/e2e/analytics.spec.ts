import { test, expect } from '@playwright/test'
import { randomUUID } from 'node:crypto'
import { api, member } from './test-member'
test.use({ trace: 'off', video: 'off', screenshot: 'off' })
test.setTimeout(60000)
test('private analytics, dated edits, comparisons, film lists and map', async ({ page, request }) => {
  const endpoint = api + 'library/analytics'
  expect((await request.get(endpoint)).status()).toBe(401)
  const client = page.request
  const token = await member(client)
  const handle = (await (await client.get(api + 'session')).json()).handle
  const headers = { ...token, 'X-Expected-Handle': handle }
  expect((await client.get(endpoint, { headers: { 'X-Expected-Handle': 'different' } })).status()).toBe(401)
  await page.route('https://image.tmdb.org/**', (r) =>
    r.fulfill({
      contentType: 'image/svg+xml',
      body: '<svg xmlns="http://www.w3.org/2000/svg" width="44" height="44"><circle cx="22" cy="22" r="22"/></svg>',
    }),
  )
  await page.goto('/analytics')
  await expect(page.getByText('Your first film starts here')).toBeVisible()
  for (const watchedOn of ['2025-02-01', '2026-01-04']) {
    const result = await client.post(api + 'viewings', {
      headers: { ...headers, 'Idempotency-Key': randomUUID() },
      data: {
        tmdbId: 70002,
        watchedOn,
        aspects: { acting: 8, impact: 9 },
        note: 'hidden diary',
        format: 'IMAX',
        mood: 'Moved',
      },
    })
    expect(result.status()).toBe(201)
  }
  expect(
    (
      await client.put(api + 'library/70001/rate', {
        headers,
        data: { score: 0, note: 'hidden film', cut: 'Final cut' },
      })
    ).status(),
  ).toBe(204)
  expect((await client.put(api + 'library/72001/queue', { headers, data: {} })).status()).toBe(204)
  const snapshot = await (await client.get(endpoint, { headers })).json()
  expect(JSON.stringify(snapshot)).not.toMatch(/hidden diary|hidden film|note"/)
  expect(snapshot.films).toHaveLength(2)
  expect(snapshot.visits).toHaveLength(2)
  await page.reload()
  const click = (name: string) => page.getByRole('button', { name, exact: true }).click()
  const period = page.getByLabel('Analytics period')
  await expect(page.locator('.ra-metrics').first().locator('dd')).toHaveText(['2', '2', '4h 54m', '4.3'])
  await period.selectOption('2025')
  await expect(page.locator('.ra-metrics').first().locator('dd')).toHaveText(['1', '1', '1h 38m', '8.6'])
  await click('1 Feb 2025 · 1 viewing')
  await expect(page.getByRole('dialog')).toContainText('Last Light')
  await click('Close films')
  await period.selectOption('custom')
  await page.getByLabel('From', { exact: true }).fill('2026-01-05')
  await expect(page.getByRole('alert')).toBeVisible()
  await period.selectOption('all')
  for (const width of [1440, 360, 320]) {
    await page.setViewportSize({ width, height: 820 })
    for (const tab of ['Overview', 'Films & Genres', 'Ratings & Aspects', 'People', 'Viewing Habits']) {
      await click(tab)
      if (tab === 'Films & Genres') {
        await page.locator('.ra-atlas svg [role=button]').first().press('Enter')
        await expect(page.getByRole('dialog')).toContainText('Canada')
        await click('Close films')
      }
      if (tab === 'Ratings & Aspects') await expect(page.locator('.ra-axis').first()).toContainText('9.0')
      if (tab === 'Viewing Habits') await expect(page.locator('.ra-feelings')).toContainText('Moved')
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
    }
  }
  await click('People')
  await expect(page.locator('.ra-artist')).toHaveCount(2)
  await expect(page.locator('.ra-artist .face img')).toHaveCount(2)
  await expect(page.locator('.ra-artist [aria-label="Mira Rose"]')).toHaveAttribute(
    'href',
    '/people/8102?role=actors',
  )
  await page.locator('.ra-artist [aria-label="Jo Bell"]').click()
  await expect(page).toHaveURL(/people\/8101/)
})
