import { DateField, ViewingFields, detailsOf } from './ViewingFields'
import { useLayoutEffect, useRef, useState, type FormEvent } from 'react'
import { AccountError } from './accountApi'
import { Rating, ratingInk, SavedParts, useRating } from './Rating'
import { Artwork } from './LogFilm'
import { getEntry, prettyDate, prompts, updateEntry, type Entry } from './viewing'

type Props = {
  handle: string
  entry: Entry
  close: () => void
  saved: (updated: Entry) => void
}

export default function EditViewing({handle, entry, close, saved}: Props) {
  const dialog = useRef<HTMLDialogElement>(null)
  const [base, setBase] = useState(entry)
  const rating = useRating(entry)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const [conflict, setConflict] = useState(false)
  const [uncertain, setUncertain] = useState(false)
  const score = rating.score
  const [date,setDate] = useState(entry.watchedOn)
  const [details,setDetails] = useState(()=>detailsOf(entry))
  const original = detailsOf(entry)
  // Omit fields that the user did not edit, including hidden and legacy values.
  const attributes = Object.fromEntries(prompts.filter(p=>details[p]!==original[p]).map(p=>[p,details[p].trim() || null]))
  const updates = {...attributes,...(date===entry.watchedOn ? {} : {watchedOn:date})}
  const dirty = Object.keys(updates).length>0
  const unchanged = !dirty && rating.matches(base) && !uncertain && !conflict

  useLayoutEffect(() => {
    const node = dialog.current!
    node.showModal()
    return () => node.close()
  }, [])

  async function submit(event: FormEvent) {
    event.preventDefault()
    if (busy || unchanged) return
    if (Number.isNaN(score)) {
      dialog.current?.querySelector<HTMLInputElement>('input[aria-invalid=true]')?.focus()
      return
    }
    setBusy(true)
    setMessage('')
    try {
      if (conflict) {
        const current = await getEntry(handle, entry.id)
        setBase(current)
        setConflict(false)
        setUncertain(false)
        if (!dirty && rating.matches(current)) saved(current)
        else setMessage('Your draft is still here. Review the latest score before saving.')
      } else {
        if (details.format.length>80) {setMessage('Shorten the format to 80 characters.');return}
        saved(await updateEntry(handle, base, rating.matches(base) ? updates : {...updates,...rating.payload}))
      }
    } catch (error) {
      const status = error instanceof AccountError ? error.status : 0
      if (status === 409) {
        setConflict(true)
        setMessage('This score changed elsewhere. Check the latest score to keep your draft.')
      } else if (status === 401 || status === 403) {
        setMessage('Sign back into this account in another tab, then retry here.')
      } else if (status === 404) {
        setMessage('This viewing is unavailable. Close the editor and refresh your diary.')
      } else if (status === 400) {
        setMessage('Check the date, rating and viewing details.')
      } else {
        setUncertain(true)
        setMessage('Could not confirm the update. Your draft is still here. Try again.')
      }
    } finally {
      setBusy(false)
    }
  }

  return <dialog className="log edit-score" ref={dialog} aria-labelledby="edit-title"
    onCancel={e => { e.preventDefault(); if (!busy) close() }}>
    <form onSubmit={submit}>
      <div className="log-head">
        <Artwork film={entry.film}/>
        <div>
          <p className="eyebrow">Edit viewing</p>
          <h2 id="edit-title">{entry.film.title}</h2>
          <p>Watched {prettyDate(entry.watchedOn)}</p>
        </div>
        <button type="button" className="dismiss" aria-label="Close editor" disabled={busy} onClick={close}>×</button>
      </div>
      <fieldset className="log-fields" disabled={busy}>
        <DateField value={date} change={setDate}/>
        <Rating rating={rating}/>
        <p className="last-score">Last saved <strong style={{color:ratingInk(base.score,base.aspects)}}>{base.score === null ? 'Unrated' : base.score.toFixed(1) + ' / 10'}</strong></p>
        {base.aspects && <SavedParts parts={base.aspects}/>}
        <div className="personal"><strong>Entry details</strong></div>
        <ViewingFields value={details} change={setDetails}/>
      </fieldset>
      <div className="log-bottom">
        {message && <p role="alert">{message}</p>}
        <button type="button" disabled={busy} onClick={close}>Cancel</button>
        <button type="submit" className="commit" disabled={busy || unchanged}>
          {busy ? 'Checking…' : conflict ? 'Check latest score' : uncertain ? 'Retry save' : 'Save changes'}
        </button>
      </div>
    </form>
  </dialog>
}
