import { scoped } from './scope'
import { useEffect, useRef, useState, type FormEvent, type MouseEvent } from 'react'
import Diary from './Diary'
import { LogAction } from './LogFilm'
import { CatalogueError, lookup, readRoute, runtime, searchPath, type Details, type Film, type FilmPage } from './films'

type Props = {
  demoMinutes?: number
  handle?: string
  error: string
  busy: boolean
  signIn: () => void
  signOut: () => void
}

const symbols = {
  search: 'M20.5 20.5 16 16 M18 10.5a7.5 7.5 0 1 1-15 0 7.5 7.5 0 1 1 15 0',
  arrow: 'M4 12h16m-7-7 7 7-7 7',
  back: 'M20 12H4m7 7-7-7 7-7',
  next: 'm9 5 7 7-7 7',
  previous: 'm15 5-7 7 7 7',
  film: 'M3 4h18v16H3zM7 4v16M17 4v16M3 9h4M3 15h4M17 9h4M17 15h4M7 12h10',
  down: 'm6 9 6 6 6-6',
}
function Icon({name}: {name: keyof typeof symbols}) {
  return <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor"
    strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={symbols[name]}/></svg>
}

function Poster({film}: {film: Film}) {
  const [failed, setFailed] = useState(false)
  return <span className="poster">
    {film.posterUrl && !failed ?
      <img loading="lazy" alt="" referrerPolicy="no-referrer" src={film.posterUrl} onError={() => setFailed(true)}/> :
      <span className="no-art" role="img" aria-label="Poster unavailable"><Icon name="film"/>
        <span aria-hidden="true">{film.title}</span>
      </span>}
  </span>
}

function Shelf({films, title, context, row = false}: {
  films: Film[]; title: string; context: string; row?: boolean
}) {
  const rail = useRef<HTMLDivElement>(null)
  const [edge, setEdge] = useState({start: true, end: false})
  useEffect(() => {
    const list = rail.current
    if (!row || !list) return
    function measure() {
      if (list) setEdge({start: list.scrollLeft <= 1, end: list.scrollLeft + list.clientWidth >= list.scrollWidth - 1})
    }
    const watcher = new ResizeObserver(measure)
    watcher.observe(list)
    list.addEventListener('scroll', measure)
    return () => { watcher.disconnect(); list.removeEventListener('scroll', measure) }
  }, [row, films])
  function scroll(direction: number) {
    const node = rail.current
    if (node) node.scrollBy({left: direction * node.clientWidth * .9})
  }
  return <section className="shelf" aria-label={title}>
    <div className="section-title">
      <h2>{title}</h2>
      {row && !(edge.start && edge.end) && <div className="arrows">
        <button aria-label="Previous films" disabled={edge.start} onClick={() => scroll(-1)}><Icon name="previous"/></button>
        <button aria-label="Next films" disabled={edge.end} onClick={() => scroll(1)}><Icon name="next"/></button>
      </div>}
    </div>
    <div className={'covers' + (row ? ' rail' : '')} ref={rail}>
      {films.map(film => <a key={film.tmdbId} className="film" href={scoped('/films/' + film.tmdbId + context)}>
        <Poster film={film}/>
        <span className="film-title">{film.title}</span>
        <span className="film-year">{film.releaseYear ?? 'Year unknown'}</span>
      </a>)}
    </div>
  </section>
}

function Search({initial, navigate}: {initial: string; navigate: (url: string) => void}) {
  const [query, setQuery] = useState(initial)
  const input = useRef<HTMLInputElement>(null)
  const [invalid, setInvalid] = useState(false)
  function submit(event: FormEvent) {
    event.preventDefault()
    if (!query.trim()) {
      setInvalid(true)
      input.current?.focus()
    } else navigate(scoped(searchPath(query)))
  }
  return <form role="search" onSubmit={submit} className="film-search">
    <div>
      <Icon name="search"/>
      <input type="search" aria-label="Film title" ref={input} maxLength={200} autoComplete="off"
        value={query} placeholder="Search by film title" onChange={e => {setQuery(e.target.value); setInvalid(false)}}/>
      <button type="submit">Search <Icon name="arrow"/></button>
    </div>
    {invalid && <p role="alert">Enter a film title to search.</p>}
  </form>
}

