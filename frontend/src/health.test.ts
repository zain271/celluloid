import { afterEach, describe, expect, it, vi } from 'vitest'
import { checkHealth } from './health'

afterEach(() => vi.unstubAllGlobals())

describe('connection indicator', () => {
  it('checks both live endpoints without serving a cached success', async () => {
    const signal = new AbortController().signal
    const request = vi.fn(async () => Response.json({ status: 'UP' }))
    vi.stubGlobal('fetch', request)
    expect(await checkHealth(signal)).toBe('ready')
    for (const name of ['liveness', 'readiness']) {
      expect(request).toHaveBeenCalledWith('/actuator/health/' + name, {
        cache: 'no-store',
        signal,
      })
    }
  })

  it.each([
    ['HTTP error', () => Response.json({ status: 'UP' }, { status: 503 })],
    ['negative status', () => Response.json({ status: 'DOWN' })],
    ['invalid JSON', () => new Response('<html>Gateway error</html>')],
    ['missing status', () => Response.json({})],
  ] as const)('reports unavailable on readiness %s while the API is live', async (_, response) => {
    vi.stubGlobal('fetch', async (path: string) =>
      path.endsWith('/liveness') ? Response.json({ status: 'UP' }) : response(),
    )
    expect(await checkHealth(new AbortController().signal)).toBe('unavailable')
  })

  it('reports offline when the API cannot be reached', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('Network error')))
    expect(await checkHealth(new AbortController().signal)).toBe('offline')
  })
})
