import { expect, test } from '@playwright/test'
import { randomUUID } from 'node:crypto'
import { api, csrf, member } from './test-member'

test.use({trace:'off', screenshot:'off', video:'off'})
test.setTimeout(60_000)
const endpoint = api + 'viewings'
const film = {tmdbId:70002, watchedOn:'2026-12-24'}
const key = () => ({'Idempotency-Key':randomUUID()})

test('custom log survives a lost response and reload, including a fresh layout choice', async ({ page }) => {
  await member(page.request)
  await page.route('https://image.tmdb.org/**', r => r.abort())
  await page.goto('/films/70002')
  const button = (name:string) => page.getByRole('button',{name,exact:true})
  await page.getByRole('button',{name:/Log film/}).click()
  const dialog = page.getByRole('dialog')
  await expect(dialog).toContainText('Only you')
  await dialog.getByLabel('Watched on').fill('2026-12-24')
  const number = dialog.getByLabel('Quick score',{exact:true})
  await number.fill('8.99')
  await expect(button('Save to diary')).toBeDisabled()
  await number.fill('8.8')
  await button('Increase by 0.1').click()
  await expect(number).toHaveValue('8.9')
  await button('Customize fields').click()
  await button('✓ Format').click()
  await button('+ Format').click()
  await button('✓ Edition / Cut').click()
  await button('+ Edition / Cut').click()
  await button('Done').click()
  await dialog.getByRole('combobox',{name:'Format',exact:true}).fill('35 mm')
  await dialog.getByRole('combobox',{name:'Edition / Cut',exact:true}).fill('Festival cut')
  await dialog.getByRole('combobox',{name:'How did it make you feel?',exact:true}).fill('Wistful')
  await dialog.getByLabel('Private note').fill('My synthetic note')
  let writes = 0
  await page.route('**/api/v1/viewings', async route => {
    if (route.request().method() !== 'POST') return route.continue()
    const reply = await route.fetch()
    if (++writes === 1) {
      expect(reply.status()).toBe(201)
      return route.abort('failed')
    }
    expect(reply.status()).toBe(writes === 2 ? 200 : 201)
    await route.fulfill({response:reply})
  })
  await button('Save to diary').click()
  await expect(dialog.getByRole('alert')).toContainText('unconfirmed')
  await expect(dialog.getByLabel('Private note')).toHaveValue('My synthetic note')
  await button('Retry save').click()
  await page.getByRole('link',{name:'Open diary →'}).click()
  await expect(page.locator('.viewing')).toHaveCount(1)
  await page.reload()
  const entry = page.locator('.viewing')
  for (const value of ['Last Light','24 Dec 2026','8.9','Wistful','35 mm','Festival cut','My synthetic note']) {
    await expect(entry).toContainText(value)
  }
  await button('Posters').click()
  await page.reload()
  await expect(button('Posters')).toHaveAttribute('aria-pressed','true')
  await entry.getByText('Entry details').click()
  await expect(entry.getByText('My synthetic note')).toBeVisible()
  await entry.getByRole('link',{name:'Last Light', exact:true}).click()
  await page.getByRole('button',{name:/Log film/}).click()
  await expect(dialog.getByRole('combobox',{name:'Format',exact:true})).toHaveValue('')
  await expect(number).toHaveValue('')
  await expect(dialog.getByLabel('Private note')).toHaveValue('')
  await dialog.getByLabel('Watched on').fill('2026-12-25')
  await number.fill('9.3')
  await button('Customize fields').click()
  await button('✓ Rating').click()
  await expect(number).toHaveCount(0)
  await button('Done').click()
  await button('Save to diary').click()
  await page.getByRole('link',{name:'Open diary →'}).click()
  await expect(page.locator('.viewing')).toHaveCount(2)
  await expect(page.locator('.viewing').first()).toContainText('Unrated')
  expect(writes).toBe(3)
})

