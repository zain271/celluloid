import { useEffect, useState, type ReactNode } from 'react'
import { request, AccountError } from './accountApi'
import { scoped, inDemo } from './scope'
import { useLibrary } from './Collection'
import type { Film } from './films'
import { Face, Lines, ProfileView, type Line, type Profile, type PickItem } from './ProfileView'
import { ProfileEditor } from './ProfileEditor'
import { Poster } from './Shelf'
import { ratingInk } from './Rating'

function Resource<T>({ path, children }: { path: string; children: (value: T) => ReactNode }) {
  const [data, set] = useState<T>(),
    [message, tell] = useState(''),
    [retry, again] = useState(0)
  useEffect(() => {
    let live = true
    request<T>(path)
      .then((v) => {
        if (live) set(v)
      })
      .catch((e) => {
        if (live)
          tell(
            e instanceof AccountError && e.status === 404
              ? 'This page isn’t available.'
              : 'Couldn’t load this page. Please try again.',
          )
      })
    return () => {
      live = false
    }
  }, [path, retry])
  if (message)
    return (
      <div className="catalogue-message">
        <p role="alert">{message}</p>
        <button
          onClick={() => {
            tell('')
            again(retry + 1)
          }}
        >
          Try again
        </button>
      </div>
    )
  return data ? (
    children(data)
  ) : (
    <p className="loading" role="status">
      Loading…
    </p>
  )
}

function Members() {
  const [q, search] = useState(''),
    [term, set] = useState('')
  useEffect(() => {
    set('')
    const id = setTimeout(() => set(q.trim().replace(/^@/, '').toLowerCase()), 280)
    return () => clearTimeout(id)
  }, [q])
  return (
    <div className="member-search">
      <h1>Find members</h1>
      <input
        type="search"
        value={q}
        maxLength={25}
        onChange={(e) => search(e.target.value)}
        aria-label="Search by username"
        placeholder="Search by username"
      />
      {!/^[a-z0-9_]{2,24}$/.test(term) ? (
        <p>Enter at least two letters, numbers or underscores.</p>
      ) : (
        <Resource<{ handle: string; name: string | null; visible: boolean }[]>
          key={term}
          path={'profiles?query=' + encodeURIComponent(term)}
        >
          {(items) =>
            items.length ? (
              items.map((user) => (
                <a key={user.handle} className="credit-row" href={scoped('/profile/' + user.handle)}>
                  <span>@{user.handle}</span>
                  <small>{user.visible ? user.name : 'Private profile'}</small>→
                </a>
              ))
            ) : (
              <p>No members found.</p>
            )
          }
        </Resource>
      )}
    </div>
  )
}

