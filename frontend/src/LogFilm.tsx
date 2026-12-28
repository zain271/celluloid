import { useEffect, useRef, useState, type CSSProperties, type FormEvent } from 'react'
import { AccountError } from './accountApi'
import { day, preference, prettyDate, prompts, readScore, remember, saveEntry, scoreColour, scoreInk,
  type Entry, type Prompt } from './viewing'
import type { Details, Film } from './films'

export function Private() {
  return <span className="only-me"><svg viewBox="0 0 20 20" width="15" height="15" fill="none"
    stroke="currentColor" strokeWidth="1.5" aria-hidden="true">
    <rect x="4" y="8" width="12" height="10" rx="2"/><path d="M6.5 8V6a3.5 3.5 0 0 1 7 0v2M10 12v2"/>
  </svg>Only you</span>
}

export function Artwork({film}: {film: Film}) {
  const [failed, setFailed] = useState(false)
  return film.posterUrl && !failed ? <img className="entry-art" src={film.posterUrl} referrerPolicy="no-referrer"
    alt="" loading="lazy" onError={() => setFailed(true)}/> :
    <span className="entry-art missing" role="img" aria-label="Poster unavailable">{film.title}</span>
}

export function Rating({raw, change}: {raw: string; change: (raw: string) => void}) {
  const score = readScore(raw)
  const invalid = Number.isNaN(score)
  const value = invalid ? null : score
  const style = {'--score': scoreColour(value), '--score-ink':scoreInk(value)} as CSSProperties
  function adjust(by: number) {
    change((Math.min(100, Math.max(0, Math.round((value ?? 0) * 10) + by)) / 10).toFixed(1))
  }
  return <section className="quick" data-perfect={score === 10} aria-label="Quick rating" style={style}>
    <div className="score-head">
      <div><label htmlFor="score">Quick score</label>
        {value === null && !invalid ? <span>Unrated</span> :
          <button type="button" className="clear-score" onClick={() => change('')}>Clear rating</button>}
      </div>
      <div className="numeric">
        <button type="button" aria-label="Decrease by 0.1" disabled={value === null || value <= 0} onClick={() => adjust(-1)}>−</button>
        <input type="text" inputMode="decimal" id="score" value={raw} placeholder="—" autoComplete="off"
          aria-invalid={invalid} aria-describedby={invalid ? 'score-problem' : undefined}
          onChange={e => change(e.target.value)} onFocus={e => e.currentTarget.select()}
          onBlur={() => {if (value !== null) change(value.toFixed(1))}}/>
        <span>/ 10</span>
        <button type="button" aria-label="Increase by 0.1" disabled={value === 10} onClick={() => adjust(1)}>+</button>
      </div>
    </div>
    <div className={'scale' + (value === null ? ' blank' : '')}>
      <div className="ticks" aria-hidden="true">
        {Array.from({length:101},(_,i) => <i key={i} style={{background:scoreColour(i / 10)}}/>)}
      </div>
      <input type="range" min="0" max="10" step="0.1" value={value ?? 0} aria-label="Adjust score"
        aria-valuetext={value === null ? 'Unrated' : value.toFixed(1) + ' out of 10'}
        onChange={e => change(Number(e.target.value).toFixed(1))}
        onClick={e => {if (value === null) change(Number(e.currentTarget.value).toFixed(1))}}
        onKeyDown={e => {if (e.key === 'Home') change('0.0')}}/>
    </div>
    <div className="marks" aria-hidden="true">{[0,2,4,6,8,10].map(n => <span key={n}>{n}</span>)}</div>
    {invalid && <p role="alert" id="score-problem">Enter 0 to 10 with at most one decimal place.</p>}
  </section>
}

