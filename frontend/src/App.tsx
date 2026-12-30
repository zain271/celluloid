import { inDemo } from './scope'
import { Access, TryDemo } from './Demo'
import { useEffect, useRef, useState, type FormEvent } from 'react'
import { account, AccountError, type Member } from './accountApi'
import Catalogue from './Catalogue'
import StatusPage from './StatusPage'

type Page = 'start' | 'login' | 'join' | 'confirm' | 'mood' | 'home'
const moods = ['Dreamlike', 'Comforting', 'Unsettling', 'Melancholic']

function Still() {
  return (
    <aside className="still" aria-label="Last Light, an illustrated coastal sunset">
      <div className="signature">
        Celluloid
      </div>
      <div className="credit"><span>01</span> Last Light <i /> 35 mm</div>
    </aside>
  )
}

function Password({ creating }: { creating: boolean }) {
  const [visible, setVisible] = useState(false)
  return <>
    <label htmlFor="password">Password</label>
    <div className="password">
      <input id="password" name="password" type={visible ? 'text' : 'password'}
        autoComplete={creating ? 'new-password' : 'current-password'}
        minLength={creating ? 12 : 1} maxLength={128} required
        placeholder={creating ? 'At least 12 characters' : 'Enter your password'} />
      <button type="button" className="eye" aria-label={visible ? 'Hide password' : 'Show password'}
        onClick={() => setVisible(!visible)}>
        <svg viewBox="0 0 24 24" width="20" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true">
          <path d="M2 12Q12 -3 22 12Q12 27 2 12Z"/><circle cx="12" cy="12" r="3"/>
          {visible && <path d="M3 3L21 21"/>}
        </svg>
      </button>
    </div>
  </>
}