function Release({film, context, onLogin, handle}: {handle?: string; film: Details; context: string; onLogin?: () => void}) {
  const directors = film.credits.filter(c => c.role === 'Director').map(c => c.name)
  const actors = film.credits.filter(c => c.role !== 'Director')
  const meta = [film.releaseYear, runtime(film.runtimeMinutes), film.genres.join(', ')].filter(Boolean)
  return <>
    <article className="release">
      {film.backdropUrl && <img className="backdrop" src={film.backdropUrl} alt="" referrerPolicy="no-referrer"
        onError={e => {e.currentTarget.hidden = true}}/>}
      <Poster film={film}/>
      <div className="film-copy">
        {directors.length > 0 && <p className="byline">Directed by {directors.join(' & ')}</p>}
        <h1>{film.title}</h1>
        {meta.length > 0 && <p className="metadata">{meta.join('  ·  ')}</p>}
        <p className="synopsis">{film.synopsis ?? 'No synopsis available.'}</p>
        {actors.length > 0 && <p className="cast"><strong>Cast</strong> {actors.map(c => c.name).join(', ')}</p>}
        <div className="film-actions">
          {handle && <LogAction handle={handle} film={film}/>}
          {handle && <a href={scoped('/diary?film=' + film.tmdbId)}>My viewings</a>}
          {onLogin && <button className="gold" onClick={onLogin}>Sign in to Celluloid <Icon name="arrow"/></button>}
          <a href={'https://www.themoviedb.org/movie/' + film.tmdbId} target="_blank" rel="noreferrer">View on TMDB ↗</a>
        </div>
      </div>
    </article>
    {film.related.length > 0 && <Shelf title="More like this" films={film.related} context={context}/>}
  </>
}

function Credits() {
  return <section className="catalogue-message about">
    <p className="eyebrow">About &amp; credits</p>
    <h1>Celluloid</h1>
    <p>A personal film diary for first watches, old favourites and the details you want to remember.</p>
    <h2>Film data &amp; artwork</h2>
    <a href="https://www.themoviedb.org/" target="_blank" rel="noreferrer">
      <img width="113" alt="TMDB" src="https://www.themoviedb.org/assets/2/v4/logos/v2/blue_short-8e7b30f73a4020692ccca9c88bafe5dcb6f8a62a4c6bc55cd9ba82bb2cd95f6c.svg"/>
    </a>
    <p>This product uses the TMDB API but is not endorsed or certified by TMDB.</p>
    <a href={scoped('/films')}>Browse films</a>
  </section>
}

function Results({url, login, handle}: {handle?: string; url: string; login?: () => void}) {
  const route = readRoute(new URL(url))
  const [data, setData] = useState<FilmPage | Details>()
  const [failure, setFailure] = useState(0)
  const [attempt, setAttempt] = useState(0)
  useEffect(() => {
    const controller = new AbortController()
    lookup(readRoute(new URL(url)), controller.signal).then(result => {
      if (!controller.signal.aborted) {
        setData(result)
        if ('title' in result) document.title = result.title + ' · Celluloid'
      }
    }).catch(e => {
      if (!controller.signal.aborted) setFailure(e instanceof CatalogueError ? e.status : 503)
    })
    return () => controller.abort()
  }, [url, attempt])
  if (failure) {
    const unavailable = failure !== 404 && failure !== 400
    return <div role="alert" className="catalogue-message">
      <h2>{unavailable ? 'The catalogue is unavailable.' : failure === 404 ? 'Film not found.' : 'Check your search.'}</h2>
      {unavailable ? <button onClick={() => {setFailure(0); setAttempt(attempt + 1)}}>Try again</button>
        : <a href={scoped('/films')}>Browse films</a>}
    </div>
  }
  if (!data) return <div className="loading" role="status">Loading {route.id ? 'film' : 'films'}…</div>
  const context = new URL(searchPath(route.query, route.page), location.origin).search
  if ('tmdbId' in data) return <Release handle={handle} film={data} context={context} onLogin={login}/>
  if (!data.items.length) return <section className="catalogue-message" role="status">
    <h2>{route.query ? 'No matches for “' + route.query + '”.' : 'No trending titles available.'}</h2>
    <p>Try a different title or check the spelling.</p>
    {route.page > 1 && <a href={scoped(searchPath(route.query))}>First page</a>}
  </section>
  return <>
    <Shelf films={data.items} title={route.query ? 'Results for “' + route.query + '”' : 'Trending this week'}
      context={context} row={!route.query}/>
    {route.query && (data.hasMore || route.page > 1) && <nav className="pages" aria-label="Result pages">
      {route.page > 1 && <a href={scoped(searchPath(route.query, route.page - 1))}>← Previous</a>}
      <span>Page {data.page}</span>
      {data.hasMore && <a href={scoped(searchPath(route.query, route.page + 1))}>Next →</a>}
    </nav>}
  </>
}