const labels: Record<Prompt,string> = {mood:'Feeling', note:'Private note', format:'Format', cut:'Film cut'}
const ideas = {
  mood: ['Dreamlike','Melancholic','Comforting','Unsettling','Exhilarating','Bittersweet','Haunting','Hopeful'],
  format: ['Cinema','IMAX','Streaming','Blu-ray','DVD','35 mm','70 mm'],
  cut: ['Theatrical','Director’s cut','Extended','Final cut'],
}
type Props = {film: Details; handle: string; close: () => void; success: (entry: Entry) => void}
export default function LogFilm({film, handle, close, success}: Props) {
  const dialog = useRef<HTMLDialogElement>(null)
  const [date, setDate] = useState(() => day())
  const [raw, setRaw] = useState('')
  const [showScore, setShowScore] = useState(() => preference(handle,'quick-score','yes') === 'yes')
  const [fields, setFields] = useState(() => prompts.filter(p =>
    preference(handle, 'log-fields', 'mood,note').split(',').includes(p)))
  const [details, setDetails] = useState({mood:'',note:'',format:'',cut:''})
  const [custom, setCustom] = useState(false)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const [uncertain, setUncertain] = useState(false)
  const [discard, setDiscard] = useState(false)
  const intent = useRef({body:'', key:''})
  const score = showScore ? readScore(raw) : null
  useEffect(() => {
    const node = dialog.current!
    node.showModal()
    return () => node.close()
  }, [])
  function cancel() {
    if (busy) return
    if (raw || date !== day() || Object.values(details).some(Boolean) || uncertain) setDiscard(true)
    else close()
  }
  function toggle(field: Prompt) {
    const next = fields.includes(field) ? fields.filter(p => p !== field) : [...fields, field]
    setFields(next)
    remember(handle, 'log-fields', next.join(','))
  }
  async function submit(e: FormEvent) {
    e.preventDefault()
    if (busy || discard || Number.isNaN(score) || !date) return
    const optional = (name: Prompt) => fields.includes(name) ? details[name].trim() || null : null
    const draft = {tmdbId: film.tmdbId, watchedOn: date, score, mood: optional('mood'), note: optional('note'),
      format: optional('format'), cut: optional('cut')}
    const body = JSON.stringify(draft)
    if (body !== intent.current.body) intent.current = {body, key:crypto.randomUUID()}
    setBusy(true)
    setMessage('')
    try {
      const saved = await saveEntry(handle, draft, intent.current.key)
      success(saved)
    } catch (error) {
      setBusy(false)
      if (!(error instanceof AccountError) || error.status >= 500) {
        setUncertain(true)
        setMessage('Save unconfirmed. Retry this entry safely with the same details.')
      } else if (error.status === 401 || error.status === 403) {
        setMessage('Session changed. Sign in to this account in a second tab, then retry here.')
      } else setMessage(error.message)
    }
  }
  return <dialog className="log" aria-labelledby="log-title" ref={dialog}
    onCancel={e => {e.preventDefault(); cancel()}}>
    <form onSubmit={submit}>
      <div className="log-head">
        {film.backdropUrl && <img className="wash" alt="" referrerPolicy="no-referrer" src={film.backdropUrl}
          onError={e => {e.currentTarget.hidden = true}}/>}
        <Artwork film={film}/>
        <div><p className="eyebrow">Log film</p><h2 id="log-title">{film.title}</h2>
          <p>{[film.releaseYear, film.genres[0]].filter(Boolean).join(' · ')}</p></div>
        <button disabled={busy} type="button" className="dismiss" aria-label="Close log" onClick={cancel}>×</button>
      </div>
      {discard ? <div className="discard">
        <h3>{uncertain ? 'Leave this save unconfirmed?' : 'Discard this entry?'}</h3>
        <p>{uncertain ? 'Check your diary before logging again. This save may have reached the server.' :
          'Your unsaved details will be lost.'}</p>
        <button type="button" className="commit" onClick={() => setDiscard(false)}>Keep writing</button>
        <button type="button" onClick={close}>{uncertain ? 'Leave' : 'Discard'}</button>
      </div> : <>
        <fieldset className="log-fields" disabled={busy || uncertain}>
          <div className="when">
            <label htmlFor="watched">Watched on</label>
            <div>{[0,-1].map(n => <button key={n} type="button" aria-pressed={date === day(n)}
              onClick={() => setDate(day(n))}>{n === 0 ? 'Today' : 'Yesterday'}</button>)}
              <input id="watched" type="date" min="0001-01-01" max="9999-12-31" required value={date}
                onChange={e => setDate(e.target.value)}/>
            </div>
          </div>
          {showScore && <Rating raw={raw} change={setRaw}/>}
          <div className="personal">
            <strong>Entry details</strong>
            <button type="button" aria-expanded={custom} onClick={() => setCustom(!custom)}>
              {custom ? 'Done' : 'Customize fields'}</button>
          </div>
          {custom && <div className="choices21">
            <p>Choose what to show each time on this browser. Hidden fields stay out of this save.</p>
            <button type="button" aria-pressed={showScore} onClick={() => {
              remember(handle,'quick-score',showScore ? 'no' : 'yes')
              setShowScore(!showScore)
            }}>{showScore ? '✓ ' : '+ '}Quick score</button>
            {prompts.map(p => <button type="button" key={p} aria-pressed={fields.includes(p)}
              onClick={() => toggle(p)}>{fields.includes(p) ? '✓ ' : '+ '}{labels[p]}</button>)}
          </div>}
          {prompts.filter(p => fields.includes(p)).map(p => <div key={p} className="optional">
            <label htmlFor={'log-'+p}>{p === 'mood' ? 'How did it leave you?' : labels[p]}</label>
            {p === 'note' ? <textarea id="log-note" rows={2} maxLength={4000} value={details.note}
                placeholder="A moment you want to remember…" onChange={e => setDetails({...details,note:e.target.value})}/> :
              <><input id={'log-'+p} list={'ideas-'+p} maxLength={p === 'cut' ? 100 : 80} value={details[p]}
                placeholder={p === 'mood' ? 'Pick a feeling or write your own' : ideas[p].slice(0,3).join(', ') + '…'}
                onChange={e => setDetails({...details,[p]:e.target.value})}/>
              <datalist id={'ideas-'+p}>{ideas[p].map(item => <option key={item} value={item}/>)}</datalist></>}
          </div>)}
        </fieldset>
        <div className="log-bottom">
          {message && <p role="alert">{message}</p>}
          <Private/>
          <button className="commit" disabled={busy || Number.isNaN(score) || !date}>
            {busy ? 'Saving…' : uncertain ? 'Retry save' : 'Save to diary'}</button>
        </div>
      </>}
    </form>
  </dialog>
}

export function LogAction({film, handle}: {film: Details; handle: string}) {
  const [open,setOpen] = useState(false)
  const [saved,setSaved] = useState<Entry>()
  return <>
    <button className="gold" onClick={() => setOpen(true)}>＋ Log film</button>
    {open && <LogFilm film={film} handle={handle} close={() => setOpen(false)}
      success={entry => { setSaved(entry); setOpen(false) }}/>}
    {saved && <p className="saved" role="status">Saved privately · {prettyDate(saved.watchedOn)} · <a href="/diary">Open diary →</a></p>}
  </>
}
