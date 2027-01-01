import { useEffect, useState } from 'react'
import { scoped, inDemo } from './scope'
import { request } from './accountApi'
import { Icon, Poster } from './Shelf'
import { ratingInk } from './Rating'
import { runtime } from './films'

export type PickItem = {
  id: number
  name: string
  image: string | null
  backdrop?: string | null
  year?: number | null
}
export type Group = 'films' | 'directors' | 'actors'
export type Sharing = { stats: boolean; activity: boolean; films: boolean; diary: boolean; watchlist: boolean }
export type Settings = {
  name: string
  bio: string
  location: string
  website: string
  quote: string
  source: string
  avatar: string
  cover: PickItem | null
  focus: number
  films: PickItem[]
  reason: string
  directors: PickItem[]
  actors: PickItem[]
  share: Sharing
}
type Count = { name: string; count: number }
type Stats = {
  films: number
  entries: number
  minutes: number
  unknown: number
  average: number | null
  rated: number
  genres: Count[]
  director: Count | null
  actor: Count | null
  best: { name: string; average: number; rated: number } | null
  decade: Count | null
}
export type Line = {
  id: number
  title: string
  year: number | null
  image: string | null
  date: string | null
  score: number | null
}
export type Profile = {
  handle: string
  visible: boolean
  owner: boolean
  settings?: Settings
  joined?: string
  revision?: number
  nextRename?: string
  photo?: string | null
  stats?: Stats
  activity?: Line[]
}
const date = (value: string, day = false) =>
  new Date(value + 'T12:00:00Z').toLocaleDateString('en-GB', {
    day: day ? 'numeric' : undefined,
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  })

export function Avatar({ handle, avatar, photo }: { handle: string; avatar?: string; photo?: string | null }) {
  return (
    <span className={'portrait avatar-' + (avatar || 'initial')} aria-hidden="true">
      {photo && avatar === 'photo' ? (
        <img alt="" src={photo} />
      ) : avatar === 'frame' ? (
        <Icon name="film" />
      ) : avatar === 'moon' || avatar === 'dusk' ? null : (
        handle[0]?.toUpperCase()
      )}
    </span>
  )
}

export function MenuAvatar({ handle }: { handle: string }) {
  const [data, set] = useState<{ photo: string; avatar: string }>()
  useEffect(() => {
    let live = true
    request<{ photo: string; avatar: string }>('profiles/self/avatar', {
      headers: { 'X-Expected-Handle': handle },
    })
      .then((v) => {
        if (live) set(v)
      })
      .catch(() => {})
    return () => {
      live = false
    }
  }, [handle])
  return <Avatar handle={handle} {...data} />
}

export function Face({ person }: { person: PickItem }) {
  const [failed, set] = useState(false)
  return (
    <span className="face">
      {person.image && !failed ? (
        <img src={person.image} referrerPolicy="no-referrer" alt="" loading="lazy" onError={() => set(true)} />
      ) : (
        person.name[0]
      )}
    </span>
  )
}

function Cover({ s }: { s: Settings }) {
  return (
    <div className={s.cover ? 'profile-cover film-cover' : 'profile-cover'}>
      {s.cover?.backdrop && (
        <img
          key={s.cover.id}
          alt=""
          src={s.cover.backdrop}
          style={{ objectPosition: '50% ' + s.focus + '%' }}
          onError={(e) => {
            e.currentTarget.hidden = true
          }}
        />
      )}
      {s.cover && (
        <span>
          {s.cover.name} {s.cover.year && ' · ' + s.cover.year}
        </span>
      )}
    </div>
  )
}

function Numbers({ stats: t }: { stats: Stats }) {
  return (
    <div className="numbers">
      {[
        [t.films, 'Films watched'],
        [t.entries, 'Diary entries'],
        [runtime(t.minutes) || (t.unknown ? '—' : '0h'), 'Est. watch time'],
        [t.average?.toFixed(1) ?? '—', 'Average rating'],
      ].map(([value, label]) => (
        <div key={label}>
          <strong>{value}</strong>
          <span>{label}</span>
        </div>
      ))}
    </div>
  )
}

