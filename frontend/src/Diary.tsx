import { scoped } from './scope'
import { perfect } from './weights'
import { ratingInk, SavedParts } from './Rating'
import { useEffect, useState, type CSSProperties } from 'react'
import { AccountError } from './accountApi'
import { EntryActions, DeleteDialog } from './DiaryActions'
import EditViewing from './EditScore'
import { getEntry, listEntries, preference, prettyDate, remember, type Entry } from './viewing'
import { Artwork, Private } from './LogFilm'

function Viewing({entry, grid, edit, remove}: {entry:Entry; grid:boolean; edit: () => void; remove:()=>void}) {
  const {film,watchedOn,note,mood,format,cut,score} = entry
  const label = score === null ? 'Unrated' : score.toFixed(1)
  const extras = [mood, format, cut].filter(Boolean)
  return <article className="viewing">
    <a href={scoped('/films/' + film.tmdbId)} aria-label={'Open ' + film.title + (film.releaseYear ? ' ' + film.releaseYear : '')}>
      <Artwork film={film}/>
    </a>
    <div className="viewing-copy">
      <a className="entry-link" href={scoped('/diary?entry=' + entry.id)} title="Open this viewing">
        <time dateTime={watchedOn}>{prettyDate(watchedOn)}</time>
      </a>
      {entry.viewingNumber>1 && <span className="rewatch">↻ Viewing {entry.viewingNumber}</span>}
      <h3><a href={scoped('/films/' + film.tmdbId)}>{film.title}</a> <small>{film.releaseYear}</small></h3>
      {!grid && extras.length > 0 && <p className="tags">{extras.join('  ·  ')}</p>}
      {!grid && note && <details className="extra"><summary>Private note</summary><p className="memory">{note}</p></details>}
      {entry.aspects && <SavedParts parts={entry.aspects}/>}
    </div>
    <div className="entry-actions">
    <button className="edit-rating" type="button" onClick={edit} aria-haspopup="dialog"
      title={score === null ? 'Add score' : 'Edit score'}
      aria-label={(score === null ? 'Add score' : 'Edit score') + ' for ' + film.title + ', ' + prettyDate(watchedOn) + ', ' + label}>
      <span data-perfect={perfect(score,entry.aspects)} className={'badge' + (score === null ? ' no-score' : '')}
        style={{'--score-ink':ratingInk(score,entry.aspects)} as CSSProperties}>
        {label}{score !== null && <small> / 10</small>}
      </span>
    </button>
    <EntryActions entry={entry} edit={edit} remove={remove}/>
    </div>
    {grid && (note || extras.length > 0) && <details className="extra">
      <summary>Entry details</summary>
      {extras.length > 0 && <p className="tags">{extras.join(' · ')}</p>}
      {note && <p className="memory">{note}</p>}
    </details>}
  </article>
}

