import {useEffect,useState} from 'react'
import {useLibrary,type Title} from './Collection'
import {Private} from './LogFilm'
import {scoped} from './scope'
import {aspects,type Aspect} from './weights'
import {Shelf} from './Shelf'

const languages=new Intl.DisplayNames(['en'],{type:'language'})
export function language(code?:string|null){
  return code&&/^[a-z]{2,3}$/i.test(code)?languages.of(code)??code:''
}
const dimensions={
  Genre:(t:Title)=>t.metadata?.genres??[],
  Decade:(t:Title)=>t.releaseYear?[Math.floor(t.releaseYear/10)*10+'s']:[],
  Director:(t:Title)=>t.metadata?.directors??[],
  Actor:(t:Title)=>t.metadata?.actors??[],
  Country:(t:Title)=>t.metadata?.countries??[],
  Language:(t:Title)=>[language(t.metadata?.language)].filter(Boolean),
  Rating:(t:Title)=>t.score===null?['Unrated']:['Rated',t.breakdown?'Breakdown':'Quick Score'],
}
const facets=Object.keys(dimensions) as (keyof typeof dimensions)[]
type Filters=Record<string,string>
const sorts:Record<string,string>={release:'Release date',title:'Title',added:'Date added',score:'Your rating',
  watched:'Date watched',runtime:'Runtime',tmdb:'TMDB rating'}