type Person = { person: PickItem; biography: string | null; directed: Film[]; acted: Film[] }
function Artist({ data, acting }: { data: Person; acting: boolean }) {
  const lib = useLibrary()
  const [cast, role] = useState(data.acted.length > 0 && (acting || !data.directed.length))
  const [filter, choose] = useState('All'),
    [limit, more] = useState(24)
  const [expanded, expand] = useState(false)
  const films = [...(cast ? data.acted : data.directed)].sort(
    (a, b) => (b.releaseYear ?? 0) - (a.releaseYear ?? 0) || a.title.localeCompare(b.title),
  )
  const seen = films.filter((f) => lib?.rows.get(f.tmdbId)?.added)
  const scores = seen.map((f) => lib!.rows.get(f.tmdbId)?.score).filter((n): n is number => n != null)
  const results =
    filter === 'All'
      ? films
      : filter === 'Watched'
        ? seen
        : films.filter((f) => !lib?.rows.get(f.tmdbId)?.added)
  const bio = data.biography || ''
  return (
    <article className="folio artist-page">
      <header>
        <Face person={data.person} />
        <div>
          <p className="folio-kicker">
            {[data.directed.length ? 'Director' : '', data.acted.length ? 'Actor' : '']
              .filter(Boolean)
              .join(' · ') || 'Film credits'}
          </p>
          <h1>{data.person.name}</h1>
          {bio && (
            <p>
              {expanded || bio.length <= 350 ? bio : bio.slice(0, 350).trimEnd() + '…'}{' '}
              {bio.length > 350 && (
                <button onClick={() => expand(!expanded)}>{expanded ? 'Less' : 'Read more'}</button>
              )}
            </p>
          )}
        </div>
      </header>
      <section className="folio-block">
        <h2>Filmography</h2>
        <div className="artist-filters">
          <div className="folio-tabs">
            {[false, true].map(
              (which) =>
                (which ? data.acted : data.directed).length > 0 && (
                  <button
                    key={String(which)}
                    aria-pressed={which === cast}
                    onClick={() => {
                      role(which)
                      choose('All')
                      more(24)
                    }}
                  >
                    {which ? 'Acting' : 'Directing'}
                  </button>
                ),
            )}
          </div>
          {lib?.ready && (
            <div className="folio-tabs">
              {['All', 'Watched', 'Unseen'].map((f) => (
                <button
                  key={f}
                  aria-pressed={filter === f}
                  onClick={() => {
                    choose(f)
                    more(24)
                  }}
                >
                  {f}
                </button>
              ))}
            </div>
          )}
        </div>
        {lib?.ready && (
          <p>
            {seen.length} of {films.length} watched{' '}
            {scores.length > 0 &&
              ' · Your average ' + (scores.reduce((a, b) => a + b, 0) / scores.length).toFixed(1)}
          </p>
        )}
        <div className="covers">
          {results.slice(0, limit).map((f) => {
            const t = lib?.rows.get(f.tmdbId)
            return (
              <a className="film" key={f.tmdbId} href={scoped('/films/' + f.tmdbId)}>
                <Poster film={f} />
                <span className="film-title">{f.title}</span>
                <small>
                  {f.releaseYear} {t?.added && ' · Watched'}{' '}
                  {t?.score != null && <b style={{ color: ratingInk(t.score) }}>{t.score.toFixed(1)}</b>}
                </small>
              </a>
            )
          })}
        </div>
        {!results.length && <p>No films here yet.</p>}
        {results.length > limit && (
          <button className="folio-btn" onClick={() => more(limit + 24)}>
            Show more
          </button>
        )}
      </section>
    </article>
  )
}

export function Profiles({ handle, url, login }: { handle?: string; url: URL; login: () => void }) {
  const path = url.pathname.replace(/^\/demo\//, '/')
  const artist = path.match(/^\/people\/(\d+)$/)
  const edit = path === '/edit-profile'
  const section = url.searchParams.get('show')
  const target = path.match(/^\/profile\/([a-z0-9_]{3,24})$/)?.[1] ?? handle
  const title = artist
    ? 'Filmography'
    : edit
      ? 'Edit profile'
      : path === '/members'
        ? 'Find members'
        : '@' + target
  useEffect(() => {
    document.title = title + ' · Celluloid'
  }, [title])
  if (artist)
    return (
      <Resource<Person> path={'people/' + artist[1]}>
        {(data) => <Artist data={data} acting={url.searchParams.get('role') === 'actors'} />}
      </Resource>
    )
  if (!handle)
    return (
      <div className="catalogue-message">
        <h1>Member profiles</h1>
        <button onClick={login}>Sign in to view profiles</button>
      </div>
    )
  if (path === '/members') return inDemo ? <p>Member search is unavailable in the demo.</p> : <Members />
  if (section && ['films', 'diary', 'watchlist'].includes(section)) {
    const page = Math.max(0, Math.floor(Number(url.searchParams.get('page')) || 0))
    const link = '/profile/' + target + '?show=' + section + '&page='
    return (
      <div className="folio">
        <a href={scoped('/profile/' + target)}>← @{target}</a>
        <h1>{section === 'films' ? 'Films' : section === 'diary' ? 'Diary' : 'Watchlist'}</h1>
        <Resource<Line[]> path={'profiles/' + target + '/shared/' + section + '?page=' + page}>
          {(items) => (
            <>
              {items.length ? <Lines items={items} /> : <p>No more entries.</p>}
              <div className="pages">
                {page > 0 && <a href={scoped(link + (page - 1))}>Previous</a>}
                {items.length === 24 && <a href={scoped(link + (page + 1))}>Next</a>}
              </div>
            </>
          )}
        </Resource>
      </div>
    )
  }
  return (
    <Resource<Profile> path={'profiles/' + target}>
      {(data) => (edit && data.owner ? <ProfileEditor data={data} /> : <ProfileView data={data} />)}
    </Resource>
  )
}
