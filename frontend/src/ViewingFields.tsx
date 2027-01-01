import { useEffect, useId, useRef, useState } from 'react'
import { day, prompts, preference, remember, type Prompt } from './viewing'

type Group = [string, string[]]
const feelings: Group[] = [
  ['Feelings',['Moved','Inspired','Hopeful','Exhilarated','Amused','Comforted','Nostalgic','Melancholic',
    'Heartbroken','Unsettled','Anxious','Disturbed','Thoughtful','Amazed','Overwhelmed','Conflicted',
    'Indifferent','Disappointed','Dreamlike','Bittersweet','Haunted']],
]
const formats: Group[] = [
  ['Cinema',['Standard cinema','IMAX','IMAX Digital','IMAX with Laser','IMAX 70 mm','Dolby Cinema',
    'UltraAVX','4DX','ScreenX','70 mm','35 mm','16 mm','Other premium cinema']],
  ['Home & digital',['Streaming','Digital rental or purchase','4K Ultra HD Blu-ray','Blu-ray','DVD','Television','Digital file','VHS']],
  ['Elsewhere',['In-flight entertainment','Outdoor screening','Drive-in']],
]
export function recentFormat(value?:string|null) {
  const name = value?.split(' + ')[0]
  return name && formats.some(([,items])=>items.includes(name)) ? name : undefined
}
const editions: Group[] = [['Edition / Cut',['Theatrical cut','Director’s cut','Extended cut','Final cut',
  'Unrated cut','Alternate cut','Special edition','Restored edition','Uncut']]]
const enhancements = ['3D','D-BOX','High frame rate','Dolby Atmos']
export const labels = {mood:'Feeling', note:'Private note', format:'Format', cut:'Edition / Cut'}
export type Details = Record<Prompt,string>
export function detailsOf(entry?:SavedDetails):Details {
  return {mood:entry?.mood ?? '',note:entry?.note ?? '',format:entry?.format ?? '',cut:entry?.cut ?? ''}
}
export function DateField({value,change}:{value:string;change:(day:string)=>void}) {
  return <div className="when">
    <label htmlFor="watched">Watched on</label>
    <div>{[0,-1].map(n => <button key={n} type="button" aria-pressed={value === day(n)}
      onClick={() => change(day(n))}>{n === 0 ? 'Today' : 'Yesterday'}</button>)}
      <input id="watched" type="date" min="0001-01-01" max="9999-12-31" required value={value}
        onChange={e => change(e.target.value)}/>
    </div>
  </div>
}

type PickerProps = {label:string; groups:Group[]; hint:string; value:string; change:(value:string)=>void
  limit:number; multiple?:boolean; recent?:string[]}
