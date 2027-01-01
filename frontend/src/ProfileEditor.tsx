import { useEffect, useRef, useState } from 'react'
import { request, write, AccountError } from './accountApi'
import { scoped, inDemo } from './scope'
import {
  Avatar,
  Face,
  ProfileView,
  type Profile,
  type Settings,
  type PickItem,
  type Group,
  type Sharing,
} from './ProfileView'
import type { FilmPage } from './films'

function Picker({
  group,
  add,
  existing,
}: {
  group: Group | 'cover'
  add: (item: PickItem) => void
  existing: PickItem[]
}) {
  const [q, setQ] = useState(''),
    [items, setItems] = useState<PickItem[]>([]),
    [message, tell] = useState('')
  const [busy, setBusy] = useState(false)
  const film = group === 'cover' || group === 'films'
  const label = film ? 'film' : group === 'actors' ? 'actor' : 'director'
  useEffect(() => {
    setItems([])
    tell('')
    if (!q.trim()) return
    let live = true
    const id = setTimeout(async () => {
      tell('Searching…')
      try {
        const query = encodeURIComponent(q.trim())
        const results = film
          ? (await request<FilmPage>('films?query=' + query)).items.map((f) => ({
              id: f.tmdbId,
              name: f.title,
              image: f.posterUrl,
              year: f.releaseYear,
            }))
          : await request<PickItem[]>('people?query=' + query)
        if (live) {
          setItems(results)
          tell(results.length ? '' : 'No matches. Try another name.')
        }
      } catch {
        if (live) tell('Search unavailable. Please try again.')
      }
    }, 320)
    return () => {
      live = false
      clearTimeout(id)
    }
  }, [q, film])
  async function select(id: number) {
    setBusy(true)
    try {
      const pick = await request<PickItem>('people/pick/' + (film ? 'film' : group) + '/' + id)
      if (group === 'cover' && !pick.backdrop) {
        tell('No backdrop for this film. Choose another.')
        return
      }
      add(pick)
      setQ('')
    } catch (e) {
      tell(
        e instanceof AccountError && e.status === 400
          ? 'No ' + (group === 'actors' ? 'acting' : 'directing') + ' credits found for this person.'
          : 'Unable to load this selection. Try again.',
      )
    } finally {
      setBusy(false)
    }
  }
  return (
    <div className="folio-search">
      <input
        type="search"
        value={q}
        disabled={busy}
        maxLength={100}
        aria-label={'Find ' + group}
        placeholder={'Search for ' + (label === 'actor' ? 'an ' : 'a ') + label + '…'}
        onChange={(e) => setQ(e.target.value)}
      />
      {message && <p role="status">{message}</p>}
      {!!items.length && (
        <div>
          {items.map((p) => {
            const already = existing.some((i) => i.id === p.id)
            return (
              <button type="button" key={p.id} disabled={busy || already} onClick={() => select(p.id)}>
                <Face person={p} />
                <span>
                  {p.name} <small>{p.year ?? ('department' in p ? String(p.department ?? '') : '')}</small>
                </span>
                <b>{already ? 'Selected' : '+'}</b>
              </button>
            )
          })}
        </div>
      )}
    </div>
  )
}

function Crop({
  image,
  apply,
  close,
}: {
  image: HTMLImageElement
  apply: (url: string) => void
  close: () => void
}) {
  const ref = useRef<HTMLCanvasElement>(null),
    dlg = useRef<HTMLDialogElement>(null)
  const [zoom, z] = useState(1),
    [x, dx] = useState(50),
    [y, dy] = useState(50)
  useEffect(() => {
    const el = dlg.current!
    el.showModal()
    return () => el.close()
  }, [])
  useEffect(() => {
    const w = image.naturalWidth,
      h = image.naturalHeight,
      size = Math.min(w, h) / zoom
    const ctx = ref.current!.getContext('2d')!
    ctx.fillStyle = '#142339'
    ctx.fillRect(0, 0, 384, 384)
    ctx.drawImage(image, ((w - size) * x) / 100, ((h - size) * y) / 100, size, size, 0, 0, 384, 384)
  }, [image, x, y, zoom])
  return (
    <dialog className="portrait-crop" ref={dlg} onCancel={close} aria-label="Crop photo">
      <h2>Crop photo</h2>
      <canvas width="384" height="384" ref={ref} />
      <label>
        Zoom
        <input type="range" min="1" max="4" step=".05" value={zoom} onChange={(e) => z(+e.target.value)} />
      </label>
      <label>
        Horizontal
        <input type="range" value={x} onChange={(e) => dx(+e.target.value)} />
      </label>
      <label>
        Vertical
        <input type="range" value={y} onChange={(e) => dy(+e.target.value)} />
      </label>
      <div>
        <button type="button" onClick={close}>
          Cancel
        </button>
        <button
          type="button"
          className="folio-btn primary-save"
          onClick={() => apply(ref.current!.toDataURL('image/jpeg', 0.85))}
        >
          Use photo
        </button>
      </div>
    </dialog>
  )
}

