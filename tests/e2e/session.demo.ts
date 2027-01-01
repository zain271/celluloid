import { test, expect } from '@playwright/test'
import { randomUUID } from 'node:crypto'
import type { APIRequestContext } from '@playwright/test'
import { member } from './test-member'

const api = '/demo/api/v1/'
async function csrf(request: APIRequestContext) {
  const {token} = await (await request.get(api+'session/csrf')).json()
  return {'X-CSRF-TOKEN':token}
}

test('start, rate, reload, cancel reset, erase and start fresh', async ({page}) => {
  await page.goto('/')
  const start = page.getByRole('button',{name:'Try demo'})
  await expect(start).toBeVisible()
  for (const name of ['Sign in','Create account','Continue as guest']) {
    await expect(page.getByRole('button',{name,exact:true})).toBeVisible()
  }
  await start.click()
  await expect(page.getByRole('searchbox')).toBeVisible()
  await page.goto('/demo/films/70002')
  await page.getByRole('button',{name:/Log film/}).click()
  const dialog = page.getByRole('dialog')
  await dialog.getByRole('button',{name:'Breakdown',exact:true}).click()
  await dialog.getByLabel('Personal Impact',{exact:true}).fill('9')
  await dialog.getByLabel('Screenplay & Story',{exact:true}).fill('8')
  await dialog.getByRole('button',{name:'Save to diary'}).click()
  await page.getByRole('link',{name:/Open diary/}).click()
  await expect(page.locator('.badge')).toContainText('8.6')
  await page.reload()
  await expect(page.locator('.badge')).toContainText('8.6')
  const end = page.getByRole('button',{name:'End demo',exact:true})
  await end.click()
  await dialog.getByText('Keep exploring').click()
  await expect(page.locator('.badge')).toContainText('8.6')
  await end.click()
  await dialog.getByText('Erase & end demo').click()
  await expect(start).toBeVisible()
  await start.click()
  await page.getByRole('link',{name:'Diary',exact:true}).click()
  await expect(page.getByRole('heading',{name:'My diary'})).toBeVisible()
  expect((await (await page.request.get(api+'viewings')).json()).items).toEqual([])
})

test('separate visitors, CSRF, disabled accounts and stale reset protection', async ({request,playwright,baseURL}) => {
  const other = await playwright.request.newContext({baseURL})
  try {
    expect((await request.post(api+'demo')).status()).toBe(403)
    for (const route of ['session','registration','registration/code']) {
      expect([401,403]).toContain((await request.post(api+route,{headers:await csrf(request),data:{}})).status())
    }
    expect((await request.get(api+'films/trending')).status()).toBe(401)
    const first = await (await request.post(api+'demo',{headers:await csrf(request)})).json()
    const second = await (await other.post(api+'demo',{headers:await csrf(other)})).json()
    expect(first.handle).not.toBe(second.handle)
    // Reuse these sessions to exercise profile isolation within the demo start quota.
    const profile = api+'profiles/'+first.handle
    const {settings} = await (await request.get(profile)).json()
    const edit = {handle:first.handle,revision:0,settings:{...settings,name:'Temporary'},visible:false}
    const identity = {...await csrf(request),'X-Expected-Handle':first.handle}
    expect((await request.put(api+'profiles',{headers:identity,data:{...edit,visible:true}})).status()).toBe(403)
    expect((await request.put(api+'profiles',{headers:identity,data:edit})).ok()).toBeTruthy()
    expect((await request.get(api+'profiles?query=d_')).status()).toBe(404)
    expect((await other.get(profile)).status()).toBe(404)
    expect((await (await request.post(api+'demo',{headers:await csrf(request)})).json()).handle).toBe(first.handle)
    const path = api+'viewings'
    const saved = await request.post(path,{headers:{...await csrf(request),'Idempotency-Key':randomUUID()},
      data:{tmdbId:70002,watchedOn:'2026-12-29',note:'One session only'}})
    expect(saved.status()).toBe(201)
    const item = path+'/'+(await saved.json()).id
    const headers = await csrf(other)
    expect((await other.get(item)).status()).toBe(404)
    expect((await other.patch(item,{headers,data:{score:2}})).status()).toBe(404)
    expect((await other.delete(item,{headers})).status()).toBe(404)
    expect((await other.delete(api+'demo',{headers:{...headers,'X-Expected-Handle':first.handle}})).status()).toBe(409)
    expect((await request.get(item)).status()).toBe(200)
    const copy = await playwright.request.newContext({baseURL,storageState:await request.storageState()})
    try {
      expect((await request.delete(api+'demo',{headers:{...await csrf(request),'X-Expected-Handle':first.handle}})).status()).toBe(204)
      expect((await copy.get(item)).status()).toBe(401)
    } finally {await copy.dispose()}
  } finally {await other.dispose()}
})

