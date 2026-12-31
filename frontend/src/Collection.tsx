import {createContext,useCallback,useContext,useEffect,useRef,useState,type ReactNode} from 'react'
import {AccountError,request,write} from './accountApi'
import {scoped} from './scope'
import type {Film,Metadata} from './films'
import type {Scores} from './weights'
import {Rating,ratingInk,useRating} from './Rating'
import {Artwork,Private} from './LogFilm'
import {listEntries,prettyDate,type Entry} from './viewing'

export type Title=Film & {
  metadata:Metadata|null; runtimeMinutes:number|null; added:string|null; queued:string|null; priority:boolean
  direct:boolean; score:number|null; breakdown:Scores|null; aspects:Scores|null; watchedOn:string|null; stale:boolean
}
type Action='watch'|'unwatch'|'queue'|'remove'|'pin'|'unpin'|'rate'|'clear'
type Store={
  version:number; handle:string; ready:boolean; busy:boolean; rows:Map<number,Title>; refresh:()=>void
  change:(film:Film,action:Action,body?:object)=>Promise<boolean>
  show:(film:Film,rate?:boolean)=>void
}
const Context=createContext<Store|null>(null)
export const useLibrary=()=>useContext(Context)

export function Collection({handle,children,hydrate}:{handle?:string;children:ReactNode;hydrate:boolean}) {
  const [version,setVersion]=useState(0)
  const [rows,setRows]=useState(new Map<number,Title>())
  const [ready,setReady]=useState(false)
  const [busy,setBusy]=useState(false)
  const [error,setError]=useState('')
  const [popup,setPopup]=useState<{film:Film;rate:boolean}>()
  const sequence=useRef(0)
  const stopped=useRef(false)
  const refreshed=useRef(new Set<number>())
  const refresh=useCallback(async()=>{
    if(!handle)return
    const current=++sequence.current
    try {
      const data=await request<Title[]>('library',{headers:{'X-Expected-Handle':handle}})
      if(current===sequence.current){
        setRows(new Map(data.map(t=>[t.tmdbId,t])))
        setReady(true)
        setError('')
      }
    }catch{if(current===sequence.current)setError('Couldn’t load your film library.')}
  },[handle])
  useEffect(()=>{
    void refresh()
    window.addEventListener('focus',refresh)
    return ()=>{sequence.current++;window.removeEventListener('focus',refresh)}
  },[refresh])
  // Older diaries have only titles, years and poster URLs. Fill missing metadata gradually.
  useEffect(()=>{
    if(!handle||!hydrate||stopped.current)return
    const stale=[...rows.values()].filter(t=>t.stale&&!refreshed.current.has(t.tmdbId))
    if(!stale.length)return
    let cancelled=false
    async function update(){
      for(const t of stale.slice(0,8)){
        if(cancelled)return
        refreshed.current.add(t.tmdbId)
        try{await write('library/'+t.tmdbId+'/refresh','PUT',{}, {'X-Expected-Handle':handle!})}
        catch{stopped.current=true;break}
      }
      if(!cancelled)void refresh()
    }
    const timer=setTimeout(update,500)
    return ()=>{cancelled=true;clearTimeout(timer)}
  },[handle,hydrate,rows,refresh])
  if(!handle)return <>{children}</>
  function show(film:Film,rate=false){setError('');setPopup({film,rate})}
  async function change(film:Film,action:Action,body:object={}){
    if(busy)return false
    if(action==='unwatch' && rows.get(film.tmdbId)?.direct &&
      !window.confirm('Remove '+film.title+' from My Films and erase its undated ratings?'))return false
    setBusy(true);setError('')
    try{
      await write('library/'+film.tmdbId+'/'+action,'PUT',body,{'X-Expected-Handle':handle!})
      await refresh()
      setPopup(undefined)
      return true
    }catch(e){
      setError(e instanceof AccountError && e.status===409?'This film has diary entries. Manage them in Diary first.':
        'Couldn’t confirm that change. Refresh your library and try again.')
      return false
    }finally{setBusy(false)}
  }
  return <Context.Provider value={{handle,rows,ready,busy,change,show,version,refresh:()=>{setVersion(v=>v+1);void refresh()}}}>
    {error&&!popup&&<p className="library-error" role="alert">{error} <button onClick={refresh}>Refresh</button></p>}
    {children}
    {popup&&<Options key={popup.film.tmdbId+String(popup.rate)} {...popup} error={error} close={()=>setPopup(undefined)}/>}
  </Context.Provider>
}

