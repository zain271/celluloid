import { lazy, Suspense, useEffect, useMemo, useState } from 'react'
import { request } from './accountApi'
import { scoped } from './scope'
import { Private } from './LogFilm'
import { runtime, type Details } from './films'
import {
  all,
  dateLabel,
  decimal,
  rank,
  report,
  time,
  type Movie,
  type Range,
  type Report,
  type Snapshot,
} from './analytics'
import { Calendar } from './Calendar'
import { Cards, FilmList, Metrics, Ranking, Section, type Selection, type Open } from './ReportParts'
import { RatingReport } from './RatingReport'
const Atlas = lazy(() => import('./Atlas'))
const tabs = ['Overview', 'Films & Genres', 'Ratings & Aspects', 'People', 'Viewing Habits']

function Highlights({ r }: { r: Report }) {
  const first = r.events[0],
    last = r.events.at(-1)
  const list: [string, Movie | undefined, string][] = [
    ['Highest rated', r.rated[0], decimal(r.rated[0]?.score)],
    ['Most rewatched', r.repeats[0], r.counts.get(r.repeats[0]?.tmdbId) + ' viewings'],
    [
      'Oldest release',
      r.films.filter((f) => f.releaseYear).sort((a, b) => a.releaseYear! - b.releaseYear!)[0],
      '',
    ],
    ['Longest film', r.byLength.at(-1), runtime(r.byLength.at(-1)?.runtimeMinutes ?? null)],
    ['First viewing', first?.film, first ? dateLabel(first.day) : ''],
    ['Latest viewing', last?.film, last ? dateLabel(last.day) : ''],
  ]
  return (
    <Section title="Frames from your diary">
      <div className="ra-frames">
        {list.map(
          ([label, f, detail]) =>
            f && (
              <a key={label} href={scoped('/films/' + f.tmdbId)}>
                {(f.metadata?.backdrop || f.posterUrl) && (
                  <img
                    src={f.metadata?.backdrop || f.posterUrl!}
                    referrerPolicy="no-referrer"
                    loading="lazy"
                    alt=""
                  />
                )}
                <small>{label}</small>
                <strong>{f.title}</strong>
                <span>{detail || f.releaseYear}</span>
              </a>
            ),
        )}
      </div>
    </Section>
  )
}
function Genres({ r, open }: { r: Report; open: Open }) {
  const ends = r.byLength.length > 1 ? [r.byLength[0], r.byLength.at(-1)!] : r.byLength
  return (
    <>
      <div className="ra-pair">
        <Ranking title="Genres" buckets={r.genres} open={open} />
        <Ranking title="Release decades" buckets={r.decades} open={open} />
      </div>
      <Section title="Around the world">
        {r.countries.length ? (
          <Suspense fallback={<p>Loading map…</p>}>
            <Atlas countries={r.countries} open={open} />
          </Suspense>
        ) : (
          <p>No production countries recorded yet.</p>
        )}
      </Section>
      <div className="ra-pair">
        <Ranking title="Production countries" buckets={r.countries} open={open} />
        <Ranking title="Original languages" buckets={r.languages} open={open} />
      </div>
      <div className="ra-pair">
        <Ranking title="Runtime in minutes" buckets={r.runtime} open={open} fixed />
        {!!ends.length && (
          <Section title={ends.length === 1 ? 'Running time' : 'Short & long'}>
            <Cards
              films={ends}
              caption={(f, i) =>
                (ends.length === 1 ? '' : i ? 'Longest · ' : 'Shortest · ') + runtime(f.runtimeMinutes)
              }
            />
          </Section>
        )}
      </div>
    </>
  )
}
function Habits({ r, open }: { r: Report; open: Open }) {
  return (
    <>
      <p className="ra-caption">
        Each label counts a film once. A film can have several feelings or formats.
      </p>
      {!!r.feelings.length && (
        <Section title="How they left you">
          <div className="ra-feelings">
            {r.feelings.map((b) => (
              <button
                key={b.name}
                onClick={() => open(b)}
                style={{ fontSize: 1 + Math.sqrt(b.items.length / r.feelings[0].items.length) * 1.1 + 'em' }}
              >
                {b.name} <small>{b.items.length}</small>
              </button>
            ))}
          </div>
        </Section>
      )}
      <div className="ra-pair">
        {!!r.formats.length && (
          <Ranking title="Formats & enhancements" buckets={r.formats} open={open} fixed />
        )}
        {!!r.cuts.length && <Ranking title="Editions & cuts" buckets={r.cuts} open={open} fixed />}
      </div>
      {!r.feelings.length && !r.formats.length && !r.cuts.length && (
        <p>Add a feeling, format or cut when you rate or log a film to see your viewing habits.</p>
      )}
    </>
  )
}
function Content({ data }: { data: Snapshot }) {
  const [tab, select] = useState(0)
  const [period, set] = useState('all')
  const [custom, change] = useState(all)
  const [selection, open] = useState<Selection>()
  const years = useMemo(
    () => [...new Set(data.visits.map((v) => v.day.slice(0, 4)))].sort().reverse(),
    [data],
  )
  const range: Range = useMemo(
    () =>
      period === 'all'
        ? all
        : period === 'custom'
          ? custom
          : { from: period + '-01-01', to: period + '-12-31' },
    [custom, period],
  )
  const r = useMemo(() => report(data, range), [data, range])
  const hero = [...r.rated, ...r.films].find((f) => f.metadata?.backdrop) ?? r.rated[0] ?? r.films[0]
  // Legacy snapshots lack a backdrop. Make at most one film lookup per selected hero.
  const [fallback, art] = useState<{ id: number; url: string }>()
  const legacy = hero && hero.metadata?.backdrop === undefined ? hero.tmdbId : undefined
  useEffect(() => {
    if (!legacy) return
    const controller = new AbortController()
    request<Details>('films/' + legacy, {
      signal: AbortSignal.any([controller.signal, AbortSignal.timeout(5000)]),
    })
      .then((d) => {
        if (d.backdropUrl && !controller.signal.aborted) art({ id: legacy, url: d.backdropUrl })
      })
      .catch(() => {})
    return () => controller.abort()
  }, [legacy])
  const backdrop = hero?.metadata?.backdrop || (fallback?.id === legacy ? fallback?.url : null)
  const best = rank(r.genres, true)[0]
  const invalid = period === 'custom' && (!range.from || !range.to || range.from > range.to)
  return (
    <div className="ra">
      <div className="ra-hero">
        {!invalid && backdrop && (
          <img
            key={backdrop}
            src={backdrop}
            alt=""
            referrerPolicy="no-referrer"
            onError={(e) => {
              e.currentTarget.hidden = true
            }}
          />
        )}
        <div>
          <Private />
          <h1>In Retrospect</h1>
          <p>An intimate look at your life in cinema.</p>
        </div>
        <div className="ra-period">
          <select
            aria-label="Analytics period"
            value={period}
            onChange={(e) => {
              set(e.target.value)
              if (e.target.value === 'custom' && !custom.from && !custom.to) {
                const days = data.visits.map((v) => v.day).sort()
                change({ from: days[0] ?? '', to: days.at(-1) ?? '' })
              }
            }}
          >
            <option value="all">All time</option>
            {years.map((y) => (
              <option key={y}>{y}</option>
            ))}
            <option value="custom">Custom range</option>
          </select>
          {period === 'custom' &&
            (['from', 'to'] as const).map((k) => (
              <label key={k}>
                {k === 'from' ? 'From' : 'To'}
                <input
                  type="date"
                  value={custom[k]}
                  onChange={(e) => change({ ...custom, [k]: e.target.value })}
                />
              </label>
            ))}
        </div>
      </div>
      <div className="ra-tabs" role="group" aria-label="Analytics sections">
        {tabs.map((t, i) => (
          <button key={t} aria-pressed={tab === i} onClick={() => select(i)}>
            {t}
          </button>
        ))}
      </div>
      {invalid ? (
        <p role="alert">Choose both dates with the start on or before the end.</p>
      ) : !r.films.length ? (
        <section className="ra-empty">
          <h2>{data.films.length ? 'No diary entries in this period' : 'Your first film starts here'}</h2>
          {data.films.length ? (
            <button onClick={() => set('all')}>Show all time</button>
          ) : (
            <a href={scoped('/films')}>Explore films →</a>
          )}
        </section>
      ) : (
        <div key={period + range.from + range.to}>
          {tab === 0 && (
            <>
              <Metrics
                items={[
                  ['Films watched', r.films.length],
                  ['Diary entries', r.events.length],
                  ['Est. watch time', time(r.minutes)],
                  ['Average rating', decimal(r.stats.average)],
                ]}
              />
              <div className="ra-facts">
                <span>
                  {r.directors.length} {r.directors.length === 1 ? 'director' : 'directors'}
                </span>
                <span>
                  {r.countries.length} {r.countries.length === 1 ? 'country' : 'countries'}
                </span>
                <span>
                  {r.languages.length} {r.languages.length === 1 ? 'language' : 'languages'}
                </span>
                {best && (
                  <span>
                    Highest-rated genre · {best.name} ({decimal(best.avg)} from {best.n})
                  </span>
                )}
              </div>
              <Calendar r={r} range={range} open={open} />
              <Highlights r={r} />
            </>
          )}
          {tab === 1 && <Genres r={r} open={open} />}
          {tab === 2 && <RatingReport r={r} open={open} />}
          {tab === 3 && (
            <>
              <p className="ra-caption">
                Select a name for the filmography when available. Select a bar to see the films you watched.
              </p>
              <div className="ra-pair">
                {(['directors', 'actors'] as const).map((role) => (
                  <Ranking
                    key={role}
                    title={role === 'directors' ? 'Directors' : 'Actors'}
                    role={role}
                    buckets={r[role]}
                    open={open}
                  />
                ))}
              </div>
            </>
          )}
          {tab === 4 && <Habits r={r} open={open} />}
          <details className="ra-method">
            <summary>How these numbers work</summary>
            <p>
              {period === 'all'
                ? 'All time includes undated films and ratings. An undated film with no diary entries contributes one runtime.'
                : 'Only diary entries watched in this period count. Undated films and ratings are excluded.'}{' '}
              Every dated viewing contributes its runtime. {r.missing} films lack a runtime.
            </p>
            <p>
              Film averages use the latest available score for each film ({r.rated.length} rated). Each aspect
              uses its latest available value. Unrated films are skipped and zero counts. People are grouped
              by credited name. Best averages require three rated films.
            </p>
            <p>
              Calendar records use watched dates. Missing metadata is excluded from the affected chart. Map
              data from Natural Earth via world-atlas.
            </p>
          </details>
        </div>
      )}
      {selection && <FilmList selection={selection} close={() => open(undefined)} />}
    </div>
  )
}
export default function Analytics({ handle }: { handle: string }) {
  const [data, set] = useState<Snapshot>()
  const [error, fail] = useState(false)
  const [attempt, retry] = useState(0)
  useEffect(() => {
    const abort = new AbortController()
    request<Snapshot>('library/analytics', {
      headers: { 'X-Expected-Handle': handle },
      signal: AbortSignal.any([abort.signal, AbortSignal.timeout(20000)]),
    })
      .then((d) => {
        if (!abort.signal.aborted) set(d)
      })
      .catch(() => {
        if (!abort.signal.aborted) fail(true)
      })
    return () => abort.abort()
  }, [handle, attempt])
  return data ? (
    <Content data={data} />
  ) : error ? (
    <p role="alert">
      Couldn’t load your analytics.{' '}
      <button
        onClick={() => {
          fail(false)
          retry(attempt + 1)
        }}
      >
        Try again
      </button>
    </p>
  ) : (
    <p role="status">Gathering your films…</p>
  )
}
