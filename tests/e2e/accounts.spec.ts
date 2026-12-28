import { expect, test, type APIRequestContext } from '@playwright/test'
import { randomUUID } from 'node:crypto'

// Avoid retaining credentials, verification messages and session cookies in CI artifacts.
test.use({ trace: 'off', screenshot: 'off', video: 'off' })
test.setTimeout(60_000)

const api = '/api/v1/'
const inbox = 'http://127.0.0.1:8025/api/v1/'
const address = () => 'viewer-' + randomUUID() + '@example.test'

async function csrf(request: APIRequestContext) {
  const { token } = await (await request.get(api + 'session/csrf')).json()
  return { 'X-CSRF-TOKEN': token }
}

async function codeFor(request: APIRequestContext, email: string) {
  let id: string | undefined
  await expect.poll(async () => {
    const { messages } = await (await request.get(inbox + 'messages')).json()
    id = messages.find((m: {To: {Address: string}[]}) => m.To[0]?.Address === email)?.ID
    return !!id
  }).toBe(true)
  const mail = await (await request.get(inbox + 'message/' + id)).json()
  const code = mail.Text.match(/\b[0-9]{8}\b/)?.[0]
  if (!code) throw new Error('No registration code in the test inbox')
  return code as string
}

test('verified access, optional onboarding, session rotation and sign-out', async ({page, playwright, baseURL}) => {
  await page.route('https://image.tmdb.org/**',route => route.abort())
  const email = address()
  const handle = 'Cine_' + randomUUID().slice(0, 8)
  const password = randomUUID()
  const button = (name: string) => page.getByRole('button', {name, exact: true})
  await page.goto('/')
  await button('Create account').click()
  await page.getByLabel('Email address').fill(email)
  await button('Send code').click()
  await expect(page.getByRole('heading', {name: 'Check your inbox.'})).toBeVisible()
  const code = await codeFor(page.request, email)
  await page.getByLabel('Verification code').fill(code)
  await page.getByLabel('Handle').fill(handle)
  await page.getByLabel('Password', {exact:true}).fill(password)
  await button('Create account').click()
  await expect(page.getByRole('status')).toContainText('Account created')
  const headers = await csrf(page.request)
  const replay = await page.request.post(api + 'registration', {headers, data: {code, handle, password}})
  expect(replay.status()).toBe(400)
  const session = async () => (await page.context().cookies()).find(c => c.name === 'JSESSIONID')
  const before = await session()
  await page.getByLabel('Password', {exact:true}).fill(password)
  await button('Sign in').click()
  await button('Skip for now').click()
  const menu = page.locator('summary')
  await expect(menu).toContainText('@' + handle.toLowerCase())
  const after = await session()
  expect(after?.httpOnly).toBe(true)
  expect(after?.sameSite).toBe('Lax')
  expect(before?.value !== after?.value).toBe(true)
  const data = {mood:'Dreamlike'}
  expect((await page.request.put(api + 'preferences', {data})).status()).toBe(403)
  expect((await page.request.put(api + 'preferences', {data, headers})).status()).toBe(403)
  await page.reload()
  await menu.click()
  await button('Choose a mood').click()
  await button('Dreamlike').click()
  await menu.click()
  await expect(page.getByText('Favourite mood · Dreamlike')).toBeVisible()
  const copy = await playwright.request.newContext({baseURL, storageState: await page.context().storageState()})
  expect((await copy.get(api + 'session')).status()).toBe(200)
  await button('Sign out').click()
  await expect(button('Sign in')).toBeVisible()
  expect((await copy.get(api + 'session')).status()).toBe(401)
  await copy.dispose()
  await button('Continue as guest').click()
  await page.getByRole('link', {name:/Last Light.*2024/}).click()
  await button('Sign in to Celluloid').click()
  await page.getByLabel('Email address').fill(email.toUpperCase())
  await page.getByLabel('Password', {exact:true}).fill(password)
  await button('Sign in').click()
  await expect(page.getByRole('heading', {name:'Last Light', exact:true})).toBeVisible()
  await expect(page).toHaveURL(/[/]films[/]70002$/)
  await menu.click()
  await expect(page.getByText('Favourite mood · Dreamlike')).toBeVisible()

  const second = await playwright.request.newContext({baseURL})
  const other = address()
  const token = await csrf(second)
  expect((await second.post(api + 'registration/code', {headers:token, data:{email:other}})).status()).toBe(202)
  const duplicate = await second.post(api + 'registration', {headers:token,
    data:{code:await codeFor(second,other), handle:handle.toUpperCase(), password}})
  expect(duplicate.status()).toBe(409)
  await second.dispose()
})

test('guest access on mobile has no protected writes or grain control', async ({page}) => {
  await page.setViewportSize({width: 360, height: 760})
  await page.goto('/')
  await page.getByRole('button', {name:'Continue as guest'}).click()
  await expect(page.getByRole('searchbox')).toBeVisible()
  await expect(page.getByRole('button', {name:/grain/i})).toHaveCount(0)
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
  const headers = await csrf(page.request)
  expect((await page.request.put(api+'preferences', {headers, data:{mood:'Skip'}})).status()).toBe(401)
})

test('registration needs a code and CSRF token, sign-in throttles repeated failures', async ({request}) => {
  const email = address()
  const data = {email, password:randomUUID()}
  expect((await request.post(api+'registration/code', {data:{email}})).status()).toBe(403)
  const headers = await csrf(request)
  expect((await request.post(api+'registration/code', {headers, data:{email}})).status()).toBe(202)
  const code = await codeFor(request, email)
  const wrong = code === '11111111' ? '22222222' : '11111111'
  const register = (value: string) => request.post(api+'registration',
    {headers, data:{code:value, handle:'Test_User',password:data.password}})
  for (let i = 0; i < 5; i++) expect((await register(wrong)).status()).toBe(400)
  expect((await register(code)).status()).toBe(400)
  for (let i = 0; i < 5; i++) expect((await request.post(api+'session', {headers,data})).status()).toBe(401)
  const limited = await request.post(api+'session', {headers,data})
  expect(limited.status()).toBe(429)
  expect(limited.headers()['retry-after']).toBe('60')
})
