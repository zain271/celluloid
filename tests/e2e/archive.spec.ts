import { test, expect } from '@playwright/test'
import { randomUUID } from 'node:crypto'
import { api, member } from './test-member'

test.use({trace:'off', screenshot:'off', video:'off'})
test.setTimeout(60_000)
const endpoint=api+'viewings'

test('viewing numbers cover all pages and only the signed-in owner',async({request,playwright,baseURL})=>{
  const headers=await member(request)
  for (const watchedOn of ['2024-01-01','2024-02-29','2025-01-01']) {
    expect((await request.post(endpoint,{headers:{...headers,'Idempotency-Key':randomUUID()},
      data:{watchedOn,tmdbId:70002}})).status()).toBe(201)
  }
  const list=async(query:string)=>(await request.get(endpoint+'?'+query)).json()
  const page=await list('size=1')
  expect(page.hasMore).toBe(true)
  expect(page.items[0].viewingNumber).toBe(3)
  expect((await list('size=1&page=2')).items[0].viewingNumber).toBe(2)
  expect((await list('tmdbId=70002&size=1&page=3')).items[0].viewingNumber).toBe(1)
  expect((await list('tmdbId=70001')).items).toEqual([])
  const other=await playwright.request.newContext({baseURL})
  try {
    await member(other)
    expect((await (await other.get(endpoint)).json()).items).toEqual([])
  } finally {await other.dispose()}
})

for(const width of [1280,320]) {
  test('full edit, date reorder and selective deletion at '+width,async({page})=>{
    await page.setViewportSize({width,height:780})
    const headers=await member(page.request)
    const create=async(watchedOn:string)=>(await page.request.post(endpoint,{
      headers:{...headers,'Idempotency-Key':randomUUID()},data:{watchedOn,tmdbId:70002,aspects:{acting:8.5}}})).json()
    const original=await create('2025-03-05')
    const second=await create('2026-12-26')
    await page.goto('/diary')
    const rows=page.locator('.viewing')
    const dialog=page.getByRole('dialog')
    const button=(name:string)=>page.getByRole('button',{name,exact:true})
    await expect(rows.first()).toContainText('Viewing 2')
    await rows.first().locator('summary[aria-label^="Viewing options"]').last().click()
    await button('Edit entry').click()
    await dialog.getByLabel('Watched on').fill('2024-02-29')
    const feelings=dialog.getByRole('combobox',{name:/feel/})
    await feelings.click()
    await dialog.getByRole('option',{name:'Inspired'}).click()
    await feelings.fill('Wistful')
    await feelings.press('Enter')
    await feelings.fill('Hope')
    await feelings.press('ArrowDown')
    await feelings.press('Enter')
    await expect(feelings).toBeDisabled()
    await dialog.getByLabel('Private note').fill('A note to keep')
    await dialog.getByRole('combobox',{name:'Format'}).fill('imax 70mm')
    await dialog.getByRole('option',{name:'IMAX 70 mm'}).click()
    await button('Dolby Atmos').click()
    await dialog.getByRole('combobox',{name:'Edition / Cut'}).fill('Festival version')
    await button('Save changes').click()
    await expect(dialog).toHaveCount(0)
    await expect(rows.first()).toContainText('5 Mar 2025')
    await expect(rows.first()).toContainText('Viewing 2')
    await page.reload()
    await expect(rows).toHaveCount(2)
    await expect(page.getByText('All dates',{exact:true})).toHaveCount(0)
    await expect(page.locator('.month h2')).toHaveText(['March 2025','February 2024'])
    await expect(rows.last()).toContainText('IMAX 70 mm + Dolby Atmos')
    await expect(rows.last()).not.toContainText('Viewing 2')
    const stored=await (await page.request.get(endpoint+'/'+second.id)).json()
    expect(stored).toMatchObject({note:'A note to keep',cut:'Festival version',mood:'Inspired · Wistful · Hopeful',aspects:{acting:8.5}})
    if(width===320) await button('Posters').click()
    const actions=page.locator('summary[aria-label^="Viewing options"]').last()
    await actions.click()
    expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true)
    await button('Delete entry').click()
    await button('Cancel').click()
    await expect(rows).toHaveCount(2)
    await actions.click()
    await button('Delete entry').click()
    await button('Delete viewing').click()
    await expect(page).toHaveURL(/\/diary$/)
    await expect(rows).toHaveCount(1)
    await expect(rows).not.toContainText('Viewing 2')
    expect((await page.request.get(endpoint+'/'+second.id)).status()).toBe(404)
    expect((await page.request.get(endpoint+'/'+original.id)).status()).toBe(200)
  })
}