test('guest denied, one concurrent save, isolated keys, validation and separate rewatches', async ({request, playwright, baseURL}) => {
  expect((await request.get(endpoint)).status()).toBe(401)
  expect((await request.post(endpoint,{data:film})).status()).toBe(401)
  expect((await request.post(endpoint,{headers:{...await csrf(request),...key()},data:film})).status()).toBe(401)
  const token = await member(request)
  const data = {...film,score:0,note:'Member A'}
  const headers = {...token,...key()}
  expect((await request.post(endpoint,{headers:key(),data})).status()).toBe(403)
  for (const bad of [{score:8.99},{score:10.1},{score:-0.1},{score:'8.9'},{ownerId:1},
    {visibility:'PUBLIC'},{watchedOn:'2026-02-29'},{note:'x'.repeat(4001)}]) {
    const response = await request.post(endpoint,{headers,data:{...data,...bad}})
    expect(response.status()).toBe(400)
    expect((await response.json()).errors).toHaveLength(1)
  }
  expect((await request.post(endpoint,{headers:token,data})).status()).toBe(400)
  expect((await request.post(endpoint,{headers:{...headers,'X-Expected-Handle':'stale'},data})).status()).toBe(401)
  expect((await (await request.get(endpoint)).json()).items).toEqual([])
  const both = await Promise.all([1,2].map(() => request.post(endpoint,{headers,data})))
  expect(both.map(r => r.status()).sort()).toEqual([200,201])
  const first = await both[0].json()
  expect((await both[1].json()).id).toBe(first.id)
  expect(first.score).toBe(0)
  expect(first.visibility).toBe('PRIVATE')
  expect(first.film.tmdbId).toBe(70002)
  const path = endpoint+'/'+first.id
  expect(both.find(r => r.status() === 201)!.headers().location).toBe(path)
  expect((await request.get(path)).headers()['cache-control']).toContain('no-store')
  expect((await request.post(endpoint,{headers,data:{...data,score:9.1}})).status()).toBe(409)
  for (const choice of [{score:null},{},{score:10},{score:8.9}]) {
    const r = await request.post(endpoint,{headers:{...token,...key()},data:{...film,...choice}})
    expect(r.status()).toBe(201)
    expect((await r.json()).score).toBe(choice.score ?? null)
  }
  const page = await (await request.get(endpoint+'?size=2&tmdbId=70002')).json()
  expect(page.hasMore).toBe(true)
  expect(page.items.map((e:{score:number}) => e.score)).toEqual([8.9,10])
  expect((await (await request.get(endpoint+'?tmdbId=70001')).json()).items).toEqual([])
  const other = await playwright.request.newContext({baseURL})
  const otherToken = await member(other)
  const denied = await other.get(path)
  expect(denied.status()).toBe(404)
  expect(await denied.json()).toEqual(await (await other.get(endpoint+'/99999999999')).json())
  expect((await (await other.get(endpoint)).json()).items).toEqual([])
  const independent = await other.post(endpoint,{headers:{...headers,...otherToken},data:film})
  expect(independent.status()).toBe(201)
  expect((await independent.json()).id).not.toBe(first.id)
  expect((await (await request.get(path)).json()).note).toBe('Member A')
  await other.dispose()
})

test('mobile log keeps calendar day, cancellation and explicit zero distinct from blank', async ({page}) => {
  await page.setViewportSize({width:390,height:844})
  await member(page.request)
  await page.route('https://image.tmdb.org/**', r => r.abort())
  await page.goto('/films/70001')
  const open = page.getByRole('button',{name:/Log film/})
  await open.click()
  const dialog = page.getByRole('dialog')
  const score = dialog.getByLabel('Quick score',{exact:true})
  await expect(score).toHaveValue('')
  expect(await dialog.evaluate(node => node.scrollWidth <= node.clientWidth)).toBe(true)
  await dialog.getByRole('slider').press('Home')
  await expect(score).toHaveValue('0.0')
  await dialog.getByRole('button',{name:'Clear rating'}).click()
  await expect(score).toHaveValue('')
  await dialog.getByLabel('Private note').fill('Cancel this entry')
  await page.keyboard.press('Escape')
  await dialog.getByRole('button',{name:'Discard',exact:true}).click()
  expect((await (await page.request.get(endpoint)).json()).items).toEqual([])
  await open.click()
  await dialog.getByLabel('Watched on').fill('2024-02-29')
  await dialog.getByRole('button',{name:'Save to diary'}).click()
  await page.getByRole('link',{name:'Open diary →'}).click()
  await expect(page.locator('.viewing')).toContainText('Unrated')
  await expect(page.locator('time')).toHaveAttribute('datetime','2024-02-29')
  await expect(page.locator('.viewing')).toContainText('1997')
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
})

test('saved releases and replays survive a catalogue outage', async ({request}) => {
  const headers = {...await member(request),...key()}
  const data = {...film,tmdbId:77003,score:8.9}
  const availability = 'http://127.0.0.1:4197/fixture/77003/availability?state='
  const setState = async (state:'online'|'offline') => {
    expect((await request.put(availability+state)).status()).toBe(200)
  }
  await setState('online')
  expect((await request.get(api+'films/77003')).status()).toBe(200)
  const first = await request.post(endpoint,{headers,data})
  expect(first.status()).toBe(201)
  try {
    await setState('offline')
    expect((await request.get(api+'films/77003')).status()).toBe(503)
    const prior = await request.post(endpoint,{headers,data})
    expect(prior.status()).toBe(200)
    expect((await prior.json()).id).toBe((await first.json()).id)
    const entries = await (await request.get(endpoint)).json()
    expect(entries.items).toHaveLength(1)
    expect(entries.items[0].film.title).toBe('Island Cinema')
  } finally {
    await setState('online')
  }
})