const controls: Record<keyof Sharing, [string, string]> = {
  stats: ['Viewing patterns', 'Counts, estimated time, average rating, genres, directors and actors.'],
  activity: ['Recent activity', 'Your last four diary entries, including dates and scores.'],
  films: ['My Films', 'All watched films and their latest ratings.'],
  diary: [
    'Diary',
    'All viewing dates, films and scores. Notes, feelings, cuts and formats always stay private.',
  ],
  watchlist: ['Watchlist', 'Only the titles you have saved for later.'],
}
const tabs = ['Identity', 'Artwork', 'Favourites', 'Privacy']
export function ProfileEditor({ data }: { data: Profile }) {
  const [tab, choose] = useState(
    new URLSearchParams(location.search).get('tab') === 'favourites' ? 'Favourites' : 'Identity',
  )
  const [s, set] = useState(data.settings!)
  const [handle, rename] = useState(data.handle),
    [visible, publish] = useState(data.visible)
  const [error, report] = useState(''),
    [busy, wait] = useState(false),
    [photo, picture] = useState(data.photo)
  const [crop, setCrop] = useState<HTMLImageElement>(),
    [full, preview] = useState(false)
  const [visitor, asVisitor] = useState(false)
  const locked = data.nextRename && new Date(data.nextRename) > new Date()
  const patch = (change: Partial<Settings>) => set((current) => ({ ...current, ...change }))
  const different = handle !== data.handle
  const dirty =
    different ||
    visible !== data.visible ||
    photo !== data.photo ||
    JSON.stringify(data.settings) !== JSON.stringify(s)
  const saved = useRef(false)
  useEffect(() => {
    if (!dirty) return
    const leave = (e: BeforeUnloadEvent) => {
      if (!saved.current && !inDemo) e.preventDefault()
    }
    const link = (e: MouseEvent) => {
      if (
        (e.target as Element).closest('a,.signout,.demo-strip button') &&
        !e.ctrlKey &&
        !e.metaKey &&
        !window.confirm('Discard your unsaved profile changes?')
      ) {
        e.preventDefault()
        e.stopPropagation()
      }
    }
    window.addEventListener('beforeunload', leave)
    document.addEventListener('click', link, true)
    return () => {
      window.removeEventListener('beforeunload', leave)
      document.removeEventListener('click', link, true)
    }
  }, [dirty])
  async function save() {
    report('')
    if (!/^[a-z0-9_]{3,24}$/.test(handle)) {
      choose('Identity')
      report('Choose a username with 3–24 letters, numbers or underscores.')
      return
    }
    if (
      different &&
      !window.confirm(
        'Change to @' + handle + '? You’ll need to sign in again. Your previous username will be reserved.',
      )
    )
      return
    wait(true)
    try {
      await write(
        'profiles',
        'PUT',
        { handle, settings: s, revision: data.revision, visible, photo },
        { 'X-Expected-Handle': data.handle },
      )
      saved.current = true
      location.replace(scoped(different ? '/' : '/profile'))
    } catch (e) {
      report(
        e instanceof AccountError
          ? e.status === 401
            ? 'Your session expired. Sign in again.'
            : e.status === 503
              ? 'Couldn’t verify a favourite. Try saving again shortly.'
              : e.message
          : 'Unable to save. Please try again.',
      )
      wait(false)
    }
  }
  async function upload(file?: File) {
    if (!file) return
    report('')
    if (file.size > 5242880 || !['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      report('Choose a JPEG, PNG or WebP up to 5 MB.')
      return
    }
    const img = new Image(),
      url = URL.createObjectURL(file)
    try {
      img.src = url
      await img.decode()
      if (img.naturalHeight * img.naturalWidth > 32000000) throw Error()
      setCrop(img)
    } catch {
      report('Choose a readable photo under 32 megapixels.')
    } finally {
      URL.revokeObjectURL(url)
    }
  }
  function field(
    key: 'name' | 'bio' | 'website' | 'location' | 'quote' | 'source' | 'reason',
    title: string,
    max: number,
    multiline = false,
    placeholder = '',
  ) {
    return (
      <label>
        {title}
        {multiline ? (
          <>
            <textarea
              maxLength={max}
              value={s[key]}
              onChange={(e) => patch({ [key]: e.target.value })}
              rows={3}
            />
            <small>
              {s[key].length} / {max}
            </small>
          </>
        ) : (
          <input
            placeholder={placeholder}
            value={s[key]}
            maxLength={max}
            onChange={(e) => patch({ [key]: e.target.value })}
          />
        )}
      </label>
    )
  }
  function group(key: Group) {
    const list = s[key]
    function change(items: PickItem[]) {
      patch({ [key]: items, ...(key === 'films' && list[0]?.id !== items[0]?.id ? { reason: '' } : {}) })
    }
    function move(i: number, n: number) {
      const copy = [...list]
      ;[copy[i], copy[n]] = [copy[n], copy[i]]
      change(copy)
    }
    return (
      <section className="edit-group" key={key}>
        <h3>
          Favourite {key} <small>{list.length} / 6</small>
        </h3>
        {key === 'films' && <p>The first film takes the spotlight. Changing it clears its caption.</p>}
        {list.map((p, i) => (
          <div className="sort-pick" key={p.id}>
            <Face person={p} />
            <span>
              {i === 0 && key === 'films' && <small>Spotlight</small>}
              {p.name} {p.year}
            </span>
            <button
              type="button"
              aria-label={'Move ' + p.name + ' up'}
              disabled={!i}
              onClick={() => move(i, i - 1)}
            >
              ↑
            </button>
            <button
              type="button"
              aria-label={'Move ' + p.name + ' down'}
              disabled={i === list.length - 1}
              onClick={() => move(i, i + 1)}
            >
              ↓
            </button>
            <button
              type="button"
              aria-label={'Remove ' + p.name}
              onClick={() => change(list.filter((item) => item.id !== p.id))}
            >
              ×
            </button>
          </div>
        ))}
        {list.length < 6 && <Picker group={key} add={(item) => change([...list, item])} existing={list} />}
        {key === 'films' && list.length > 0 && field('reason', 'Why this film?', 280, true)}
      </section>
    )
  }
  const draft = { ...data, handle, visible, photo, settings: s }
  const view = visitor
    ? {
        ...draft,
        owner: false,
        settings: visible ? s : undefined,
        stats: visible && s.share.stats ? data.stats : undefined,
        activity: visible && s.share.activity ? data.activity : undefined,
      }
    : draft
  return (
    <div className="profile-editor">
      <div className="edit-head">
        <h1>Edit profile</h1>
        <button type="button" className="folio-btn" onClick={() => preview(!full)}>
          {full ? 'Back to editing' : 'Preview profile'}
        </button>
      </div>
      {full ? (
        <>
          <div className="folio-tabs">
            <button aria-pressed={!visitor} onClick={() => asVisitor(false)}>
              My view
            </button>
            {!inDemo && (
              <button aria-pressed={visitor} onClick={() => asVisitor(true)}>
                As a visitor
              </button>
            )}
          </div>
          <div inert>
            <ProfileView data={view} preview />
          </div>
        </>
      ) : (
        <div className="edit-grid">
          <fieldset disabled={busy}>
            <div className="folio-tabs">
              {tabs
                .filter((t) => !inDemo || t !== 'Privacy')
                .map((t) => (
                  <button type="button" key={t} aria-pressed={tab === t} onClick={() => choose(t)}>
                    {t}
                  </button>
                ))}
            </div>
            {tab === 'Identity' && (
              <div className="edit-fields">
                {field('name', 'Display name', 50, false, inDemo ? 'Demo viewer' : handle)}
                {!inDemo && (
                  <label>
                    Username
                    <input
                      maxLength={24}
                      value={handle}
                      disabled={!!locked}
                      onChange={(e) => rename(e.target.value.toLowerCase())}
                    />
                    <small>
                      {locked
                        ? 'Available again ' + new Date(data.nextRename!).toLocaleDateString()
                        : 'Change once every 30 days. Changing your username signs you out.'}
                    </small>
                  </label>
                )}
                {field('bio', 'Bio', 300, true)}
                {field('location', 'Location (optional)', 80)}
                {field('website', 'Website (optional)', 240, false, 'https://…')}
                {field('quote', 'Favourite quote', 200, true)}
                {field('source', 'Quote source', 100, false, 'Film, year or speaker')}
              </div>
            )}
            {tab === 'Artwork' && (
              <div className="edit-fields">
                <h3>Profile picture</h3>
                <div className="avatar-options">
                  {['initial', 'dusk', 'moon', 'frame'].map((kind) => (
                    <button
                      type="button"
                      key={kind}
                      aria-label={'Use ' + kind + ' avatar'}
                      aria-pressed={kind === s.avatar}
                      onClick={() => {
                        patch({ avatar: kind })
                        picture(null)
                      }}
                    >
                      <Avatar avatar={kind} handle={handle} />
                    </button>
                  ))}
                </div>
                <label>
                  Upload a photo
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    onChange={(e) => {
                      void upload(e.target.files?.[0])
                      e.target.value = ''
                    }}
                  />
                  <small>JPEG, PNG or WebP · up to 5 MB</small>
                </label>
                {photo && (
                  <button
                    type="button"
                    onClick={() => {
                      patch({ avatar: 'initial' })
                      picture(null)
                    }}
                  >
                    Remove photo
                  </button>
                )}
                <h3>Profile backdrop</h3>
                {s.cover && (
                  <>
                    <div className="sort-pick">
                      <span>{s.cover.name}</span>
                      <button type="button" onClick={() => patch({ cover: null, focus: 50 })}>
                        Remove
                      </button>
                    </div>
                    <label>
                      Vertical position
                      <input type="range" value={s.focus} onChange={(e) => patch({ focus: +e.target.value })} />
                    </label>
                  </>
                )}
                <Picker
                  group="cover"
                  existing={s.cover ? [s.cover] : []}
                  add={(item) => patch({ cover: item, focus: 50 })}
                />
              </div>
            )}
            {tab === 'Favourites' && (['films', 'directors', 'actors'] as Group[]).map(group)}
            {tab === 'Privacy' && (
              <div className="edit-fields">
                <label className="share-choice">
                  <input type="checkbox" checked={visible} onChange={(e) => publish(e.target.checked)} />
                  <span>
                    Public profile
                    <small>
                      Members can see your identity, photo, backdrop, quote and favourites. Private profiles
                      show only your username in search.
                    </small>
                  </span>
                </label>
                <h3>Also share</h3>
                {(Object.keys(controls) as (keyof Sharing)[]).map((k) => (
                  <label key={k} className="share-choice">
                    <input
                      type="checkbox"
                      checked={s.share[k]}
                      disabled={!visible}
                      onChange={(e) => patch({ share: { ...s.share, [k]: e.target.checked } })}
                    />
                    <span>
                      {controls[k][0]}
                      <small>{controls[k][1]}</small>
                    </span>
                  </label>
                ))}
              </div>
            )}
          </fieldset>
          <aside>
            <p className="folio-kicker">Live preview</p>
            <div inert>
              <ProfileView data={draft} preview />
            </div>
          </aside>
        </div>
      )}
      <div className="edit-save">
        {error && <p role="alert">{error}</p>}
        <a href={scoped('/profile')}>Cancel</a>
        <button type="button" className="folio-btn primary-save" disabled={busy || !dirty} onClick={save}>
          {busy ? 'Saving…' : 'Save changes'}
        </button>
      </div>
      {crop && (
        <Crop
          image={crop}
          close={() => setCrop(undefined)}
          apply={(url) => {
            setCrop(undefined)
            picture(url)
            patch({ avatar: 'photo' })
          }}
        />
      )}
    </div>
  )
}
