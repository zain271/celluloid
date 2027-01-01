import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Poster } from './Shelf'
import { Face } from './ProfileView'
import { request } from './accountApi'
import { scoped } from './scope'
import { ratingInk } from './Rating'
import { decimal, rank, type Bucket, type Movie, type Person } from './analytics'

export function Section({
  title,
  children,
  aside,
}: {
  title: string
  children: ReactNode
  aside?: ReactNode
}) {
  return (
    <section className="ra-section">
      <header>
        <h2>{title}</h2>
        {aside}
      </header>
      {children}
    </section>
  )
}
export function Switch({
  options,
  value,
  change,
}: {
  options: string[]
  value: number
  change: (value: number) => void
}) {
  return (
    <div className="ra-switch">
      {options.map((label, i) => (
        <button type="button" key={label} aria-pressed={i === value} onClick={() => change(i)}>
          {label}
        </button>
      ))}
    </div>
  )
}
export function Metrics({ items }: { items: [string, ReactNode][] }) {
  return (
    <dl className="ra-metrics">
      {items.map(([label, value]) => (
        <div key={label}>
          <dt>{label}</dt>
          <dd>{value ?? '—'}</dd>
        </div>
      ))}
    </dl>
  )
}
export function Score({ value }: { value: number | null }) {
  return <b style={{ color: ratingInk(value) }}>{decimal(value)}</b>
}
export function Cards({ films, caption }: { films: Movie[]; caption?: (f: Movie, i: number) => ReactNode }) {
  return (
    <div className="ra-cards">
      {films.map((f, i) => (
        <a href={scoped('/films/' + f.tmdbId)} key={f.tmdbId + '-' + i}>
          <Poster film={f} />
          <strong>{f.title}</strong>
          <span>
            {caption ? (
              caption(f, i)
            ) : (
              <>
                {f.releaseYear} {f.score != null && <Score value={f.score} />}
              </>
            )}
          </span>
        </a>
      ))}
    </div>
  )
}
export type Selection = Bucket & { values?: (number | null)[] }
export type Open = (group: Selection) => void
export function FilmList({ selection, close }: { selection: Selection; close: () => void }) {
  const ref = useRef<HTMLDialogElement>(null)
  const [limit, more] = useState(24)
  useEffect(() => {
    const el = ref.current!
    el.showModal()
    return () => el.close()
  }, [])
  return (
    <dialog ref={ref} className="ra-dialog" aria-labelledby="ra-selected" onCancel={close}>
      <header>
        <h2 id="ra-selected">{selection.name}</h2>
        <button onClick={close} aria-label="Close films">
          ×
        </button>
      </header>
      <Cards
        films={selection.items.slice(0, limit)}
        caption={
          selection.values
            ? (_, i) => (selection.values![i] == null ? 'Unrated' : <Score value={selection.values![i]} />)
            : undefined
        }
      />
      {selection.items.length > limit && <button onClick={() => more(limit + 24)}>Show more films</button>}
    </dialog>
  )
}
type Credits = Record<string, Person[]>
// Share one lookup across all displayed rows for a film, including StrictMode remounts.
const pending = new Map<number, Promise<Credits>>()
function credits(id: number) {
  const current = pending.get(id)
  if (current) return current
  const result = request<Credits>('people/credits/' + id).catch(() => {
    pending.delete(id)
    return {} as Credits
  })
  if (pending.size >= 64) pending.delete(pending.keys().next().value!)
  pending.set(id, result)
  return result
}

function ArtistLink({ bucket, role, open }: { bucket: Bucket; role: string; open: Open }) {
  const saved = bucket.items.flatMap((f) => f.metadata?.artists?.filter((p) => p.name === bucket.name) ?? [])
  const known = saved.find((p) => p.image) ?? saved[0]
  const id = bucket.items[0].tmdbId
  const [resolved, set] = useState<Person>()
  useEffect(() => {
    if (known?.image) return
    let live = true
    credits(id).then((data) => {
      if (!live) return
      const matches = data[role]?.filter((p) => p.name === bucket.name && (!known || known.id === p.id)) ?? []
      if (new Set(matches.map((p) => p.id)).size === 1) set(matches.find((p) => p.image) ?? matches[0])
    })
    return () => {
      live = false
    }
  }, [id, role, bucket.name, known?.id, known?.image])
  const person = resolved ?? known
  const label = (
    <>
      <Face key={person?.image ?? bucket.name} person={person ?? { id: 0, name: bucket.name, image: null }} />
      <span>{bucket.name}</span>
    </>
  )
  return person ? (
    <a aria-label={bucket.name} href={scoped('/people/' + person.id + '?role=' + role)}>
      {label}
    </a>
  ) : (
    <button onClick={() => open(bucket)} title="View watched films">
      {label}
    </button>
  )
}

export function Ranking({
  title,
  buckets,
  open,
  role,
  fixed = false,
}: {
  title: string
  buckets: Bucket[]
  open: Open
  role?: string
  fixed?: boolean
}) {
  const [best, set] = useState(0)
  const [limit, more] = useState(6)
  const rows = rank(buckets, !!best)
  const peak = best ? 10 : Math.max(1, ...buckets.map((b) => b.items.length))
  return (
    <Section
      title={title}
      aside={
        !fixed && (
          <Switch
            options={['Most watched', 'Highest rated']}
            value={best}
            change={(v) => {
              set(v)
              more(6)
            }}
          />
        )
      }
    >
      {best === 1 && <p className="ra-caption">At least three rated films per group.</p>}
      {!rows.length && (
        <p className="ra-caption">{best ? 'No groups qualify yet.' : 'No matching credits yet.'}</p>
      )}
      {rows.slice(0, limit).map((b) => {
        const count = b.items.length
        const text = count + (count === 1 ? ' film' : ' films')
        return (
          <div className={'ra-rank' + (role ? ' ra-artist' : '')} key={b.name}>
            {role ? (
              <ArtistLink key={role + b.items[0].tmdbId} role={role} bucket={b} open={open} />
            ) : (
              <button onClick={() => open(b)}>{b.name}</button>
            )}
            <button className="ra-bar" aria-label={'Show ' + text + ' · ' + b.name} onClick={() => open(b)}>
              <span>
                <i style={{ width: (100 * (best ? b.avg! : count)) / peak + '%' }} />
              </span>
              <strong className="ra-count">{count}</strong>
            </button>
            <span title={b.n + ' rated films'}>
              {role && !b.n && <small>Unrated</small>}
              {!fixed && b.n > 0 && (
                <>
                  <Score value={b.avg} />
                  <small> · {b.n} rated</small>
                </>
              )}
            </span>
          </div>
        )
      })}
      {rows.length > limit && (
        <button onClick={() => more(limit + 12)}>Show more ({rows.length - limit}) ↓</button>
      )}
    </Section>
  )
}
