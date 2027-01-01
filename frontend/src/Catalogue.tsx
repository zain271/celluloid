import './analytics.css'
import {lazy,Suspense} from 'react'
import {Profiles} from './Profiles'
import {MenuAvatar} from './ProfileView'
import {Collection, Actions, Personal, useLibrary} from './Collection'
import {Explore, GroupView} from './Explore'
import {Library, language} from './Library'
import {Icon,Poster,Shelf} from './Shelf'
import { scoped } from './scope'
import { useEffect, useRef, useState, type FormEvent, type MouseEvent } from 'react'
import Diary from './Diary'
import { LogAction } from './LogFilm'
import { CatalogueError, lookup, readRoute, runtime, searchPath, type Details, type FilmPage } from './films'

type Props = {
  demoMinutes?: number
  handle?: string
  error: string
  busy: boolean
  signIn: () => void
  signOut: () => void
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
  const lib=useLibrary()
  const m=film.metadata
  const directors = film.credits.filter(c => c.role === 'Director')
  const actors = film.credits.filter(c => c.role !== 'Director')
  function names(items:Details['credits'],type:string){
    return items.map((c,i)=><span key={i}>{i>0?(type==='actors'?', ':' & '):''}
      {c.personId?<a className="artist-link" href={scoped('/people/'+c.personId+'?role='+type)}>{c.name}</a>:c.name}</span>)
  }
  const meta = [film.releaseYear, runtime(film.runtimeMinutes), film.genres.join(', ')].filter(Boolean)
  return <>
    <article className="release">
      {film.backdropUrl && <img className="backdrop" src={film.backdropUrl} alt="" referrerPolicy="no-referrer"
        onError={e => {e.currentTarget.hidden = true}}/>}
      <Poster film={film}/>
      <div className="film-copy">
        {directors.length > 0 && <p className="byline">Directed by {names(directors,'directors')}</p>}
        <h1>{film.title}</h1>
        {m.originalTitle&&m.originalTitle!==film.title&&<p className="original">{m.originalTitle}</p>}
        {meta.length > 0 && <p className="metadata">{meta.join('  ·  ')}</p>}
        <div className="provenance">
          {m.average!=null&&<span><b>{m.average.toFixed(1)}</b> / 10 · TMDB · {m.votes.toLocaleString()} {m.votes===1?'vote':'votes'}</span>}
          <span>{[language(m.language),m.countries.join(', ')].filter(Boolean).join(' · ')}</span>
        </div>
        <p className="synopsis">{film.synopsis ?? 'No synopsis available.'}</p>
        {actors.length > 0 && <p className="cast"><strong>Cast</strong> {names(actors,'actors')}</p>}
        <div className="film-actions">
          {handle && <LogAction handle={handle} film={film} refresh={lib!.refresh}/>}
          {handle&&<Actions film={film}/>}
          {onLogin && <button className="gold" onClick={onLogin}>Sign in to Celluloid <Icon name="arrow"/></button>}
        </div>
        {lib&&<Personal key={lib.version} film={film}/>}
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
  const context = new URL(url).search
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
  const current=new URL(url)
  const profiles=/^\/(profile(\/[^/]+)?|edit-profile|members|people\/\d+)$/.test(current.pathname.replace(/^\/demo\//,'/'))
  const analytics=current.pathname===scoped('/analytics')
  const queue=current.pathname===scoped('/watchlist')
  const library=queue||current.pathname===scoped('/my-films')
  const shelf=current.searchParams.get('shelf')
  const page=Math.max(1,Math.min(500,Number(current.searchParams.get('page'))||1))
  const back=shelf?'/films'+current.search:current.searchParams.get('from')==='list'?'/watchlist':
    current.searchParams.get('from')==='library'?'/my-films':searchPath(route.query,route.page)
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
    if (!profiles) document.title = (analytics?'In Retrospect':library?(queue?'Watchlist':'My Films'):diary ? 'Diary' : route.credits ? 'Credits' : route.query || 'Explore') + ' · Celluloid'
  }, [diary, url, route.credits, route.query])
  function navigate(path: string) {
    if (menu.current) menu.current.open = false
    if (path !== location.pathname + location.search) {
      const state = library ? {returnTo:location.pathname,filters:history.state?.shelf} :
        history.state?.returnTo===path ? {shelf:history.state.filters} : null
      history.pushState(state, '', path)
    }
    setUrl(location.href)
    window.scrollTo(0, 0)
    main.current?.focus({preventScroll:true})
  }
  function click(e: MouseEvent) {
    const link = (e.target as Element).closest('a')
    if (!link || link.target==='_blank' || link.origin !== location.origin || e.ctrlKey || e.metaKey || e.altKey || e.shiftKey || e.button !== 0) return
    e.preventDefault()
    navigate(link.pathname + link.search)
  }
  const landing = !library && !shelf && !diary && !route.query && !route.id && !route.credits
  return <div className="catalogue" onClick={click}>
    <header className="mast">
      <a className="wordmark" href={scoped('/films')}>Celluloid</a>
      <nav aria-label="Main">
        <a className="browse" href={scoped('/films')} aria-current={!analytics&&!profiles&&!diary&&!library&&!route.credits ? 'page' : undefined}>Explore</a>
        {props.handle&&<a className="browse" href={scoped('/my-films')} aria-current={library&&!queue?'page':undefined}>My Films</a>}
        {props.handle && <a className="browse" href={scoped('/diary')} aria-current={diary ? 'page' : undefined}>Diary</a>}
        {props.handle&&<a className="browse" href={scoped('/watchlist')} aria-current={queue?'page':undefined}>Watchlist</a>}
        {props.handle&&<a className="browse" href={scoped('/analytics')} aria-current={analytics?'page':undefined}>Analytics</a>}
        {props.handle ? <details ref={menu} onKeyDown={e => {
          if (e.key === 'Escape' && menu.current) {menu.current.open = false; menu.current.querySelector('summary')?.focus()}
        }}>
          <summary aria-label={'Account for @' + props.handle}><MenuAvatar key={props.handle} handle={props.handle}/>
            <span className="member">{props.demoMinutes===undefined?'@'+props.handle:'Profile'}</span><Icon name="down"/></summary>
          <div className="profile">
            <strong>{props.demoMinutes===undefined?'@'+props.handle:'Demo diary'}</strong>
            <a href={scoped('/profile')}>My profile <Icon name="arrow"/></a>
            {props.demoMinutes===undefined&&<a href={scoped('/members')}>Find members <Icon name="arrow"/></a>}
            <a href={scoped('/credits')}>About &amp; credits <Icon name="arrow"/></a>
            {props.demoMinutes===undefined&&<button className="signout" onClick={props.signOut} disabled={props.busy}>Sign out</button>}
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
      {analytics ? props.handle ?
        <Suspense fallback={<p role="status">Loading analytics…</p>}><Analytics key={props.handle} handle={props.handle}/></Suspense> :
        <div className="catalogue-message"><h1>Private analytics</h1><button onClick={props.signIn}>Sign in to view analytics</button></div>
        : diary ? props.handle ? <Diary key={url} handle={props.handle} url={url}/> :
        <div className="catalogue-message"><h1>Private diary</h1><button onClick={props.signIn}>Sign in to view your diary</button></div>
        : route.credits ? <Credits/> : <Collection key={url+'|'+props.handle} handle={props.handle} hydrate={library}>
          {profiles?<Profiles handle={props.handle} url={current} login={props.signIn}/>:
          library ? props.handle?<Library queue={queue}/>:<div className="catalogue-message"><h1>Private collection</h1>
            <button onClick={props.signIn}>Sign in to view your films</button></div>:<>
            {route.id?<a className="back" href={scoped(back)}><Icon name="back"/>
              {route.query?'Back to results':shelf?'Back to collection':back==='/watchlist'?'Watchlist':back==='/my-films'?'My Films':'Back to films'}</a>:
            <div className="search-bar discovery"><h1>{landing||shelf?'Explore':'Find a film'}</h1>
              <Search key={url} initial={route.query} navigate={navigate}/></div>}
            {landing?<Explore/>:shelf&&!route.id?<GroupView s={shelf} page={page}/>:
              <Results handle={props.handle} key={url} url={url} login={props.handle ? undefined : props.signIn}/>}
          </>}
        </Collection>}
    </main>
    <footer><span>Film data and images from TMDB</span><a href={scoped('/credits')}>Credits</a></footer>
  </div>
}

const Analytics=lazy(()=>import('./Analytics'))