export default function Catalogue(props: Props) {
  const [url, setUrl] = useState(location.href)
  const route = readRoute(new URL(url))
  const diary = new URL(url).pathname === scoped('/diary')
  const main = useRef<HTMLElement>(null)
  const menu = useRef<HTMLDetailsElement>(null)
  useEffect(() => {
    function pop() { setUrl(location.href) }
    function outside(e: Event) {
      if (menu.current && !menu.current.contains(e.target as Node)) menu.current.open = false
    }
    window.addEventListener('popstate', pop)
    document.addEventListener('click', outside)
    return () => {window.removeEventListener('popstate', pop); document.removeEventListener('click', outside)}
  }, [])
  useEffect(() => {
    document.title = (diary ? 'Diary' : route.credits ? 'Credits' : route.query || 'Explore') + ' · Celluloid'
  }, [diary, url, route.credits, route.query])
  function navigate(path: string) {
    if (menu.current) menu.current.open = false
    if (path !== location.pathname + location.search) history.pushState(null, '', path)
    setUrl(location.href)
    window.scrollTo(0, 0)
    main.current?.focus({preventScroll:true})
  }
  function click(e: MouseEvent) {
    const link = (e.target as Element).closest('a')
    if (!link || link.origin !== location.origin || e.ctrlKey || e.metaKey || e.altKey || e.shiftKey || e.button !== 0) return
    e.preventDefault()
    navigate(link.pathname + link.search)
  }
  const landing = !diary && !route.query && !route.id && !route.credits
  return <div className="catalogue" onClick={click}>
    <header className="mast">
      <a className="wordmark" href={scoped('/films')}>Celluloid</a>
      <nav aria-label="Main">
        <a className="browse" href={scoped('/films')} aria-current={landing ? 'page' : undefined}>Explore</a>
        {props.handle && <a className="browse" href={scoped('/diary')} aria-current={diary ? 'page' : undefined}>Diary</a>}
        {props.demoMinutes !== undefined ? null : props.handle ? <details ref={menu} onKeyDown={e => {
          if (e.key === 'Escape' && menu.current) {menu.current.open = false; menu.current.querySelector('summary')?.focus()}
        }}>
          <summary aria-label={'Account for @' + props.handle}><span className="initial">{props.handle[0].toUpperCase()}</span>
            <span className="member">@{props.handle}</span><Icon name="down"/></summary>
          <div className="profile">
            <strong>@{props.handle}</strong>
            <a href={scoped('/credits')}>About &amp; credits <Icon name="arrow"/></a>
            <button className="signout" onClick={props.signOut} disabled={props.busy}>Sign out</button>
          </div>
        </details> : <button className="signin" onClick={props.signIn}>Sign in <Icon name="arrow"/></button>}
      </nav>
    </header>
    {props.demoMinutes !== undefined && <aside className="demo-strip">
      <span><strong>Demo<span className="optional-word"> diary</span></strong>{props.demoMinutes} min left</span>
      <button disabled={props.busy} onClick={props.signOut}>End demo</button>
    </aside>}
    {props.error && <p role="alert">{props.error}</p>}
    <main ref={main} tabIndex={-1}>
      {diary ? props.handle ? <Diary key={url} handle={props.handle} url={url}/> :
        <div className="catalogue-message"><h1>Private diary</h1><button onClick={props.signIn}>Sign in to view your diary</button></div>
        : route.credits ? <Credits/> : <>
        {route.id ? <a className="back" href={scoped(searchPath(route.query,route.page))}>
          <Icon name="back"/>{route.query ? 'Back to results' : 'Back to films'}</a> :
          <div className={landing ? 'hero' : 'search-bar'}>
            {landing && <div className="hero-copy">
              <p className="eyebrow">The film catalogue</p>
              <h1>Find your next <em>film.</em></h1>
            </div>}
            {!landing && <h1>Find a film</h1>}
            <Search key={url} initial={route.query} navigate={navigate}/>
          </div>}
        <Results handle={props.handle} key={url} url={url} login={props.handle ? undefined : props.signIn}/>
      </>}
    </main>
    <footer><span>Film data and images from TMDB</span><a href={scoped('/credits')}>Credits</a></footer>
  </div>
}
