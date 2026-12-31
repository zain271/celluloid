import { useEffect, useRef, useState, type ReactNode } from 'react'
import { scoped } from './scope'
import { deleteEntry, prettyDate, type Entry } from './viewing'
import { AccountError } from './accountApi'

export function Disclosure({name,caption,children}:{name:string;caption:ReactNode;children:ReactNode}) {
  const node = useRef<HTMLDetailsElement>(null)
  return <details ref={node} className="disclosure"
    onBlur={event=>{if(event.relatedTarget && !event.currentTarget.contains(event.relatedTarget)) event.currentTarget.open=false}}
    onKeyDown={event=>{
      if(event.key==='Escape') {
        event.currentTarget.open=false
        node.current?.querySelector('summary')?.focus()
      }
    }} onToggle={event=>{
      if(event.currentTarget.open) {
        const popup = event.currentTarget.querySelector<HTMLElement>('.choices-pop')!
        const bounds = event.currentTarget.getBoundingClientRect()
        const width = popup.offsetWidth
        const right = Math.min(innerWidth-12,Math.max(width+12,bounds.right))
        popup.style.right = (bounds.right-right)+'px'
        const above = innerHeight-bounds.bottom < popup.offsetHeight+14 && bounds.top>popup.offsetHeight+14
        popup.style.top = above ? 'auto' : '100%'
        popup.style.bottom = above ? '100%' : 'auto'
        document.querySelectorAll<HTMLDetailsElement>('.disclosure[open]').forEach(other=>{
          if(other!==node.current) other.open=false
        })
      }
    }}>
    <summary aria-label={name}>{caption}</summary>
    <div className="choices-pop" onClick={e=>{
      if ((e.target as Element).closest('a,button') && node.current) {
        node.current.open=false
        node.current.querySelector('summary')?.focus()
      }
    }}>{children}</div>
  </details>
}

export function EntryActions({entry,edit,remove}:{entry:Entry;edit:()=>void;remove:()=>void}) {
  return <Disclosure name={'Viewing options for '+entry.film.title+', '+prettyDate(entry.watchedOn)} caption={
    <svg width="20" height="18" viewBox="0 0 20 18" fill="currentColor" aria-hidden="true">
      {[3,10,17].map(x=><circle key={x} cx={x} cy="9" r="1.7"/>)}
    </svg>}>
    <button onClick={edit}>Edit entry</button>
    <a href={scoped('/films/'+entry.film.tmdbId)}>View film</a>
    <a href={scoped('/diary?film='+entry.film.tmdbId)}>View all viewings</a>
    <button className="danger" onClick={remove}>Delete entry</button>
  </Disclosure>
}

export function DeleteDialog({entry,handle,close,done}:{entry:Entry;handle:string;close:()=>void;done:()=>void}) {
  const dialog=useRef<HTMLDialogElement>(null)
  const [busy,setBusy]=useState(false)
  const [error,setError]=useState('')
  useEffect(()=>{
    const el=dialog.current!
    el.showModal()
    return ()=>el.close()
  },[])
  async function confirm(){
    if(busy) return
    setBusy(true)
    try { await deleteEntry(handle,entry.id);done() }
    catch (err) {
      if(err instanceof AccountError && err.status===404) {done();return}
      setBusy(false)
      setError('Could not confirm deletion. Refresh your diary before trying again.')
    }
  }
  return <dialog className="end-demo erase" ref={dialog} aria-labelledby="delete-heading"
    onCancel={e=>{e.preventDefault();if(!busy)close()}}>
    <h2 id="delete-heading">Delete this viewing?</h2>
    <p>This permanently removes your entry for <em>{entry.film.title}</em> on {prettyDate(entry.watchedOn)}, including its rating and notes. Other viewings stay in your diary.</p>
    {error && <p role="alert">{error}</p>}
    <form onSubmit={e=>e.preventDefault()}>
      <button type="button" disabled={busy} onClick={close}>Cancel</button>
      <button type="button" className="danger" disabled={busy} onClick={confirm}>{busy?'Deleting…':'Delete viewing'}</button>
    </form>
  </dialog>
}