test('twenty logs, exact replay and a rejected extra entry', async ({request}) => {
  test.setTimeout(60000)
  await request.post(api+'demo',{headers:await csrf(request)})
  const headers = await csrf(request)
  const post = (key:string) => request.post(api+'viewings',{headers:{...headers,'Idempotency-Key':key},
    data:{tmdbId:70002,watchedOn:'2026-12-29',score:8}})
  const key = randomUUID()
  expect((await post(key)).status()).toBe(201)
  for (let i=1;i<19;i++) expect((await post(randomUUID())).status()).toBe(201)
  const pair = await Promise.all([post(randomUUID()), post(randomUUID())])
  expect(pair.map(r=>r.status()).sort()).toEqual([201,429])
  expect((await post(key)).status()).toBe(200)
  expect((await (await request.get(api+'viewings?size=50')).json()).items).toHaveLength(20)
})

test('phone layout and automatic return to the start screen', async ({page}) => {
  await page.setViewportSize({width:320,height:680})
  await page.clock.install()
  await page.goto('/')
  const start = page.getByRole('button',{name:'Try demo'})
  await expect(start).toBeVisible()
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true)
  await start.click()
  await expect(page.getByRole('button',{name:'End demo',exact:true})).toBeVisible()
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true)
  await page.clock.fastForward(1801000)
  await expect(page.getByRole('button',{name:'Sign in',exact:true})).toBeVisible()
  await expect(page.getByRole('status')).toContainText('expired')
})

test('demo and member sessions coexist without sharing entries or sign-out', async ({page}) => {
  const request = page.request
  await page.goto('/')
  await page.getByRole('button',{name:'Try demo'}).click()
  await expect(page).toHaveURL(/\/demo\/films$/)
  await expect(page.getByRole('searchbox')).toBeVisible()
  const first = await (await request.get(api+'access')).json()
  expect(first.handle).toBeTruthy()
  expect((await request.get('/api/v1/session')).status()).toBe(401)
  await member(request)
  const saved = await request.post(api+'viewings',{headers:{...await csrf(request),'Idempotency-Key':randomUUID()},
    data:{tmdbId:70002,watchedOn:'2026-12-29',note:'Temporary'}})
  expect(saved.status()).toBe(201)
  expect((await (await request.get('/api/v1/viewings')).json()).items).toEqual([])
  await page.getByRole('link',{name:'Diary',exact:true}).click()
  await expect(page).toHaveURL(/\/demo\/diary$/)
  await page.getByRole('button',{name:'End demo',exact:true}).click()
  await page.getByText('Erase & end demo').click()
  await expect(page.getByLabel(/^Account for @film_/)).toContainText('@film_')
  expect((await request.get('/api/v1/session')).status()).toBe(200)
  expect((await request.get(api+'viewings')).status()).toBe(401)
})

test('demo watchlist and ratings stay isolated and are erased on reset',async({page})=>{
  await page.goto('/')
  await page.getByRole('button',{name:'Try demo'}).click()
  await expect(page.getByRole('searchbox')).toBeVisible()
  await page.goto('/demo/films/70002')
  await page.getByRole('button',{name:'+ Watchlist',exact:true}).click()
  await expect(page.getByRole('button',{name:'✓ Watchlist'})).toBeVisible()
  await page.getByRole('link',{name:'Watchlist',exact:true}).click()
  await expect(page.locator('.film-title')).toHaveText('Last Light')
  expect((await page.request.get('/api/v1/library')).status()).toBe(401)
  await page.getByRole('button',{name:'Options for Last Light'}).click()
  await page.getByRole('button',{name:'Rate film',exact:true}).click()
  await page.getByLabel('Quick score',{exact:true}).fill('8.2')
  await page.getByLabel('Private note').fill('Temporary film note')
  await page.getByRole('button',{name:'Save rating'}).click()
  await expect(page.getByText('What’s next?')).toBeVisible()
  expect(await (await page.request.get(api+'library')).json()).toMatchObject([
    {score:8.2,watchedOn:null,details:{note:'Temporary film note'}},
  ])
  const analytics=page.getByRole('link',{name:'Analytics'})
  await analytics.click()
  await expect(page).toHaveURL(/demo\/analytics/)
  await expect(page.locator('.ra-metrics').first().locator('dd')).toHaveText(['1','0','1h 38m','8.2'])
  await page.getByRole('button',{name:'End demo',exact:true}).click()
  await page.getByText('Erase & end demo').click()
  await page.getByRole('button',{name:'Try demo'}).click()
  await expect(page.getByRole('searchbox')).toBeVisible()
  expect(await (await page.request.get(api+'library')).json()).toEqual([])
  await analytics.click()
  await expect(page.getByText('Your first film starts here')).toBeVisible()
})
