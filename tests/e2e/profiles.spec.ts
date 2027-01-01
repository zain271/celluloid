import { test, expect } from '@playwright/test'
import { randomUUID } from 'node:crypto'
import { api, member } from './test-member'

test.use({ trace: 'off', video: 'off', screenshot: 'off' })
test.setTimeout(60000)

test('profiles are private, optional sharing is narrow, renames preserve ownership', async ({
  request,
  playwright,
  baseURL,
}) => {
  const url = api + 'profiles'
  expect((await request.get(url + '?query=ab')).status()).toBe(401)
  const token = await member(request)
  const handle = (await (await request.get(api + 'session')).json()).handle
  const headers = { ...token, 'X-Expected-Handle': handle }
  const me = async () => (await request.get(url + '/' + handle)).json()
  const initial = await me()
  const settings = { ...initial.settings, name: 'One viewer', bio: 'Quiet evenings' }
  const save = (data: object) =>
    request.put(url, { headers, data: { revision: 0, visible: false, settings, handle, ...data } })
  expect((await save({ settings: { ...settings, website: 'javascript:alert(1)' } })).status()).toBe(400)
  expect(
    (await save({ settings: { ...settings, avatar: 'photo' }, photo: 'data:image/jpeg;base64,AAAA' })).status(),
  ).toBe(400)
  expect(
    (await request.put(url, { headers: { ...headers, 'X-Expected-Handle': 'wrong' }, data: {} })).status(),
  ).toBe(409)
  expect((await request.put(url, { data: {} })).status()).toBe(403)
  expect((await save({})).ok()).toBeTruthy()
  expect((await save({})).status()).toBe(409)
  for (const score of [8, 9]) {
    const result = await request.post(api + 'viewings', {
      headers: { ...headers, 'Idempotency-Key': randomUUID() },
      data: { tmdbId: 70002, watchedOn: '2025-04-04', note: 'Private only', score },
    })
    expect(result.status(), await result.text()).toBe(201)
  }
  await request.put(api + 'library/70002/refresh', { headers, data: {} })
  expect((await request.put(api + 'library/70001/rate', { headers, data: { score: 7, note: 'Undated secret', format: 'Private screening' } })).status()).toBe(204)
  await request.put(api + 'library/70001/refresh', { headers, data: {} })
  expect((await me()).stats).toMatchObject({
    entries: 2, films: 2, rated: 2, minutes: 294, average: 8,
    actor: { name: 'Mira Rose', count: 2 },
  })
  const other = await playwright.request.newContext({ baseURL })
  try {
    await member(other)
    const read = async () => (await other.get(url + '/' + handle)).json()
    expect(await read()).toEqual({ handle, visible: false, owner: false })
    expect(await (await other.get(url + '?query=' + handle)).json()).toEqual([
      { handle, name: null, visible: false },
    ])
    const entries = url + '/' + handle + '/shared/diary'
    expect((await other.get(entries)).status()).toBe(404)
    expect((await save({ revision: 1, visible: true })).ok()).toBeTruthy()
    const published = await read()
    expect(published.settings.name).toBe('One viewer')
    expect(published.stats).toBeUndefined()
    expect(published.activity).toBeUndefined()
    expect((await other.get(entries)).status()).toBe(404)
    const films = url + '/' + handle + '/shared/films'
    expect((await other.get(films)).status()).toBe(404)
    settings.share.films = true
    settings.share.diary = true
    expect((await save({ revision: 2, visible: true })).ok()).toBeTruthy()
    const rows = await (await other.get(entries)).json()
    expect(rows).toHaveLength(2)
    expect(JSON.stringify(rows)).not.toContain('Private only')
    const shared = await (await other.get(films)).json()
    expect(shared).toHaveLength(2)
    expect(JSON.stringify(shared)).not.toMatch(/Undated secret|Private screening|details/)
    expect((await save({ revision: 3 })).ok()).toBeTruthy()
    expect((await other.get(entries)).status()).toBe(404)
    expect((await save({ revision: 4, handle: 'new_' + handle })).ok()).toBeTruthy()
    expect((await request.get(api + 'session')).status()).toBe(401)
    expect((await other.get(url + '/' + handle)).status()).toBe(404)
    expect((await other.get(url + '/new_' + handle)).status()).toBe(200)
  } finally {
    await other.dispose()
  }
})

test('mobile profile editor, spotlight and filmography', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await member(page.request)
  await page.goto('/films')
  await page.locator('summary').click()
  await expect(page.locator('.mast').getByRole('link', { name: 'Edit profile' })).toHaveCount(0)
  await page.getByRole('link', { name: 'My profile' }).click()
  await page.locator('.by-member a').click()
  await page.getByLabel('Display name').fill('Mira')
  await page.getByRole('button', { name: 'Artwork' }).click()
  await page.getByRole('button', { name: 'Use moon avatar' }).click()
  await page.getByLabel('Find cover').fill('Last Light')
  await page.locator('.folio-search button').first().click()
  await expect(page.getByLabel('Vertical position')).toBeVisible()
  await page.getByRole('button', { name: 'Favourites' }).click()
  for (const [key, q] of [
    ['films', 'Last Light'],
    ['directors', 'Jo Bell'],
    ['actors', 'Mira Rose'],
  ]) {
    const input = page.getByLabel('Find ' + key)
    await input.fill(q)
    await page.locator('.folio-search button').first().click()
    await expect(input).toHaveValue('')
  }
  await page.getByLabel('Why this film?').fill('The last scene.')
  await page.getByRole('button', { name: 'Save changes' }).click()
  await expect(page).toHaveURL(/\/profile$/)
  await expect(page.locator('.profile-signature h1')).toHaveText('Mira')
  await page.reload()
  await expect(page.locator('.spotlight')).toContainText('The last scene.')
  await expect(page.locator('.by-member .avatar-moon')).toBeVisible()
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBeTruthy()
  await page.locator('.artists a').first().click()
  await expect(page.getByRole('heading', { name: 'Jo Bell' })).toBeVisible()
  await expect(page.locator('.artist-page .film')).toHaveCount(2)
  await page.locator('.artist-page .film').first().click()
  await expect(page.locator('.artist-link').first()).toHaveText('Jo Bell')
})

test('upload, crop, save and remove a portrait', async ({ page }) => {
  await member(page.request)
  await page.goto('/edit-profile')
  await page.getByRole('button', { name: 'Artwork' }).click()
  const data = await page.evaluate(() => {
    const canvas = document.createElement('canvas')
    canvas.width = 540
    canvas.height = 720
    const ctx = canvas.getContext('2d')!
    ctx.fillStyle = '#c8a370'
    ctx.fillRect(0, 0, 540, 720)
    return canvas.toDataURL().split(',')[1]
  })
  await page
    .locator('input[type=file]')
    .setInputFiles({ name: 'photo.png', mimeType: 'image/png', buffer: Buffer.from(data, 'base64') })
  await page.getByRole('button', { name: 'Use photo' }).click()
  await page.getByRole('button', { name: 'Save changes' }).click()
  await expect(page).toHaveURL(/\/profile$/)
  await expect(page.locator('.by-member .portrait img')).toHaveAttribute('src', /^data:image\/jpeg;base64,/)
  await page.locator('.by-member a').click()
  await page.getByRole('button', { name: 'Artwork' }).click()
  await page.getByRole('button', { name: 'Remove photo' }).click()
  await page.getByRole('button', { name: 'Save changes' }).click()
  await expect(page).toHaveURL(/\/profile$/)
  await expect(page.locator('.by-member .portrait.avatar-initial')).toBeVisible()
})