function Picker({label,groups,hint,value,change,limit,multiple,recent=[]}:PickerProps) {
  const id = useId()
  const input = useRef<HTMLInputElement>(null)
  const [open,setOpen] = useState(false)
  const [active,setActive] = useState(-1)
  const [search,setSearch] = useState('')
  const separator = ' · '
  const tokens = multiple && value ? value.split(separator) : []
  const full = tokens.length >= 3
  const remaining = limit - value.length - (tokens.length ? separator.length : 0)
  const normalize = (s:string) => s.trim().toLowerCase().replaceAll(' ','')
  const query = normalize(search)
  const options = new Map<string,string>()
  if (!query) for (const choice of recent) options.set(choice,'Recently used')
  for (const [section,items] of groups) {
    for (const item of items) if (normalize(item).includes(query) && !options.has(item)) options.set(item,section)
  }
  const matches = [...options].filter(([item])=>!multiple || (item.length <= remaining &&
    !tokens.some(token=>normalize(token)===normalize(item))))
  useEffect(()=>{
    if (open && active >= 0) document.getElementById(id+'-'+active)?.scrollIntoView({block:'nearest'})
  },[active,id,open])
  useEffect(()=>{
    if (!open) return
    const list=document.getElementById(id+'-list')
    const dialog=input.current?.closest('dialog')
    if (list && dialog) {
      const bottom=dialog.querySelector('.log-bottom')?.getBoundingClientRect().top ?? innerHeight
      const shift=list.getBoundingClientRect().bottom-bottom+10
      if(shift>0) dialog.scrollTop+=Math.min(shift,Math.max(0,input.current!.getBoundingClientRect().top-dialog.getBoundingClientRect().top-36))
    }
  },[open,id])
  function hide() {setOpen(false); setActive(-1); setSearch('')}
  function pick(next:string) {
    if (multiple) {
      const parts = [...tokens]
      for (const item of next.trim().split(separator)) {
        if (item && !parts.some(t=>normalize(t)===normalize(item))) parts.push(item)
      }
      if (parts.length > 3 || parts.join(separator).length > limit) return
      change(parts.join(separator))
    } else change(next)
    hide()
  }
  return <div className="picker">
    <label htmlFor={id}>{label}</label>
    {multiple && <small aria-live="polite">{tokens.length} / 3</small>}
    {tokens.length > 0 && <div className="picks">{tokens.map((t,i)=>
      <button type="button" key={i} aria-label={'Remove '+t} onClick={()=>change(tokens.filter((_,j)=>j!==i).join(separator))}>{t} ×</button>)}</div>}
    <div className="picker-box">
      <input ref={input} id={id} role="combobox" aria-autocomplete="list" autoComplete="off"
        disabled={multiple && (full || remaining < 1)} aria-expanded={open}
        aria-controls={id+'-list'} aria-activedescendant={open && active>=0 ? id+'-'+active : undefined}
        placeholder={full ? 'Three feelings selected' : hint}
        maxLength={multiple ? Math.max(0,remaining) : limit} value={multiple ? search : value}
        onChange={e=>{
          const text=e.target.value
          if (!multiple) change(text)
          setSearch(multiple ? text.replaceAll('·','') : text)
          setActive(-1);setOpen(true)
        }}
        onFocus={()=>setOpen(true)} onClick={()=>setOpen(true)}
        onBlur={()=>{if (multiple && search.trim()) pick(search); else hide()}}
        onKeyDown={e=>{
          if (e.nativeEvent.isComposing) return
          if (e.key==='ArrowDown' || e.key==='ArrowUp') {
            e.preventDefault()
            setOpen(true)
            if (matches.length) setActive(e.key==='ArrowDown' ? (active+1)%matches.length :
              active<=0 ? matches.length-1 : active-1)
          } else if(e.key==='Enter') {
            e.preventDefault()
            if(open && matches[active]) pick(matches[active][0])
            else if(search.trim()) pick(search)
            else setOpen(!open)
          } else if(e.key==='Escape' && open) {
            e.preventDefault();e.stopPropagation();hide()
          }
        }}/>
      {!multiple && value ? <button type="button" aria-label={'Clear '+label} onClick={()=>{change('');hide()}}>×</button> :
        <button type="button" disabled={multiple && (full || remaining<1)} aria-label={'Show '+label+' choices'}
          onMouseDown={e=>e.preventDefault()} onClick={()=>{if(open) input.current?.blur(); else {input.current?.focus();setOpen(true)}}}>
          <svg aria-hidden="true" viewBox="0 0 16 16" width="16"><path d="m3 6 5 5 5-5" stroke="currentColor" fill="none" strokeWidth="1.5"/></svg>
        </button>}
    </div>
    <div className="picker-list" id={id+'-list'} role="listbox" aria-label={label} hidden={!open}>
      {open && matches.map(([text,group],i)=><div role="presentation" key={text}>
        {matches[i-1]?.[1]!==group && <span className="group">{group}</span>}
        <div role="option" id={id+'-'+i} aria-selected={i===active}
          onMouseDown={e=>e.preventDefault()} onClick={()=>pick(text)}>{text}</div></div>)}
      {open && query && !matches.some(([item])=>normalize(item)===query) &&
        <div role="option" aria-selected="false" onMouseDown={e=>e.preventDefault()} onClick={()=>pick(search)}>Use “{search.trim()}”</div>}
    </div>
  </div>
}

