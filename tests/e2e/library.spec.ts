import {test,expect} from '@playwright/test'
import {api,member} from './test-member'
import {randomUUID} from 'node:crypto'
test.use({trace:'off',video:'off',screenshot:'off'})
test.setTimeout(60000)

test('undated scores, owner isolation, queue transitions and latest available aspects',async({request,playwright,baseURL})=>{
  const url=api+'library'
  expect((await request.get(url)).status()).toBe(401)
  const token=await member(request)
  const headers={...token,'X-Expected-Handle':(await (await request.get(api+'session')).json()).handle}
  const change=async(action:string,data={},status=204)=>{
    const r=await request.put(url+'/70002/'+action,{headers,data})
    expect(r.status(),await r.text()).toBe(status)
  }
  const read=async()=> (await request.get(url)).json()
  await change('queue')
  await change('pin')
  expect((await read())[0].priority).toBe(true)
  await change('rate',{score:11},400)
  await change('rate',{score:5,watchedOn:'2026-01-01'},400)
  await change('rate',{format:'X'.repeat(81)},400)
  await change('rate',{note:'Only me',format:'IMAX',mood:'Inspired',cut:'Festival'})
  expect((await read())[0]).toMatchObject({score:null,watchedOn:null,details:{note:'Only me',format:'IMAX'}})
  await change('rate',{note:null})
  expect((await read())[0].details).toEqual({format:'IMAX',mood:'Inspired',cut:'Festival'})
  await change('rate',{aspects:{cinematography:9.8}})
  await change('rate',{score:9.5})
  expect((await read())[0]).toMatchObject({priority:false,queued:null,score:9.5,aspects:{cinematography:9.8},watchedOn:null})
  expect((await (await request.get(api+'viewings')).json()).items).toEqual([])
  await change('queue')
  for(const rating of [{aspects:{acting:8}},{score:null}]){
    const r=await request.post(api+'viewings',{headers:{...headers,'Idempotency-Key':randomUUID()},
      data:{tmdbId:70002,watchedOn:'2025-04-04',...rating}})
    expect(r.status()).toBe(201)
  }
  await change('unwatch',{},409)
  await change('refresh')
  await change('rate',{note:'Independent'})
  const rows=await read()
  expect(rows[0].details).toMatchObject({note:'Independent',format:'IMAX'})
  expect(rows).toHaveLength(1)
  expect(rows[0]).toMatchObject({score:8,queued:null,aspects:{acting:8,cinematography:9.8},metadata:{language:'fr'}})
  const other=await playwright.request.newContext({baseURL})
  try {
    await member(other)
    expect(await (await other.get(url)).json()).toEqual([])
  } finally {await other.dispose()}
  expect((await request.put(url+'/70002/remove',{headers:{...headers,'X-Expected-Handle':'another'},data:{}})).status()).toBe(401)
})
