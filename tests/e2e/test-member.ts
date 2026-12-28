import {expect, type APIRequestContext} from '@playwright/test'
import {randomUUID} from 'node:crypto'

export const api = '/api/v1/'
const inbox = 'http://127.0.0.1:8025/api/v1/'
export const address = () => 'viewer-' + randomUUID() + '@example.test'

export async function csrf(request: APIRequestContext) {
  const { token } = await (await request.get(api + 'session/csrf')).json()
  return { 'X-CSRF-TOKEN': token }
}

export async function codeFor(request: APIRequestContext, email: string) {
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

export async function member(request: APIRequestContext) {
  const email = address()
  const handle = 'film_' + randomUUID().slice(0,8)
  const password = randomUUID()
  const headers = await csrf(request)
  expect((await request.post(api+'registration/code', {headers, data:{email}})).status()).toBe(202)
  const code = await codeFor(request,email)
  expect((await request.post(api+'registration', {headers,data:{code,handle,password}})).status()).toBe(201)
  expect((await request.post(api+'session', {headers,data:{email,password}})).status()).toBe(200)
  const token = await csrf(request)
  expect((await request.put(api+'preferences', {headers:token,data:{mood:'Skip'}})).status()).toBe(204)
  return token
}
