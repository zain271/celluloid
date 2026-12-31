import {useRef,useState,useEffect} from 'react'
import {scoped} from './scope'
import {useLibrary} from './Collection'
import type {Film} from './films'
import {ratingInk} from './Rating'
import type {Aspect} from './weights'

const symbols = {
  search: 'M20.5 20.5 16 16 M18 10.5a7.5 7.5 0 1 1-15 0 7.5 7.5 0 1 1 15 0',
  arrow: 'M4 12h16m-7-7 7 7-7 7',
  back: 'M20 12H4m7 7-7-7 7-7',
  next: 'm9 5 7 7-7 7',
  previous: 'm15 5-7 7 7 7',
  film: 'M3 4h18v16H3zM7 4v16M17 4v16M3 9h4M3 15h4M17 9h4M17 15h4M7 12h10',
  down: 'm6 9 6 6 6-6',
}
export function Icon({name}: {name: keyof typeof symbols}) {
  return <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor"
    strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={symbols[name]}/></svg>
}

export function Poster({film}: {film: Film}) {
  const [failed, setFailed] = useState(false)
  return <span className="poster">
    {film.posterUrl && !failed ?
      <img loading="lazy" alt="" referrerPolicy="no-referrer" src={film.posterUrl} onError={() => setFailed(true)}/> :
      <span className="no-art" role="img" aria-label="Poster unavailable"><Icon name="film"/>
        <span aria-hidden="true">{film.title}</span>
      </span>}
  </span>
}

export function Shelf({films, title, context, row = false, view, aspect, library}: {
  view?:string; aspect?:Aspect; library?:boolean
  films: Film[]; title: string; context: string; row?: boolean
}) {
  const lib=useLibrary()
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
  return <section className="shelf" aria-label={title||'Collection'}>
    {title&&<div className="section-title">
      <h2>{title}</h2>
      {view&&<a className="view-link" href={view}>View all →</a>}
      {row && !(edge.start && edge.end) && <div className="arrows">
        <button aria-label="Previous films" disabled={edge.start} onClick={() => scroll(-1)}><Icon name="previous"/></button>
        <button aria-label="Next films" disabled={edge.end} onClick={() => scroll(1)}><Icon name="next"/></button>
      </div>}
    </div>}
    <div className={'covers' + (row ? ' rail' : '')} ref={rail}>
      {films.map(film=>{
        const t=lib?.rows.get(film.tmdbId)
        const score=aspect?t?.aspects?.[aspect]:t?.score
        return <div key={film.tmdbId} className="film">
          <a href={scoped('/films/'+film.tmdbId+context)}>
            <Poster film={film}/>
            <span className="film-title">{film.title}</span>
            <span className="film-year">{film.releaseYear??'Year unknown'}</span>
          </a>
          <div className="film-line">
            {!library&&t?.added&&<span aria-label="Watched" title="Watched">✓</span>}
            {t?.queued&&<svg width="13" height="16" viewBox="0 0 14 18" aria-label="On watchlist"><path d="M2 1h10v15L7 12l-5 4z" fill="currentColor"/></svg>}
            {score!=null&&<b style={{color:ratingInk(score,aspect?null:t?.breakdown)}}>{score.toFixed(1)}</b>}
            {lib&&<button aria-label={'Options for '+film.title} onClick={()=>lib.show(film)}>•••</button>}
          </div>
        </div>
      })}
    </div>
  </section>
}
