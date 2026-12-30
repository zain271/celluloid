import { expect, test, type APIRequestContext } from '@playwright/test'
import { randomUUID } from 'node:crypto'
import { api, csrf, member } from './test-member'

test.use({trace:'off', screenshot:'off', video:'off'})
test.setTimeout(60_000)
const endpoint = api + 'viewings'
const film = {tmdbId:70002, watchedOn:'2026-12-24', score:8.9, note:'Only this viewing', mood:'Wistful',
  format:'35 mm', cut:'Festival cut'}
const key = () => ({'Idempotency-Key':randomUUID()})
async function load(request:APIRequestContext, path:string) {
  const response = await request.get(path)
  expect(response.status()).toBe(200)
  expect(response.headers()['cache-control']).toContain('no-store')
  return await response.json()
}

for (const width of [1440,390]) {
  test('V-01 · correct a private score and isolate all three sessions at ' + width, async ({page,browser,baseURL}) => {
    const size = {width, height:width === 390 ? 844 : 900}
    await page.setViewportSize(size)
    const owner = page.request
    await member(owner)
    await page.route('https://image.tmdb.org/**', route => route.abort())
    await page.goto('/films')
    await page.getByRole('searchbox').fill('Last Light')
    await page.getByRole('searchbox').press('Enter')
    await expect(page.getByRole('link',{name:/Last Light.*1997/})).toBeVisible()
    await page.getByRole('link',{name:/Last Light.*2024/}).click()
    await expect(page).toHaveURL(/films\/70002/)
    const dialog = page.getByRole('dialog')
    await page.getByRole('button',{name:/Log film/}).click()
    await expect(dialog.getByText('Only you')).toBeVisible()
    await dialog.getByLabel('Watched on').fill(film.watchedOn)
    const field = dialog.getByLabel('Quick score',{exact:true})
    await field.fill('8.9')
    await dialog.getByLabel('Private note').fill(film.note)
    const post = page.waitForResponse(r => r.request().method()==='POST' && r.url().endsWith(endpoint))
    await dialog.getByRole('button',{name:'Save to diary'}).click()
    const created = await post
    expect(created.status()).toBe(201)
    const original = await created.json()
    expect(original).toMatchObject({score:8.9, note:film.note, watchedOn:film.watchedOn, visibility:'PRIVATE',
      film:{tmdbId:70002, releaseYear:2024}})
    const path = endpoint+'/'+original.id
    expect(created.headers().location).toBe(path)
    await page.getByRole('link',{name:/Open diary/}).click()
    await expect(page.locator('.viewing')).toHaveCount(1)
    await page.reload()
    if (width === 390) await page.getByRole('button',{name:'Posters'}).click()
    await page.getByRole('link',{name:'24 Dec 2026'}).click()
    const direct = '/diary?entry='+original.id
    await expect(page).toHaveURL(baseURL+direct)
    await page.getByRole('button',{name:/Edit score/}).click()
    await expect(field).toHaveValue('8.9')
    expect(await dialog.evaluate(node => node.scrollWidth <= node.clientWidth)).toBe(true)
    await field.fill('9.1')
    const patch = page.waitForResponse(r => r.request().method()==='PATCH' && r.url().endsWith(path))
    await dialog.getByRole('button',{name:'Save changes'}).click()
    const changed = await patch
    expect(changed.status()).toBe(200)
    expect(changed.request().postDataJSON()).toEqual({score:9.1})
    const updated = {...original,score:9.1}
    expect(await changed.json()).toEqual(updated)
    await expect(dialog).toHaveCount(0)
    await page.reload()
    await expect(page.locator('.badge')).toContainText('9.1')
    expect((await load(owner,endpoint)).items).toEqual([updated])

    for (const loggedIn of [true,false]) {
      const context = await browser.newContext({baseURL,viewport:size})
      try {
        const visitor = await context.newPage()
        const client = context.request
        const headers = loggedIn ? await member(client) : await csrf(client)
        await visitor.goto(direct)
        if (loggedIn) await expect(visitor.getByRole('alert')).toContainText('Viewing not found')
        else await expect(visitor.getByText('Sign in to view your diary')).toBeVisible()
        await expect(visitor.locator('body')).not.toContainText(film.note)
        await expect(visitor.locator('.viewing')).toHaveCount(0)
        for (const method of ['GET','PATCH','DELETE']) {
          const options = {method, headers, data:method === 'PATCH' ? {score:1} : undefined}
          const denied = await client.fetch(path, options)
          const missing = await client.fetch(endpoint+'/999999999999',options)
          expect(denied.status()).toBe(loggedIn ? 404 : 401)
          expect(denied.status()).toBe(missing.status())
          expect(await denied.json()).toEqual(await missing.json())
          expect(denied.headers()['cache-control']).toContain('no-store')
        }
        if (loggedIn) {
          expect((await load(client,endpoint)).items).toEqual([])
          const control = await client.post(endpoint,{headers:{...headers,...key()},data:film})
          expect(control.status()).toBe(201)
          const own = control.headers().location
          expect((await client.patch(own,{headers,data:{score:1}})).status()).toBe(200)
          expect((await client.delete(own,{headers})).status()).toBe(204)
          expect((await load(client,endpoint)).items).toEqual([])
        }
      } finally { await context.close() }
    }
    await page.goto('/diary')
    await page.reload()
    await expect(page.locator('.viewing')).toHaveCount(1)
    await expect(page.locator('.badge')).toContainText('9.1')
    expect(await load(owner,path)).toEqual(updated)
    await page.locator('summary[aria-label^="Account"]').click()
    await page.getByRole('button',{name:'Sign out'}).click()
    await expect(page.getByText('You’ve signed out.')).toBeVisible()
    expect((await owner.get(path)).status()).toBe(401)
    await page.goBack()
    await expect(page.getByText('Sign in to view your diary')).toBeVisible()
    await expect(page.locator('.viewing')).toHaveCount(0)
  })
}

