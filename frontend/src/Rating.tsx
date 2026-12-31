import { useId, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { readScore, scoreColour, scoreInk, type Entry } from './viewing'
import { aspects, perfect, sameParts, weighted, type Aspect, type RatingInput, type Scores } from './weights'
import './rating.css'

function Quick({raw, change}: {raw: string; change: (raw: string) => void}) {
  const score = readScore(raw)
  const invalid = Number.isNaN(score)
  const value = invalid ? null : score
  const style = {'--score': scoreColour(value), '--score-ink':scoreInk(value)} as CSSProperties
  function adjust(by: number) {
    change((Math.min(100, Math.max(0, Math.round((value ?? 0) * 10) + by)) / 10).toFixed(1))
  }
  return <section className="quick" data-perfect={score === 10} aria-label="Quick rating" style={style}>
    <div className="score-head">
      <div><label htmlFor="score">Quick score</label>
        {value === null && !invalid ? <span>Unrated</span> :
          <button type="button" className="clear-score" onClick={() => change('')}>Clear rating</button>}
      </div>
      <div className="numeric">
        <button type="button" aria-label="Decrease by 0.1" disabled={value === null || value <= 0} onClick={() => adjust(-1)}>−</button>
        <input type="text" inputMode="decimal" id="score" value={raw} placeholder="—" autoComplete="off"
          aria-invalid={invalid} aria-describedby={invalid ? 'score-problem' : undefined}
          onChange={e => change(e.target.value)} onFocus={e => e.currentTarget.select()}
          onBlur={() => {if (value !== null) change(value.toFixed(1))}}/>
        <span>/ 10</span>
        <button type="button" aria-label="Increase by 0.1" disabled={value === 10} onClick={() => adjust(1)}>+</button>
      </div>
    </div>
    <div className={'scale' + (value === null ? ' blank' : '')}>
      <div className="ticks" aria-hidden="true">
        {Array.from({length:101},(_,i) => <i key={i} style={{background:scoreColour(i / 10)}}/>)}
      </div>
      <input type="range" min="0" max="10" step="0.1" value={value ?? 0} aria-label="Adjust score"
        aria-valuetext={value === null ? 'Unrated' : value.toFixed(1) + ' out of 10'}
        onChange={e => change(Number(e.target.value).toFixed(1))}
        onClick={e => {if (value === null) change(Number(e.currentTarget.value).toFixed(1))}}
        onKeyDown={e => {if (e.key === 'Home') change('0.0')}}/>
    </div>
    <div className="marks" aria-hidden="true">{[0,2,4,6,8,10].map(n => <span key={n}>{n}</span>)}</div>
    {invalid && <p role="alert" id="score-problem">Enter 0 to 10 with at most one decimal place.</p>}
  </section>
}

export function useRating(initial?: Pick<Entry,'score'|'aspects'>) {
  const [split, setSplit] = useState(!!initial?.aspects)
  const [quick, setQuick] = useState(initial?.aspects ? '' : initial?.score?.toFixed(1) ?? '')
  const [fields, setFields] = useState<Partial<Record<Aspect,string>>>(() =>
    Object.fromEntries(aspects.map(([key]) => [key, initial?.aspects?.[key]?.toFixed(1) ?? ''])))
  const parts: Scores = {}
  for (const [key] of aspects) {
    const value = readScore(fields[key] ?? '')
    if (value !== null) parts[key] = value
  }
  const count = Object.keys(parts).length
  const score = split ? weighted(parts) : readScore(quick)
  const payload: RatingInput = split && count ? {aspects:parts} : {score}
  function matches(entry: Pick<Entry,'score'|'aspects'>) {
    return score === entry.score && sameParts(payload.aspects, entry.aspects)
  }
  return {split, setSplit, quick, setQuick, fields, parts, count, score, payload, matches,
    started: !!quick || count > 0,
    set: (key: Aspect, value: string) => setFields(old => ({...old,[key]:value})),
    clear: () => setFields({})}
}

function Info({name, children}: {name:string; children:ReactNode}) {
  const id = useId()
  const [open,setOpen] = useState(false)
  const touch = useRef(false)
  return <span className="rating-info" onPointerLeave={e => { if (e.pointerType === 'mouse') setOpen(false) }}>
    <button type="button" aria-label={name} aria-expanded={open} aria-controls={id}
      aria-describedby={open ? id : undefined}
      onPointerEnter={e => { if (e.pointerType === 'mouse') setOpen(true) }}
      onPointerDown={e => { touch.current = e.pointerType !== 'mouse' }}
      onFocus={e => { if (e.target.matches(':focus-visible')) setOpen(true) }}
      onClick={e => setOpen(e.detail && !touch.current ? true : !open)}
      onBlur={() => setOpen(false)}
      onKeyDown={e => { if (e.key === 'Escape' && open) { e.preventDefault(); e.stopPropagation(); setOpen(false) } }}>
      <svg width="16" height="16" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true">
        <circle cx="10" cy="10" r="8"/><path d="M10 9v5m0-9v2"/>
      </svg>
    </button>
    <span role="tooltip" className="rating-tip" id={id} hidden={!open}>{children}</span>
  </span>
}

export function ratingInk(score:number|null, parts?:Scores|null) {
  return scoreInk(score === 10 && !perfect(score,parts) ? 9.9 : score)
}

export function SavedParts({parts}: {parts:Scores}) {
  return <details className="saved-parts">
    <summary>View breakdown</summary>
    {aspects.map(([key,label]) => {
      const value = parts[key]
      return value === undefined ? null : <div key={key}>{label}
        <strong style={{color:scoreInk(value)}}>{value.toFixed(1)}</strong></div>
    })}
  </details>
}

export function Rating({rating:r}: {rating:ReturnType<typeof useRating>}) {
  const invalid = Number.isNaN(r.score)
  const other = r.split ? !!r.quick : !!r.count
  return <div className="rating-panel">
    <div className="rating-switch" role="group" aria-label="Rating mode">
      <button type="button" aria-pressed={!r.split} onClick={() => r.setSplit(false)}>Quick Score</button>
      <button type="button" aria-pressed={r.split} onClick={() => r.setSplit(true)}>Breakdown</button>
    </div>
    {other && <p className="mode-note" role="note">Your {r.split ? 'quick score' : 'breakdown'} is still here if you switch back.
      {' '}{r.score === null ? 'Saving now leaves this viewing unrated.' : 'Only the selected mode will be saved.'}</p>}
    {!r.split ? <Quick raw={r.quick} change={r.setQuick}/> :
      <section className="breakdown" aria-label="Rating breakdown">
        <div className="overall">
          <div>
            <div className="overall-title">Overall score
              <Info name="How your score is calculated">
                <strong>How your score is calculated</strong>
                Only the aspects you rate count. Their weights adjust to total 100%. A zero counts too.
                {aspects.map(([key,label,weight]) => <span key={key} className="weight-line">
                  {label}<i style={{'--share':weight * 4 + '%'} as CSSProperties}/>{weight}%
                </span>)}
              </Info>
            </div>
            <span className="progress-text">{r.count ? r.count + ' of ' + aspects.length + ' rated' : 'Rate any aspect to begin'}</span>
            {r.count > 0 && <button className="reset-parts" type="button" onClick={r.clear}>Clear all</button>}
          </div>
          <div className="total" aria-live="polite" data-perfect={perfect(r.score,r.parts)}>
            <strong style={{color:ratingInk(r.score,r.parts)}}>{invalid || r.score === null ? '—' : r.score.toFixed(1)}</strong> / 10
          </div>
        </div>
        {aspects.map(([key,label,,tip]) => {
          const value = r.parts[key] ?? null
          const bad = Number.isNaN(value)
          const active = value !== null && !bad
          const setNumber = (n:number) => r.set(key,n.toFixed(1))
          return <div className="aspect-row" key={key} data-blank={!active}
            style={{'--ink':scoreInk(value),'--fill':(active ? value * 10 : 0)+'%'} as CSSProperties}>
            <div className="aspect-title"><label htmlFor={'aspect-'+key}>{label}</label>
              <Info name={'About '+label}>{tip}</Info>
            </div>
            <div className="aspect-scale">
              <input type="range" min="0" max="10" step="0.1" value={active ? value : 0}
                aria-label={'Adjust '+label} aria-valuetext={active ? value.toFixed(1)+' out of 10' : 'Unrated'}
                onChange={e => setNumber(e.target.valueAsNumber)}
                onClick={e => {if (!active) setNumber(e.currentTarget.valueAsNumber)}}
                onKeyDown={e => {if (e.key === 'Home') setNumber(0)}}/>
            </div>
            <input type="text" id={'aspect-'+key} autoComplete="off" inputMode="decimal" placeholder="—"
              aria-invalid={bad} aria-describedby={bad ? 'aspect-error' : undefined}
              value={r.fields[key] ?? ''} onFocus={e => e.target.select()}
              onChange={e => r.set(key,e.target.value)} onBlur={() => {if (active) setNumber(value)}}/>
            <button type="button" className="clear-aspect" aria-label={'Clear '+label}
              disabled={value === null} onClick={() => r.set(key,'')}>×</button>
          </div>
        })}
        {invalid && <p role="alert" id="aspect-error">Enter 0 to 10 with at most one decimal place.</p>}
      </section>}
  </div>
}