export function ViewingFields({value,change,fields=prompts,recent=[]}:{
  value:Details; change:(value:Details)=>void; fields?:readonly Prompt[]; recent?:string[]
}) {
  const [format,...extras] = value.format.split(' + ')
  const set = (key:Prompt,text:string) => change({...value,[key]:text})
  return <>{fields.map(p=><div key={p} className="optional">
    {p==='note' ? <><label htmlFor="log-note">Private note</label>
      <textarea id="log-note" rows={2} maxLength={4000} value={value.note}
        placeholder="A moment you want to remember…" onChange={e=>set('note',e.target.value)}/></> :
    p==='mood' ? <Picker label="How did it make you feel?" multiple groups={feelings} limit={80}
      value={value.mood} change={v=>set('mood',v)} hint="Choose a feeling or write your own"/> :
    p==='cut' ? <Picker label={labels.cut} groups={editions} limit={100}
      value={value.cut} change={v=>set('cut',v)} hint="Theatrical, director’s cut…"/> :
    <><Picker label="Format" groups={formats} limit={80} recent={recent}
      value={format} change={v=>set('format',v ? [v,...extras].join(' + ') : '')} hint="Cinema, streaming, Blu-ray…"/>
      {format && <div className="picks enhancements">
        {enhancements.map(x=>{
          const selected=extras.includes(x)
          return <button type="button" key={x} aria-pressed={selected} onClick={()=>
            set('format',[format,...(selected ? extras.filter(e=>e!==x) : [...extras,x])].join(' + '))}>{x}</button>
        })}
      </div>}</>}
  </div>)}</>
}

export type SavedDetails = Partial<Record<Prompt,string|null>>

export function useDetails(handle:string, saved?:SavedDetails) {
  const [original] = useState(()=>detailsOf(saved))
  const [details,setDetails] = useState(original)
  const [fields,setFields] = useState(()=>prompts.filter(p=>
    preference(handle,'log-fields',prompts.join(',')).split(',').includes(p)))
  const recent = preference(handle,'recent-formats','').split('|').filter(Boolean)
  function toggle(field:Prompt) {
    const next = fields.includes(field) ? fields.filter(p=>p!==field) : [...fields,field]
    setFields(next)
    remember(handle,'log-fields',next.join(','))
  }
  const changes = Object.fromEntries(fields.filter(p=>details[p].trim()!==original[p])
    .map(p=>[p,details[p].trim() || null]))
  return {handle,fields,details,setDetails,toggle,recent,changes}
}

export function DetailFields({editor,title='Entry details',scoreToggle}:{
  editor:ReturnType<typeof useDetails>; title?:string
  scoreToggle?:{showScore:boolean;setShowScore:(show:boolean)=>void}
}) {
  const {handle,fields,details,setDetails,toggle,recent} = editor
  const [custom,setCustom] = useState(false)
  return <>
    <div className="personal">
      <strong>{title}</strong>
      <button type="button" aria-expanded={custom} onClick={() => setCustom(!custom)}>
        {custom ? 'Done' : 'Customize fields'}</button>
    </div>
    {custom && <div className="choices21">
      <p>Choose what to show each time on this browser. Hidden fields stay out of this save.</p>
      {scoreToggle && <button type="button" aria-pressed={scoreToggle.showScore} onClick={() => {
        remember(handle,'quick-score',scoreToggle.showScore ? 'no' : 'yes')
        scoreToggle.setShowScore(!scoreToggle.showScore)
      }}>{scoreToggle.showScore ? '✓ ' : '+ '}Rating</button>}
      {prompts.map(p => <button type="button" key={p} aria-pressed={fields.includes(p)}
        onClick={() => toggle(p)}>{fields.includes(p) ? '✓ ' : '+ '}{labels[p]}</button>)}
    </div>}
    <ViewingFields fields={prompts.filter(p=>fields.includes(p))} value={details} change={setDetails} recent={recent}/>
  </>
}
