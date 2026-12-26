type Probe = 'liveness' | 'readiness'
export type Result = 'ready' | 'unavailable' | 'offline'

async function probe(name: Probe, signal: AbortSignal): Promise<boolean> {
  const response = await fetch('/actuator/health/' + name, {
    cache: 'no-store',
    signal,
  })
  if (!response.ok) return false
  const body: unknown = await response.json()
  return typeof body === 'object' && body !== null && 'status' in body && body.status === 'UP'
}

export async function checkHealth(signal: AbortSignal): Promise<Result> {
  const [live, ready] = await Promise.allSettled([
    probe('liveness', signal),
    probe('readiness', signal),
  ])
  if (ready.status === 'fulfilled' && ready.value) return 'ready'
  // A running process can lose its database connection.
  if (live.status === 'fulfilled' && live.value) return 'unavailable'
  return 'offline'
}
