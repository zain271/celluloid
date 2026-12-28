import { useEffect, useState, type CSSProperties } from 'react'
import { AccountError } from './accountApi'
import { listEntries, preference, prettyDate, remember, scoreColour, type Entry } from './viewing'
import { Artwork, Private } from './LogFilm'

function Viewing({entry, grid}: {entry:Entry; grid:boolean}) {
  const {film,watchedOn,note,mood,format,cut,score} = entry
  const label = score === null ? 'Unrated' : score.toFixed(1)
  const extras = [mood, format, cut].filter(Boolean)
  return <article className="viewing">
    <a href={'/films/' + film.tmdbId} aria-label={'Open ' + film.title + (film.releaseYear ? ' ' + film.releaseYear : '')}>
      <Artwork film={film}/>
    </a>
    <div className="viewing-copy">
      <time dateTime={watchedOn}>{prettyDate(watchedOn)}</time>
      <h3><a href={'/films/' + film.tmdbId}>{film.title}</a> <small>{film.releaseYear}</small></h3>
      {!grid && extras.length > 0 && <p className="tags">{extras.join('  ·  ')}</p>}
      {!grid && note && <p className="memory">{note}</p>}
    </div>
    <div data-perfect={score === 10} className={'badge' + (score === null ? ' no-score' : '')} style={{'--score':scoreColour(score)} as CSSProperties}>
      {label}{score !== null && <small> / 10</small>}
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
  const filmId = Number(params.get('film')) || undefined
  const page = Math.max(1, Number(params.get('page')) || 1)
  const [grid, setGrid] = useState(() => preference(handle, 'layout', 'journal') === 'posters')
  const [result,setResult] = useState<Awaited<ReturnType<typeof listEntries>>>()
  const [error,setError] = useState('')
  const [retry,setRetry] = useState(0)
  useEffect(() => {
    const abort = new AbortController()
    listEntries(handle,page,filmId,abort.signal).then(data => {
      if (!abort.signal.aborted) setResult(data)
    }).catch(reason => {
      if (!abort.signal.aborted) setError(reason instanceof AccountError ? reason.message : 'Your diary could not be loaded.')
    })
    return () => abort.abort()
  },[page,filmId,handle,retry])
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
      <div><Private/><h1>{filmId ? 'Viewing history' : 'My diary'}</h1></div>
      <div className="layout" role="group" aria-label="Diary layout">
        {['Journal','Posters'].map(name => <button key={name} type="button" aria-pressed={grid === (name === 'Posters')}
          onClick={() => {setGrid(name === 'Posters'); remember(handle,'layout',name.toLowerCase())}}>{name}</button>)}
      </div>
    </div>
    {filmId && <a className="back" href="/diary">← All entries</a>}
    {error ? <div className="catalogue-message" role="alert"><p>{error}</p>
      <button onClick={() => {setError(''); setRetry(retry+1)}}>Try again</button></div> :
      !result ? <p role="status" className="loading">Loading your diary…</p> :
      items.length === 0 ? <div className="catalogue-message">
        <h2>{filmId || page > 1 ? 'No viewings here yet.' : 'What did you watch?'}</h2>
        <p>Open a film and choose Log film to keep a private entry.</p>
        <a href={filmId ? '/films/'+filmId : '/films'}>{filmId ? 'Return to film' : 'Find a film'} →</a>
      </div> : Array.from(groups,([month, entries]) =>
        <section key={month} className="month">
          <h2>{month}</h2>
          <div className={grid ? 'poster-journal' : 'journal'}>
            {entries.map(entry => <Viewing key={entry.id} entry={entry} grid={grid}/>)}
          </div>
        </section>)}
    {result && (page > 1 || result.hasMore) && <nav aria-label="Diary pages" className="pages">
      {page > 1 && <a href={path(page-1)}>← Newer</a>}
      <span>Page {page}</span>
      {result.hasMore && <a href={path(page+1)}>Older →</a>}
    </nav>}
  </section>
}