const ranges=[['from','From year'],['to','To year'],['min','Min rating'],['max','Max rating'],['short','Min minutes'],['long','Max minutes']]
const captions:Record<string,string>=Object.fromEntries(ranges)
const normalize=(s:string)=>s.normalize('NFD').replace(/\p{M}/gu,'').toLowerCase()
function match(t:Title,f:Filters,search:string){
  const m=t.metadata
  const inRange=(n:number|null,a:string,b:string)=>(!f[a]||(n!=null&&n>=Number(f[a])))&&(!f[b]||(n!=null&&n<=Number(f[b])))
  return (!search||normalize(t.title+' '+(m?.originalTitle??'')).includes(normalize(search.trim())))&&
    facets.every(key=>!f[key]||dimensions[key](t).includes(f[key]))&&
    inRange(t.releaseYear,'from','to')&&inRange(t.score,'min','max')&&inRange(t.runtimeMinutes,'short','long')
}
export function Library({queue}:{queue:boolean}){
  const lib=useLibrary()!
  const saved=history.state?.shelf
  const [search,setSearch]=useState<string>(saved?.search??'')
  const [filters,setFilters]=useState<Filters>(saved?.filters??{})
  const [sort,setSort]=useState<string>(saved?.sort??(queue?'added':'release'))
  const [asc,setAsc]=useState<boolean>(saved?.asc??false)
  const [expand,setExpand]=useState(false)
  const [limit,setLimit]=useState<number>(saved?.limit??60)
  const [choice,setChoice]=useState<number>()
  useEffect(()=>{history.replaceState({...history.state,shelf:{search,filters,sort,asc,limit}},'')},[search,filters,sort,asc,limit])
  const all=[...lib.rows.values()].filter(t=>queue?t.queued:t.added)
  const aspect=aspects.find(([key])=>key===sort)
  function value(t:Title){
    switch(sort){
      case 'release':return t.metadata?.releaseDate||t.releaseYear?.toString()
      case 'added':return queue?t.queued:t.added
      case 'watched':return t.watchedOn
      case 'title':return t.title
      case 'runtime':return t.runtimeMinutes
      case 'tmdb':return t.metadata?.average
      case 'score':return t.score
      default:return t.aspects?.[sort as Aspect]
    }
  }
  const rows=all.filter(t=>match(t,filters,search)).sort((a,b)=>{
    const x=value(a),y=value(b)
    if(x==null||y==null)return (x==null?1:0)-(y==null?1:0)||a.title.localeCompare(b.title)
    const cmp=typeof x==='number'?x-Number(y):x.localeCompare(String(y),undefined,{sensitivity:'base'})
    return (asc?cmp:-cmp)||a.title.localeCompare(b.title)
  })
  const pinned=queue?rows.filter(t=>t.priority):[]
  const regular=queue?rows.filter(t=>!t.priority):rows
  const selected=rows.find(t=>t.tmdbId===choice)
  const active=Object.entries(filters).filter(([,v])=>v)
  const set=(key:string,val:string)=>{setFilters({...filters,[key]:val});setLimit(60);setChoice(undefined)}
  const clear=()=>{setFilters({});setSearch('');setChoice(undefined)}
  const heading=queue?'Watchlist':'My Films'
  return <section className="library">
    <Private/>
    <div className="library-head"><h1>{heading}</h1>
      {lib.ready&&<span>{rows.length}{rows.length!==all.length?' of '+all.length:''} {all.length===1?'film':'films'}</span>}
      {queue&&rows.length>0&&<button className="pick" onClick={()=>{
        const pool=rows.length>1?rows.filter(t=>t.tmdbId!==choice):rows
        setChoice(pool[Math.floor(Math.random()*pool.length)].tmdbId)
      }}>✧ &nbsp;Pick for me</button>}
    </div>
    {!lib.ready?<p className="loading">Loading your films…</p>:!all.length?<div className="catalogue-message">
      <h2>{queue?'What’s next?':'Your collection starts here.'}</h2>
      <p>{queue?'Save films from Explore, then pin a few to Up next.':'Mark a film as watched, rate it or log it in your diary.'}</p>
      <a href={scoped('/films')}>Explore films →</a></div>:<>
      <div className="library-bar">
        <input type="search" placeholder={'Search '+heading} aria-label={'Search '+heading} value={search}
          onChange={e=>{setSearch(e.target.value);setLimit(60);setChoice(undefined)}}/>
        <button aria-expanded={expand} onClick={()=>setExpand(!expand)}>Filters{active.length?' · '+active.length:''} {expand?'−':'+'}</button>
        <div className="sort-pair">
          <select aria-label="Sort by" value={sort} onChange={e=>{setSort(e.target.value);setAsc(e.target.value==='title');setLimit(60)}}>
            {Object.entries(sorts).map(([k,name])=><option key={k} value={k}>{name}</option>)}
            <optgroup label="Rating breakdown">{aspects.map(([k,name])=><option key={k} value={k}>{name}</option>)}</optgroup>
          </select>
          <button aria-label={asc?'Ascending, switch to descending':'Descending, switch to ascending'} onClick={()=>setAsc(!asc)}>{asc?'↑':'↓'}</button>
        </div>
      </div>
      {expand&&<div className="facets">
        {facets.map(key=><label key={key}>{key}<select value={filters[key]??''} onChange={e=>set(key,e.target.value)}>
          <option value="">Any</option>
          {[...new Set(all.flatMap(t=>dimensions[key](t)))].sort().map(v=><option key={v}>{v}</option>)}
        </select></label>)}
        {ranges.map(([k,label])=><label key={k}>{label}<input type="number" min="0" step={label.includes('rating')?.1:1}
          max={label.includes('rating')?10:9999} placeholder="Any" value={filters[k]??''} onChange={e=>set(k,e.target.value)}/></label>)}
      </div>}
      {!!active.length&&<div className="chips">{active.map(([k,v])=><button key={k} onClick={()=>set(k,'')}>{captions[k]??k} · {v} ×</button>)}
        <button onClick={clear}>Clear all</button></div>}
      {aspect&&<p className="aspect-tip">Showing your latest {aspect[1]} score. Films without this score appear last.</p>}
      {selected&&<div className="chosen"><span>Tonight’s pick</span><a href={scoped('/films/'+selected.tmdbId)}>{selected.title} {selected.releaseYear} →</a>
        <button aria-label="Dismiss pick" onClick={()=>setChoice(undefined)}>×</button></div>}
      {!rows.length&&<div className="catalogue-message"><h2>No matching films</h2><button onClick={clear}>Clear search and filters</button></div>}
      {!!pinned.length&&<Shelf title="Up next" films={pinned} context={queue?"?from=list":"?from=library"} aspect={aspect?.[0]} library/>}
      {!!regular.length&&<Shelf title={pinned.length?'Also on your watchlist':''} films={regular.slice(0,limit)} context={queue?"?from=list":"?from=library"} aspect={aspect?.[0]} library/>}
      {regular.length>limit&&<button className="more-films" onClick={()=>setLimit(limit+60)}>Show more films</button>}
    </>}
  </section>
}
