import { useEffect, useState } from 'react'
import { checkHealth, type Result } from './health'

type Status = Result | 'checking'

const messages: Record<Status, string> = {
  checking: 'Checking the API and database…',
  ready: 'Spring Boot is connected to PostgreSQL.',
  unavailable: 'The API is running but not ready. Check PostgreSQL and the API logs.',
  offline: 'No response from the API. Start Spring Boot on port 8080 and retry.',
}

export default function App() {
  const [grain, setGrain] = useState(true)
  const [status, setStatus] = useState<Status>('checking')
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    const controller = new AbortController()
    const signal = AbortSignal.any([controller.signal, AbortSignal.timeout(8000)])
    checkHealth(signal).then((result) => {
      if (!controller.signal.aborted) setStatus(result)
    })
    return () => controller.abort()
  }, [attempt])

  function retry() {
    setStatus('checking')
    setAttempt((n) => n + 1)
  }

  return (
    <main>
      <header>
        <div className="edition">
          <svg width="28" height="28" viewBox="0 0 32 32" aria-hidden="true">
            <g fill="none" stroke="currentColor" strokeWidth="1.7">
              <circle cx="16" cy="16" r="14" />
              <circle cx="16" cy="16" r="1" />
              {[0, 72, 144, 216, 288].map((angle) => (
                <circle key={angle} cx="16" cy="8" r="3" transform={'rotate(' + angle + ' 16 16)'} />
              ))}
            </g>
          </svg>
          Local preview
        </div>
        <button className="grain" aria-pressed={grain} onClick={() => setGrain(!grain)}>
          Film grain <span aria-hidden="true" />
        </button>
      </header>
      <section className={grain ? 'frame textured' : 'frame'} aria-labelledby="brand">
        <div>
          <h1 id="brand">Celluloid</h1>
          <p>A personal film diary</p>
        </div>
        <span className="caption" aria-hidden="true">01 &nbsp; / &nbsp; Last Light</span>
      </section>
      <section className="health" aria-labelledby="health-title">
        <div>
          <h2 id="health-title">Local environment</h2>
          <p role="status" data-state={status}>{messages[status]}</p>
        </div>
        <button className="retry" disabled={status === 'checking'} onClick={retry}>
          <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor"
            strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M21 4v6h-6M21 10a9 9 0 1 0-2.6 8.3" />
          </svg>
          Check again
        </button>
      </section>
    </main>
  )
}
