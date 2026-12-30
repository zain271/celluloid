import { scoped } from './scope'
export type Member = { handle: string; verified: true }
export type Preferences = { completed: boolean; mood: string | null }

export class AccountError extends Error {
  constructor(message: string, readonly status: number) {
    super(message)
  }
}

export async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  const response = await fetch(scoped('/api/v1/' + path), {
    cache: 'no-store', credentials: 'same-origin', signal: AbortSignal.timeout(20000), ...options,
  })
  if (!response.ok) {
    const problem = await response.json().catch(() => null)
    throw new AccountError(problem?.message ?? 'Unable to reach Celluloid. Please try again.', response.status)
  }
  const text = await response.text()
  return text ? JSON.parse(text) : undefined as T
}

export async function write<T>(path: string, method: string, body?: object, extra: Record<string, string> = {}) {
  const { token } = await request<{ token: string }>('session/csrf')
  return request<T>(path, {
    method, headers: { ...extra, 'Content-Type': 'application/json', 'X-CSRF-TOKEN': token },
    body: JSON.stringify(body),
  })
}

export const account = {
  current: () => request<Member>('session'),
  send: (email: string) => write<void>('registration/code', 'POST', { email }),
  register: (code: string, handle: string, password: string) =>
    write<void>('registration', 'POST', { code, handle, password }),
  login: (email: string, password: string) => write<Member>('session', 'POST', { email, password }),
  logout: () => write<void>('session', 'DELETE'),
  preferences: () => request<Preferences>('preferences'),
  save: (mood: string) => write<void>('preferences', 'PUT', { mood }),
}
