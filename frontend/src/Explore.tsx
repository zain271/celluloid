import {useEffect,useRef,useState} from 'react'
import {request} from './accountApi'
import {scoped} from './scope'
import {runtime,type Details,type FilmPage} from './films'
import {Shelf} from './Shelf'

const sections:Record<string,string>={trending:'Trending this week'}
const genres:Record<string,string>={18:'Drama',878:'Science fiction',10749:'Romance',27:'Horror',80:'Crime',16:'Animation',
  28:'Action',12:'Adventure',35:'Comedy',99:'Documentary',10751:'Family',14:'Fantasy',36:'History',10402:'Music',
  9648:'Mystery',53:'Thriller',10752:'War',37:'Western',10770:'TV movie'}
const path=(s:string,page=1)=>scoped('/films?shelf='+s+(page>1?'&page='+page:''))
type Group=FilmPage & {art:string|null}
const cache=new Map<string,{until:number;data:Promise<Group>}>()
function browse(s:string,page:number){
  const key='films/collection?shelf='+encodeURIComponent(s)+'&page='+page
  const entry=cache.get(key)
  if(entry&&entry.until>Date.now())return entry.data
  if(cache.size>=40)cache.delete(cache.keys().next().value!)
  const data=request<Group>(key).catch(e=>{cache.delete(key);throw e})
  cache.set(key,{until:Date.now()+300000,data})
  return data
}
function Feature(){
  const [film,setFilm]=useState<Details>()
  const [failed,setFailed]=useState(false)
  const [attempt,setAttempt]=useState(0)
  useEffect(()=>{
    let live=true
    function load(){
      setFilm(undefined)
      setFailed(false)
      request<Details>('films/featured').then(f=>{if(live)setFilm(f)}).catch(()=>{if(live)setFailed(true)})
    }
    let day=''
    function check(){
      const current=new Date().toISOString().slice(0,10)
      if(!document.hidden&&day!==current){day=current;load()}
    }
    check()
    const timer=setInterval(check,60000)
    document.addEventListener('visibilitychange',check)
    return ()=>{live=false;clearInterval(timer);document.removeEventListener('visibilitychange',check)}
  },[attempt])
  if(failed)return <p className="feature-error">Today’s feature is unavailable. <button onClick={()=>setAttempt(n=>n+1)}>Retry</button></p>
  if(!film)return <div className="feature" aria-busy="true" aria-label="Loading today’s feature"/>
  return <article className="feature">
    {film.backdropUrl&&<img key={film.tmdbId} src={film.backdropUrl} alt="" referrerPolicy="no-referrer" onError={e=>e.currentTarget.hidden=true}/>}
    <div className="feature-inner">
      <p className="eyebrow">Today’s feature</p>
      <h1>{film.title}</h1>
      <p className="feature-meta">{[film.metadata.directors.join(' & '),film.releaseYear,runtime(film.runtimeMinutes),film.genres.slice(0,2).join(', ')].filter(Boolean).join('  ·  ')}</p>
      <p className="excerpt">{film.synopsis}</p>
      <a href={scoped('/films/'+film.tmdbId)}>Explore film &nbsp; →</a>
    </div>
  </article>
}

export function GroupView({s,page=1,rail=false}:{s:string;page?:number;rail?:boolean}){
  const [data,setData]=useState<Group>()
  const [failed,setFailed]=useState(false)
  const [attempt,setAttempt]=useState(0)
  useEffect(()=>{
    let live=true
    browse(s,page).then(r=>{if(live)setData(r)}).catch(()=>{if(live)setFailed(true)})
    return ()=>{live=false}
  },[s,page,attempt])
  const title=sections[s]??genres[s]??'Films'
  return <>
    {!rail&&<a className="back" href={scoped('/films')}>← Explore</a>}
    {failed?<div className="shelf">{title} unavailable. <button onClick={()=>{setFailed(false);setAttempt(attempt+1)}}>Try again</button></div>:
      !data?<div className="loading">Loading films…</div>:!data.items.length?<p>No titles available in {title}.</p>:
      <Shelf title={title} films={data.items} row={rail} view={rail?path(s):undefined} context={rail?'':'?shelf='+s+'&page='+page}/>}
    {!rail&&(page>1||data?.hasMore)&&<nav className="pages" aria-label="Collection pages">
      {page>1&&<a href={path(s,page-1)}>← Previous</a>}<span>Page {page}</span>
      {data?.hasMore&&<a href={path(s,page+1)}>Next →</a>}</nav>}
  </>
}
function GenreTile({id}:{id:string}){
  const ref=useRef<HTMLAnchorElement>(null)
  const [art,setArt]=useState<string|null>()
  useEffect(()=>{
    const observer=new IntersectionObserver(([e])=>{
      if(!e.isIntersecting)return
      observer.disconnect()
      browse(id,1).then(data=>setArt(data.art)).catch(()=>{})
    })
    observer.observe(ref.current!)
    return ()=>observer.disconnect()
  },[id])
  return <a ref={ref} href={path(id)}>{art&&<img loading="lazy" referrerPolicy="no-referrer" src={art} alt="" onError={()=>setArt(null)}/>}<span>{genres[id]}</span></a>
}
export function Explore(){
  return <>
    <Feature/>
    <GroupView s="trending" rail/>
    <section className="shelf"><div className="section-title"><h2>Explore by genre</h2></div>
      <div className="genre-grid">{['18','878','10749','27','80','16'].map(id=><GenreTile key={id} id={id}/>)}</div>
      <div className="genre-index">{Object.keys(genres).filter(k=>!['18','878','10749','27','80','16'].includes(k)).map(k=>
        <a key={k} href={path(k)}>{genres[k]}</a>)}</div>
    </section>
  </>
}
