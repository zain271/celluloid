import { expect, test } from '@playwright/test'

const api = '/api/v1/films'
test('search, select a release by ID, related film and return to results', async ({page}) => {
  await page.route('https://image.tmdb.org/**', route => route.fulfill({
    contentType:'image/svg+xml', body:'<svg xmlns="http://www.w3.org/2000/svg" width="10" height="15"/>',
  }))
  await page.goto('/films')
  await expect(page.getByRole('heading', {name:'Trending this week'})).toBeVisible()
  const box = page.getByRole('searchbox')
  const queries: string[] = []
  page.on('request', req => { if (req.url().includes(api+'?')) queries.push(req.url()) })
  await box.fill('    ')
  await box.press('Enter')
  await expect(page.getByRole('alert')).toContainText('Enter a film')
  expect(queries).toEqual([])
  await box.fill('  Last Light  ')
  await box.press('Enter')
  await expect(page.getByRole('link',{name:/Last Light.*1997/})).toHaveAttribute('href', /70001/)
  await page.getByRole('link',{name:/Last Light.*2024/}).click()
  await expect(page).toHaveURL(/films\/70002\?q=Last\+Light/)
  await expect(page.locator('.release .poster img')).toHaveAttribute('src','https://image.tmdb.org/t/p/w500/test.jpg')
  await expect(page.locator('.backdrop')).toHaveAttribute('src','https://image.tmdb.org/t/p/w1280/scene.jpg')
  await expect(page.getByText('Directed by Jo Bell')).toBeVisible()
  await expect(page.getByText(/1h 38m/)).toContainText('2024')
  await expect(page.getByText(/Mira Rose/)).toBeVisible()
  await page.getByRole('link',{name:/Night Train/}).click()
  await page.reload()
  await expect(page.getByRole('heading',{name:'Night Train'})).toBeVisible()
  await page.getByRole('link',{name:'Back to results'}).click()
  await expect(box).toHaveValue('Last Light')
  await expect(page.locator('.film')).toHaveCount(2)
  await page.goBack()
  await expect(page.getByRole('heading',{name:'Night Train'})).toBeVisible()
})

test('zero results, provider failure and explicit retry are distinct', async ({page}) => {
  await page.goto('/films?q=Unknown')
  await expect(page.getByRole('status')).toContainText('No matches')
  await page.getByRole('searchbox').fill('Retry')
  await page.getByRole('searchbox').press('Enter')
  await expect(page.getByRole('alert')).toContainText('unavailable')
  await page.getByRole('button',{name:'Try again'}).click()
  await expect(page.locator('.film')).toHaveCount(2)
  await page.goto('/films/99999')
  await expect(page.getByRole('alert')).toContainText('Film not found')
})

test('mobile image fallback, missing metadata, pagination and credits', async ({page}) => {
  await page.setViewportSize({width:320,height:720})
  await page.route('https://image.tmdb.org/**',route => route.abort())
  await page.route('https://www.themoviedb.org/**',route => route.abort())
  await page.goto('/films?q=Sparse')
  await expect(page.getByRole('img',{name:'Poster unavailable'})).toBeVisible()
  await page.getByRole('link',{name:/Sparse/}).click()
  await expect(page.getByText('No synopsis available.')).toBeVisible()
  await expect(page.locator('.metadata')).toHaveCount(0)
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
  await page.goto('/films?q=Short')
  await page.getByRole('link',{name:'Next →'}).click()
  await expect(page.locator('.film').first()).toContainText('Short 21')
  await page.getByRole('link',{name:'Credits'}).click()
  await expect(page.getByText(/This product uses the TMDB API/)).toBeVisible()
})

test('API validates before lookup and maps provider responses without leaking details', async ({request}) => {
  const count = async () => (await (await request.get('http://127.0.0.1:4197/health')).json()).queries
  const before = await count()
  for (const suffix of ['', '?query=%20', '?query=A&page=0','?query=A&size=51','/0','/abc']) {
    const response = await request.get(api + suffix)
    expect(response.status()).toBe(400)
    expect((await response.json()).errors[0].field).toBeTruthy()
  }
  expect(await count()).toBe(before)
  const encoded = await request.get(api, {params:{query:' Rock & Roll + ½? '}})
  expect((await encoded.json()).items.map((f:{tmdbId:number}) => f.tmdbId)).toEqual([70002,70001])
  const second = await (await request.get(api+'?query=Short&size=31&page=2')).json()
  expect(second.items[0].title).toBe('Short 32')
  expect(second.items).toHaveLength(31)
  expect(second.hasMore).toBe(false)
  for (const query of ['Denied','Broken','Stalled']) {
    const start = Date.now()
    const response = await request.get(api+'?query='+query)
    expect(response.status()).toBe(503)
    expect(Date.now()-start).toBeLessThan(5000)
    expect(await response.json()).toEqual({code:'CATALOGUE_UNAVAILABLE',message:'Film search is temporarily unavailable.'})
  }
})
