import { useEffect, useRef, useState, type ReactNode } from 'react'
import Catalogue from './Catalogue'
import { AccountError, request, write } from './accountApi'
import './demo.css'

type Visit = {handle:string | null; remainingMs:number}
type Mode = Visit & {demo:boolean}

// Only the combined host exposes a demo API. A missing demo must never block login.
export function TryDemo({disabled}:{disabled:boolean}) {
  const [mode,setMode] = useState<Mode>()
  const [busy,setBusy] = useState(false)
  const [error,setError] = useState('')
  useEffect(() => {
    const controller = new AbortController()
    fetch('/demo/api/v1/access',{cache:'no-store',signal:controller.signal})
      .then(response => response.ok ? response.json() : null)
      .then(data => { if (data?.demo === true && !controller.signal.aborted) setMode(data) })
      .catch(() => {})
    return () => controller.abort()
  },[])
  async function start() {
    setBusy(true)
    setError('')
    try {
      const options = {cache:'no-store', signal:AbortSignal.timeout(20000)} as const
      const csrf = await fetch('/demo/api/v1/session/csrf',options)
      if (!csrf.ok) throw new Error()
      const {token} = await csrf.json()
      const result = await fetch('/demo/api/v1/demo',{...options,method:'POST',headers:{'X-CSRF-TOKEN':token}})
      if (!result.ok || !(await result.json()).handle) throw new Error()
      location.assign('/demo/films')
    } catch {
      setBusy(false)
      setError('The demo is unavailable. Try again shortly or continue as a guest.')
    }
  }
  if (!mode) return null
  return <div className="demo-choice">
    <div className="demo-or" aria-hidden="true">or</div>
    <button type="button" disabled={disabled || busy} onClick={start} aria-describedby="demo-info">
      <svg aria-hidden="true" width="17" height="17" viewBox="0 0 20 20" fill="none">
        <path d="M5 3.7Q5 2 6.6 3L17 9Q18.5 10 17 11L6.6 17Q5 18 5 16.3Z" stroke="currentColor" strokeWidth="1.6"/>
      </svg>
      {busy ? 'Opening diary…' : mode.handle ? 'Resume demo' : 'Try demo'}
    </button>
    <p id="demo-info">Temporary diary · 30 minutes · No sign-up</p>
    {error && <p role="alert">{error}</p>}
  </div>
}

function leave(reason:'ended'|'expired') {
  try { sessionStorage.setItem('demo-result',reason) } catch { /* Storage may be disabled. */ }
  location.replace('/')
}

export function Access({artwork}:{artwork:ReactNode}) {
  const [mode,setMode] = useState<Mode>()
  const [failed,setFailed] = useState(false)
  useEffect(() => {
    const controller = new AbortController()
    request<Mode>('access',{signal:AbortSignal.any([controller.signal,AbortSignal.timeout(15000)])})
      .then(data => {if (!controller.signal.aborted) setMode(data)})
      .catch(() => {if (!controller.signal.aborted) setFailed(true)})
    return () => controller.abort()
  },[])
  if (failed) return <main className="spread">{artwork}<div className="sheet">
    <h1>Connection interrupted</h1><button className="primary" onClick={() => location.reload()}>Try again</button>
  </div></main>
  if (!mode) return <main className="spread" aria-busy="true">{artwork}<div className="sheet" /></main>
  if (!mode.demo || !mode.handle || !mode.remainingMs) return <Expired/>
  return <Demo initial={mode}/>
}

function Expired() {
  useEffect(() => leave('expired'),[])
  return null
}

function Demo({initial:visit}:{initial:Visit}) {
  const [busy,setBusy] = useState(false)
  const [error,setError] = useState('')
  const [minutes,setMinutes] = useState(Math.ceil(visit.remainingMs/60000))
  const dialog = useRef<HTMLDialogElement>(null)
  const channel = useRef<BroadcastChannel | null>(null)
  useEffect(() => {
    if (!('BroadcastChannel' in window)) return
    const bus = new BroadcastChannel('celluloid-demo')
    channel.current = bus
    bus.onmessage = () => location.reload()
    return () => {bus.close(); channel.current = null}
  },[])
  useEffect(() => {
    const end = Date.now() + visit.remainingMs
    function tick() {
      const left = end - Date.now()
      if (left <= 0) leave('expired')
      else setMinutes(Math.ceil(left/60000))
    }
    tick()
    const timer = window.setInterval(tick,1000)
    document.addEventListener('visibilitychange',tick)
    return () => {clearInterval(timer); document.removeEventListener('visibilitychange',tick)}
  },[visit])

  async function change() {
    if (busy) return
    setBusy(true)
    setError('')
    try {
      await write('demo','DELETE',undefined,{'X-Expected-Handle':visit.handle!})
      channel.current?.postMessage('changed')
      leave('ended')
    } catch (err) {
      if (err instanceof AccountError && [401,403,409].includes(err.status)) location.reload()
      else setError(err instanceof AccountError && err.status === 429
        ? 'The demo is busy. Try again in a minute.' : 'Couldn’t reach your diary. Please try again.')
    } finally {setBusy(false)}
  }

  return <>
    <Catalogue handle={visit.handle!} busy={busy} error={error} mood={null} demoMinutes={minutes}
      editMood={() => {}} signIn={() => location.reload()} signOut={() => dialog.current?.showModal()}/>
    <dialog className="end-demo" ref={dialog} aria-labelledby="erase-title">
      <h2 id="erase-title">End this demo?</h2>
      <p>This will erase your entries, ratings and notes from this session across all open tabs.</p>
      <form method="dialog">
        <button autoFocus>Keep exploring</button>
        <button type="button" onClick={() => {dialog.current?.close(); void change()}}>Erase &amp; end demo</button>
      </form>
    </dialog>
  </>
}