function Entry() {
  const [page, setPage] = useState<Page>('start')
  const [member, setMember] = useState<Member | null>(null)
  const [email, setEmail] = useState('')
  const [mood, setMood] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [note, setNote] = useState('')
  const heading = useRef<HTMLHeadingElement>(null)

  function go(next: Page, notice = '') {
    setError('')
    setNote(notice)
    if (next === 'home' && location.pathname === '/') history.replaceState(null, '', '/films')
    if (next !== 'home') document.title = 'Celluloid · A personal film diary'
    setPage(next)
  }

  async function enter(user: Member) {
    const preferences = await account.preferences()
    setMember(user)
    setEmail('')
    setMood(preferences.mood)
    go(preferences.completed ? 'home' : 'mood')
  }

  useEffect(() => {
    let active = true
    account.current().then(user => { if (active) return enter(user) }).catch(reason => {
      if (!active) return
      let demoResult = null
      try {
        demoResult = sessionStorage.getItem('demo-result')
        sessionStorage.removeItem('demo-result')
      } catch { /* The notice is optional. */ }
      go(location.pathname === '/' ? 'login' : 'home',
        demoResult === 'ended' ? 'Your demo diary has been erased.' :
        demoResult === 'expired' ? 'Your demo has expired. Start again with a fresh diary.' : '')
      if (reason.status !== 401) setError('Connection interrupted. Refresh to try again.')
    })
    return () => { active = false }
  }, [])

  useEffect(() => { heading.current?.focus({ preventScroll: true }) }, [page])

  async function run(task: () => Promise<void>) {
    setBusy(true)
    setError('')
    setNote('')
    try {
      await task()
    } catch (reason) {
      if (reason instanceof AccountError && reason.status === 401 && member) {
        setMember(null)
        setMood(null)
        go('login', 'Session expired. Please sign in again.')
      } else {
        setError(reason instanceof AccountError ? reason.message : 'Connection interrupted. Please try again.')
      }
    } finally {
      setBusy(false)
    }
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const data = new FormData(event.currentTarget)
    const value = (field: string) => String(data.get(field) ?? '')
    void run(async () => {
      if (page === 'join') {
        await account.send(email.trim())
        go('confirm')
      } else if (page === 'confirm') {
        await account.register(value('code'), value('handle'), value('password'))
        go('login', 'Account created. Sign in to get started.')
      } else {
        await enter(await account.login(email.trim(), value('password')))
      }
    })
  }

  function signOut() {
    void run(async () => {
      await account.logout()
      history.replaceState(null, '', '/')
      setMember(null)
      setMood(null)
      go('login', 'You’ve signed out.')
    })
  }

  function choose(choice: string) {
    void run(async () => {
      await account.save(choice)
      setMood(choice === 'Skip' ? null : choice)
      go('home')
    })
  }

  if (page === 'home') return <Catalogue handle={member?.handle} mood={mood} busy={busy} error={error}
    signIn={() => go('login')} signOut={signOut} editMood={() => go('mood')}/>

  const login = page === 'login'
  const creating = page === 'confirm'
  return (
    <main className="spread">
      <Still />
      <section className="panel" aria-busy={busy}>
        <nav aria-label="Account">
          {member ? <button onClick={signOut} disabled={busy}>Sign out</button>
            : page !== 'start' && <button onClick={() => go('home')} disabled={busy}>
                Continue as guest <span aria-hidden="true">↗</span>
              </button>}
        </nav>
        <div className="sheet" key={page}>
          <p className="eyebrow">{page === 'mood' ? 'Your taste' : 'A personal film diary'}</p>
          <h1 ref={heading} tabIndex={-1}>{({
            start: 'Celluloid', login: 'Welcome back.', join: 'Join Celluloid.',
            confirm: 'Check your inbox.', mood: 'Pick a mood.',
          })[page]}</h1>
          {note && <p className="notice" role="status">{note}</p>}
          {error && <p role="alert">{error}</p>}
          {(login || page === 'join' || creating) && <>
            <p className="lede">{login ? 'Sign in to your film diary.' : creating
              ? 'Follow the instructions sent to ' + email + '. Codes expire in 10 minutes.'
              : 'We’ll send a code to verify your email before you choose a handle and password.'}</p>
            <form onSubmit={submit}>
              <fieldset disabled={busy}>
                {creating ? <>
                  <label htmlFor="code">Verification code</label>
                  <input id="code" name="code" required autoComplete="one-time-code" inputMode="numeric"
                    pattern="[0-9]{8}" maxLength={8} placeholder="8 digits"/>
                  <label htmlFor="handle">Handle</label>
                  <input id="handle" name="handle" required autoComplete="username" pattern="[a-zA-Z0-9_]{3,24}"
                    maxLength={24} placeholder="3–24 letters, numbers or underscores"/>
                </> : <>
                  <label htmlFor="email">Email address</label>
                  <input id="email" name="email" required autoComplete={login ? 'username' : 'email'}
                    type="email" placeholder="you@example.com" value={email}
                    onChange={event => setEmail(event.target.value)} maxLength={254}/>
                </>}
                {(login || creating) && <Password creating={creating}/>}
                <button className="primary" type="submit">
                  {busy ? 'Please wait…' : login ? 'Sign in' : creating ? 'Create account' : 'Send code'}
                  <span aria-hidden="true">→</span>
                </button>
              </fieldset>
            </form>
            {login && <TryDemo disabled={busy}/> }
            {creating && <button className="resend" disabled={busy} onClick={() => void run(async () => {
              await account.send(email.trim())
              setNote('Email sent. Use the latest code.')
            })}>Resend code</button>}
            <p className="alternate">{login ? 'New to Celluloid?' : 'Already a member?'}{' '}
              <button disabled={busy} onClick={() => go(login ? 'join' : 'login')}>
                {login ? 'Create account' : 'Sign in'}
              </button>
            </p>
          </>}
          {page === 'mood' && <>
            <p className="lede">What feeling do you look for in a film? Save a starting point for your diary.</p>
            <div className="choices">{moods.map(item =>
              <button key={item} aria-pressed={mood === item} disabled={busy} onClick={() => choose(item)}>{item}</button>)}</div>
            <button disabled={busy} onClick={() => member && choose('Skip')}>Skip for now</button>
          </>}
        </div>
      </section>
    </main>
  )
}

export default function App() {
  return location.pathname === '/status' ? <StatusPage/> : inDemo ? <Access artwork={<Still/>}/> : <Entry/>
}