function Genres({ genres }: { genres: Count[] }) {
  const angle = (i: number) => (i * 2 * Math.PI) / genres.length - Math.PI / 2
  const point = (i: number, r: number) => [110 + r * Math.cos(angle(i)), 110 + r * Math.sin(angle(i))]
  const shape = (level?: number) =>
    genres.map((g, i) => point(i, (level ?? g.count / genres[0].count) * 88).join(',')).join(' ')
  return (
    <div className="genre-map">
      {genres.length >= 3 && (
        <svg viewBox="0 0 220 220" aria-hidden="true">
          {[0.25, 0.5, 0.75, 1].map((n) => (
            <polygon key={n} points={shape(n)} fill="none" stroke="#f7d39940" />
          ))}
          {genres.map((g, i) => (
            <line key={g.name} x1="110" y1="110" x2={point(i, 88)[0]} y2={point(i, 88)[1]} stroke="#f7d39940" />
          ))}
          <polygon points={shape()} fill="#efc99533" stroke="#f7d399" strokeWidth="1.8" />
          {genres.map((g, i) => {
            const [x, y] = point(i, (88 * g.count) / genres[0].count)
            return (
              <g key={g.name}>
                <circle cx={x} cy={y} r="3.2" fill="#ffe4b1" />
                <text
                  x={point(i, 102)[0]}
                  y={point(i, 102)[1] + 4}
                  fill="#ffe4b1"
                  textAnchor="middle"
                  fontSize="11"
                >
                  {i + 1}
                </text>
              </g>
            )
          })}
        </svg>
      )}
      <ol>
        {genres.map((g) => (
          <li key={g.name}>
            {g.name}
            <b>{g.count}</b>
          </li>
        ))}
      </ol>
    </div>
  )
}

function MostWatched({ label, item }: { label: string; item: Count | null }) {
  if (!item) return null
  return (
    <>
      <dt>Most watched {label}</dt>
      <dd>
        {label === 'decade' ? (
          <span className="decade-value">{item.name.replace(/s$/i, '')}<span>s</span></span>
        ) : item.name}{' '}
        <small>
          · {item.count} {item.count === 1 ? 'film' : 'films'}
        </small>
      </dd>
    </>
  )
}

function Insights({ stats: t }: { stats: Stats }) {
  return (
    <section className="folio-block">
      <h2>Viewing patterns</h2>
      <div className="patterns">
        <div>
          <p className="folio-kicker">Most watched genres</p>
          {t.genres.length ? (
            <Genres genres={t.genres} />
          ) : (
            <p>Genre details will appear as your library grows.</p>
          )}
        </div>
        <dl>
          <MostWatched label="director" item={t.director} />
          <MostWatched label="actor" item={t.actor} />
          <MostWatched label="decade" item={t.decade} />
          <dt>Highest rated director</dt>
          <dd>
            {t.best ? (
              <>
                {t.best.name}{' '}
                <small>
                  · {t.best.average.toFixed(1)} across {t.best.rated} films
                </small>
              </>
            ) : (
              <small>Appears after three rated films by one director.</small>
            )}
          </dd>
        </dl>
      </div>
      <details className="method">
        <summary>How these figures work</summary>
        Films, genres, directors and actors count each title once. Ratings use the latest score for each of {
          t.rated
        }{' '}
        rated films. Watch time counts every diary entry, plus one viewing for films marked watched without a
        log.
        {t.unknown > 0 && ' Missing runtimes excluded: ' + t.unknown + '.'} Genres follow the numbered chart
        clockwise. A film can have several genres.
      </details>
    </section>
  )
}

export function Lines({ items }: { items: Line[] }) {
  return (
    <div>
      {items.map((line, i) => (
        <a key={i} className="credit-row" href={scoped('/films/' + line.id)}>
          <Poster
            film={{ tmdbId: line.id, title: line.title, releaseYear: line.year, posterUrl: line.image }}
          />
          <span>
            {line.title} <small>{line.year}</small>
          </span>
          {line.date && <time>{date(line.date, true)}</time>}
          {line.score != null && <b style={{ color: ratingInk(line.score) }}>{line.score.toFixed(1)}</b>}
        </a>
      ))}
    </div>
  )
}