test('retry and cancel keep a rewatch separate, clear and zero survive reload', async ({page}) => {
  const headers = await member(page.request)
  const create = async () => (await page.request.post(endpoint,{headers:{...headers,...key()},data:film})).json()
  const first = await create()
  const next = await create()
  const path = endpoint+'/'+next.id
  await page.setViewportSize({width:320,height:680})
  await page.route('https://image.tmdb.org/**', route => route.abort())
  await page.goto('/diary?film=70002')
  const edit = page.getByRole('button',{name:/^(Edit|Add) score/}).first()
  const dialog = page.getByRole('dialog')
  const field = dialog.getByLabel('Quick score',{exact:true})
  const save = dialog.getByRole('button',{name:/Save changes|Retry save|Check latest score/})
  const score = page.locator('.badge').first()
  await edit.click()
  await field.fill('10.1')
  await save.click()
  await expect(field).toBeFocused()
  await expect(field).toHaveValue('10.1')
  await field.fill('7.1')
  await dialog.getByRole('button',{name:'Cancel'}).click()
  await expect(edit).toBeFocused()
  expect(await load(page.request,path)).toEqual(next)
  await edit.click()
  await field.fill('8.3')
  await page.route('**'+path, route => route.fulfill({status:503,json:{message:'Busy'}}), {times:1})
  await save.click()
  await expect(dialog.getByRole('alert')).toContainText('draft')
  await expect(field).toHaveValue('8.3')
  expect(await load(page.request,path)).toEqual(next)
  await page.route('**'+path,async route => {
    expect((await route.fetch()).status()).toBe(200)
    await route.abort()
  },{times:1})
  await save.click()
  await expect(save).toBeEnabled()
  expect(await load(page.request,path)).toEqual({...next,score:8.3})
  await save.click()
  await expect(score).toContainText('8.3')
  await expect(score).toHaveCSS('color','rgb(163, 219, 114)')
  await edit.click()
  await dialog.getByRole('button',{name:'Clear rating'}).click()
  await save.click()
  await expect(score).toHaveText('Unrated')
  await page.reload()
  await edit.click()
  await expect(field).toHaveValue('')
  await field.fill('0')
  await save.click()
  await expect(score).toContainText('0.0')
  await page.reload()
  await expect(score).toContainText('0.0')
  expect((await load(page.request,endpoint)).items).toEqual([{...next,score:0},first])
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
})

test('stale editor preserves the draft and requires review before overwrite', async ({page}) => {
  const headers = {...await member(page.request),...key()}
  const created = await page.request.post(endpoint,{headers,data:film})
  const path = created.headers().location
  const original = await created.json()
  await page.route('https://image.tmdb.org/**', route => route.abort())
  await page.goto('/diary')
  await page.getByRole('button',{name:/Edit score/}).click()
  const field = page.getByLabel('Quick score',{exact:true})
  await field.fill('10')
  expect((await page.request.patch(path,{headers,data:{score:4}})).status()).toBe(200)
  await page.getByRole('button',{name:'Save changes'}).click()
  await page.getByRole('button',{name:'Check latest score'}).click()
  await expect(page.locator('.last-score')).toContainText('4.0')
  await expect(field).toHaveValue('10.0')
  expect((await load(page.request,path)).score).toBe(4)
  await page.getByRole('button',{name:'Save changes'}).click()
  await expect(page.locator('.badge')).toHaveCSS('color','rgb(255, 218, 117)')
  const replay = await page.request.post(endpoint,{headers,data:film})
  expect(replay.status()).toBe(200)
  expect(await replay.json()).toEqual({...original,score:10})
})

test('API rejects invalid edits, preserves omitted fields and prevents replay after deletion', async ({request}) => {
  const headers = {...await member(request),...key()}
  const r = await request.post(endpoint,{headers,data:film})
  const path = r.headers().location
  const entry = await r.json()
  for (const data of [{},{score:10.1},{score:-0.1},{score:8.99},{score:'9.1'},{ownerId:1},{id:1},
    {visibility:'PUBLIC'},{tmdbId:70001},{watchedOn:'2026-02-29'}]) {
    expect((await request.patch(path,{data,headers})).status()).toBe(400)
  }
  expect((await request.patch(path,{data:{score:6}})).status()).toBe(403)
  expect((await request.delete(path)).status()).toBe(403)
  expect((await request.patch(path,{headers:{...headers,'X-Expected-Handle':'stale'},data:{score:5}})).status()).toBe(401)
  expect(await load(request,path)).toEqual(entry)
  for (const data of [{score:9.1},{note:'Updated'},{note:null},{score:null}]) {
    const changed = await request.patch(path,{headers,data})
    expect(changed.status()).toBe(200)
    expect(await changed.json()).toEqual(Object.assign(entry,data))
  }
  expect((await request.delete(path,{headers})).status()).toBe(204)
  expect((await request.get(path)).status()).toBe(404)
  expect((await request.post(endpoint,{headers,data:film})).status()).toBe(410)
  expect((await load(request,endpoint)).items).toEqual([])
})