export default function Diary({handle, url}: {handle:string; url:string}) {
  const params = new URL(url).searchParams
  const entryId = params.get('entry')
  const [editing, setEditing] = useState<Entry>()
  const [deleting,setDeleting] = useState<Entry>()
  const [notice, setNotice] = useState('')
  function saved(updated: Entry) {
    setResult(current => current && {...current, items:current.items.map(item => item.id === updated.id ? updated : item)})
    setEditing(undefined)
    setNotice('Changes saved')
    if (editing?.watchedOn !== updated.watchedOn) {
      if (!entryId && page>1) location.replace(scoped('/diary?entry='+updated.id))
      else setRetry(n=>n+1)
    }
  }
  function removed() {
    setDeleting(undefined)
    if(entryId || (page>1 && items.length===1)) {
      location.replace(scoped('/diary'+(filmId?'?film='+filmId:'')))
      return
    }
    setNotice('Viewing deleted')
    setRetry(n=>n+1)
  }
  const filmId = Number(params.get('film')) || undefined
  const page = Math.max(1, Number(params.get('page')) || 1)
  const [grid, setGrid] = useState(() => preference(handle, 'layout', 'journal') === 'posters')
  const [result,setResult] = useState<Awaited<ReturnType<typeof listEntries>>>()
  const [error,setError] = useState('')
  const [retry,setRetry] = useState(0)
  useEffect(() => {
    const abort = new AbortController()
    const load = entryId === null ? listEntries(handle,page,filmId,abort.signal)
      : !/^[1-9][0-9]{0,18}$/.test(entryId) ? Promise.reject(new AccountError('Viewing not found.',404))
      : getEntry(handle,entryId,abort.signal).then(entry => ({items:[entry],page:1,hasMore:false}))
    load.then(data => {
      if (!abort.signal.aborted) setResult(data)
    }).catch(reason => {
      if (!abort.signal.aborted) setError(reason instanceof AccountError ? reason.message : 'Your diary could not be loaded.')
    })
    return () => abort.abort()
  },[page,filmId,entryId,handle,retry])
  useEffect(()=>{
    function outside(e:Event) {
      document.querySelectorAll<HTMLDetailsElement>('.disclosure[open]').forEach(node=>{
        if(!node.contains(e.target as Node)) node.open=false
      })
    }
    document.addEventListener('pointerdown',outside)
    return ()=>document.removeEventListener('pointerdown',outside)
  },[])
  const items = result?.items ?? []
  const path = (n:number) => '/diary?page=' + n + (filmId ? '&film=' + filmId : '')
  const groups = new Map<string,Entry[]>()
  for (const entry of items) {
    const month = prettyDate(entry.watchedOn,'month')
    if (!groups.has(month)) groups.set(month,[])
    groups.get(month)!.push(entry)
  }
  return <section className="diary">
    <div className="diary-heading">
      <div><Private/><h1>{entryId !== null ? 'Diary entry' : filmId ? 'Viewing history' : 'My diary'}</h1></div>
      <div className="layout"  role="group" aria-label="Diary layout">
        {['Journal','Posters'].map(name => <button key={name} type="button" aria-pressed={grid === (name === 'Posters')}
          onClick={() => {setGrid(name === 'Posters'); remember(handle,'layout',name.toLowerCase())}}>{name}</button>)}
      </div>
    </div>
    {deleting && <DeleteDialog entry={deleting} handle={handle} close={()=>setDeleting(undefined)} done={removed}/>}
    {editing && <EditViewing handle={handle} entry={editing} close={() => setEditing(undefined)} saved={saved}/>}
    {notice && <p className="saved score-saved" role="status" onAnimationEnd={() => setNotice('')}>{notice}</p>}
    {(entryId !== null || filmId) && <a className="back" href={scoped('/diary')}>← All entries</a>}
    {error ? <div className="catalogue-message" role="alert"><p>{error}</p>
      <button onClick={() => {setError(''); setRetry(retry+1)}}>Try again</button></div> :
      !result ? <p role="status" className="loading">Loading your diary…</p> :
      items.length === 0 ? <div className="catalogue-message">
        <h2>{filmId || page > 1 ? 'No viewings here yet.' : 'What did you watch?'}</h2>
        <p>Open a film and choose Log film to keep a private entry.</p>
        <a href={scoped(filmId ? '/films/'+filmId : '/films')}>{filmId ? 'Return to film' : 'Find a film'} →</a>
      </div> : Array.from(groups,([month, entries]) =>
        <section key={month} className="month">
          <h2>{month}</h2>
          <div className={grid ? 'poster-journal' : 'journal'}>
            {entries.map(entry => <Viewing key={entry.id} entry={entry} grid={grid} remove={()=>setDeleting(entry)} edit={() => {setNotice(''); setEditing(entry)}}/>)}
          </div>
        </section>)}
    {entryId === null && result && (page > 1 || result.hasMore) && <nav aria-label="Diary pages" className="pages">
      {page > 1 && <a href={scoped(path(page-1))}>← Newer</a>}
      <span>Page {page}</span>
      {result.hasMore && <a href={scoped(path(page+1))}>Older →</a>}
    </nav>}
  </section>
}