function Favourites({ s }: { s: Settings }) {
  const [lead, ...rest] = s.films
  return (
    <>
      {lead && (
        <section className="folio-block">
          <h2>Favourite films</h2>
          <a href={scoped('/films/' + lead.id)} className="spotlight">
            {lead.backdrop && (
              <img
                alt=""
                src={lead.backdrop}
                onError={(e) => {
                  e.currentTarget.hidden = true
                }}
              />
            )}
            <Poster
              film={{
                tmdbId: lead.id,
                title: lead.name,
                releaseYear: lead.year ?? null,
                posterUrl: lead.image,
              }}
            />
            <div>
              <p className="folio-kicker">In the spotlight {lead.year && ' · ' + lead.year}</p>
              <h3>
                {lead.name} <Icon name="arrow" />
              </h3>
              {s.reason && <p>{s.reason}</p>}
            </div>
          </a>
          {rest.length > 0 && (
            <div className="supporting">
              {rest.map((p) => (
                <a key={p.id} href={scoped('/films/' + p.id)} className="film">
                  <Poster
                    film={{ tmdbId: p.id, title: p.name, releaseYear: p.year ?? null, posterUrl: p.image }}
                  />
                  <span className="film-title">{p.name}</span>
                  <small>{p.year}</small>
                </a>
              ))}
            </div>
          )}
        </section>
      )}
      <div className="artists">
        {(['directors', 'actors'] as const).map(
          (group) =>
            s[group].length > 0 && (
              <section key={group} className="folio-block">
                <h2>Favourite {group}</h2>
                <div>
                  {s[group].map((p) => (
                    <a key={p.id} href={scoped('/people/' + p.id + '?role=' + group)}>
                      <Face person={p} />
                      {p.name}
                    </a>
                  ))}
                </div>
              </section>
            ),
        )}
      </div>
    </>
  )
}

export function ProfileView({ data, preview = false }: { data: Profile; preview?: boolean }) {
  const { handle, settings: s, stats, owner, visible, activity, joined, photo } = data
  if (!s)
    return (
      <div className="catalogue-message">
        <h1>@{handle}</h1>
        <p>This profile is private.</p>
        <a href={scoped('/members')}>Find members</a>
      </div>
    )
  const share = s.share
  const displayHandle = inDemo ? 'Demo viewer' : '@' + handle
  const website = /^https:\/\/[^/]/i.test(s.website) ? s.website : ''
  return (
    <div className="folio">
      <Cover s={s} />
      <div className="by-member">
        <Avatar handle={handle} avatar={s.avatar} photo={photo} />
        <div className="profile-signature">
          <h1>{s.name || displayHandle}</h1>
          <p>
            {[
              s.name && !inDemo ? displayHandle : '',
              joined ? 'Member since ' + date(joined) : '',
              owner ? (inDemo ? 'Temporary profile' : visible ? 'Public profile' : 'Private profile') : '',
            ]
              .filter(Boolean)
              .join(' · ')}
          </p>
        </div>
        {owner && !preview && (
          <a className="folio-btn" href={scoped('/edit-profile')}>
            Edit profile
          </a>
        )}
      </div>
      <div className="biography">
        <div>
          {s.bio && <p>{s.bio}</p>}
          <div>
            {s.location && <span>{s.location}</span>}
            {website && (
              <a href={website} target="_blank" rel="noopener noreferrer nofollow ugc">
                {website.replace(/^https:\/\//i, '')} ↗
              </a>
            )}
          </div>
        </div>
        {s.quote && (
          <blockquote>
            {s.quote}
            {s.source && <cite>— {s.source}</cite>}
          </blockquote>
        )}
      </div>
      {stats && <Numbers stats={stats} />}
      {owner && !preview && <a className="full-insights" href={scoped('/analytics')}>View full analytics →</a>}
      {visible && !preview && (
        <div className="shared-links">
          {(['films', 'diary', 'watchlist'] as const).map(
            (section) =>
              share[section] && (
                <a key={section} href={scoped('/profile/' + handle + '?show=' + section)}>
                  {section === 'films' ? 'Films' : section === 'diary' ? 'Diary' : 'Watchlist'} →
                </a>
              ),
          )}
        </div>
      )}
      {owner && !preview && !s.films.length && (
        <section className="start-folio">
          <h2>Which film stays with you?</h2>
          <p>Give one favourite the spotlight and write a few words about it.</p>
          <a href={scoped('/edit-profile?tab=favourites')}>Choose a film →</a>
        </section>
      )}
      <Favourites s={s} />
      {stats && stats.films > 0 && <Insights stats={stats} />}
      {!!activity?.length && (
        <section className="folio-block">
          <h2>Recently watched</h2>
          <Lines items={activity} />
        </section>
      )}
    </div>
  )
}