export function Actions({film,compact=false}:{film:Film;compact?:boolean}){
  const lib=useLibrary()!
  const item=lib.rows.get(film.tmdbId)
  const active=!!item?.added
  const disabled=!lib.ready||lib.busy
  const apply=(a:Action)=>()=>void lib.change(film,a)
  return <>
    {item?.watchedOn ? <span className="seen" title="Recorded in Diary">✓ Watched</span> :
      <button disabled={disabled} aria-pressed={active} onClick={apply(active?'unwatch':'watch')}>{active?'✓ Watched':'Watched'}</button>}
    <button disabled={disabled} onClick={()=>lib.show(film,true)}>{item?.score!=null?'Rate again':'Rate film'}</button>
    <button disabled={disabled} aria-pressed={!!item?.queued} onClick={apply(item?.queued?'remove':'queue')}>
      {item?.queued?'✓ Watchlist':'+ Watchlist'}</button>
    {item?.queued&&<button disabled={disabled} aria-pressed={item.priority} onClick={apply(item.priority?'unpin':'pin')}>
      {item.priority?'✓ Up next':'Up next'}</button>}
    {compact&&<a href={scoped('/films/'+film.tmdbId)}>View film →</a>}
  </>
}

function Options({film,rate,error,close}:{film:Film;rate:boolean;error:string;close:()=>void}){
  const ref=useRef<HTMLDialogElement>(null)
  const lib=useLibrary()!
  const row=lib.rows.get(film.tmdbId)
  const rating=useRating(row?{score:row.score,aspects:row.breakdown}:undefined)
  useEffect(()=>{const el=ref.current!;el.showModal();return ()=>el.close()},[])
  return <dialog ref={ref} className="log" aria-labelledby="option-title" onCancel={e=>{e.preventDefault();if(!lib.busy)close()}}>
    <div className="log-head"><Artwork film={film}/><div><p className="eyebrow">{rate?'Rate film':'Film options'}</p>
    <h2 id="option-title">{film.title}</h2><p>{film.releaseYear}</p></div>
    <button className="dismiss" disabled={lib.busy} onClick={close} aria-label="Close">×</button></div>
    {rate?<form onSubmit={e=>{e.preventDefault();if(rating.score!=null&&Number.isFinite(rating.score))void lib.change(film,'rate',rating.payload)}}>
      <fieldset className="log-fields" disabled={lib.busy}>
        <p className="rate-caption">Saves to My Films without adding a diary entry.</p>
        <Rating rating={rating}/>
        {row?.direct&&<button type="button" className="clear-direct" onClick={()=>{
          if(window.confirm('Clear all undated ratings for this film? Diary ratings will stay.'))void lib.change(film,'clear')
        }}>Clear undated ratings</button>}
      </fieldset>
      <div className="log-bottom"><Private/><button className="commit" disabled={lib.busy||rating.score===null||!Number.isFinite(rating.score)}>Save rating</button></div>
    </form>:<div className="film-actions option-list"><Actions film={film} compact/></div>}
    {error&&<p className="library-error" role="alert">{error}</p>}
  </dialog>
}

export function Personal({film}:{film:Film}){
  const lib=useLibrary()!
  const row=lib.rows.get(film.tmdbId)
  const [open,setOpen]=useState(false)
  const [loading,setLoading]=useState(false)
  const [failed,setFailed]=useState(false)
  const [items,setItems]=useState<Entry[]>([])
  const [more,setMore]=useState(true)
  async function load(){
    setLoading(true);setFailed(false)
    try {
      const next=await listEntries(lib.handle,Math.floor(items.length/18)+1,film.tmdbId)
      setItems([...items,...next.items]);setMore(next.hasMore)
    }catch{setFailed(true)}finally{setLoading(false)}
  }
  return <div className="personal-film">
    {row?.score!=null&&<span>Your rating <b style={{color:ratingInk(row.score,row.breakdown)}}>{row.score.toFixed(1)}</b> / 10</span>}
    {row?.watchedOn&&<button aria-expanded={open} onClick={()=>{if(!open&&!items.length&&!loading)void load();setOpen(!open)}}>
      My viewings {open?'−':'+'}</button>}
    {open&&<div className="viewing-list">
      {items.map(e=><a key={e.id} href={scoped('/diary?entry='+e.id)}>
        <span>{prettyDate(e.watchedOn)} {e.format&&' · '+e.format}</span>
        <b style={{color:ratingInk(e.score,e.aspects)}}>{e.score?.toFixed(1)??'Unrated'}</b></a>)}
      {more&&<button disabled={loading} onClick={load}>{loading?'Loading…':failed?'Try again':'More viewings'}</button>}
    </div>}
  </div>
}
