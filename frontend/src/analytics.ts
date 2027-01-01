import type { Film, Metadata } from './films'
import type { Scores } from './weights'
import { language } from './Library'

type Details = { mood?: string | null; format?: string | null; cut?: string | null }
export type Person = { id: number; name: string; image: string | null }
type Rating = { score: number | null; aspects: Scores | null }
export type Movie = Film &
  Rating & {
    runtimeMinutes: number | null
    metadata: (Metadata & { backdrop?: string | null; artists?: Person[] }) | null
    details: Details
  }
export type Visit = Rating & { tmdbId: number; day: string; details: Details }
export type Snapshot = { films: Movie[]; visits: Visit[] }
export type Event = Visit & { film: Movie }
export type Range = { from: string; to: string }
export const all: Range = { from: '', to: '' }
export const inside = (day: string, r: Range) => (!r.from || day >= r.from) && (!r.to || day <= r.to)
export const stamp = (day: string) => new Date(day + 'T12:00:00Z')
export const dateLabel = (day: string) =>
  stamp(day).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' })
export const time = (minutes: number) =>
  minutes ? Math.floor(minutes / 60) + 'h ' + (minutes % 60) + 'm' : '—'
export const mean = (values: number[]) =>
  values.length ? values.reduce((a, b) => a + b, 0) / values.length : null
export const scores = (films: Rating[]) => films.flatMap((f) => (f.score == null ? [] : [f.score]))
export const decimal = (value: number | null) => (value == null ? '—' : value.toFixed(1))
export function group<T>(items: T[], keys: (item: T) => string[]) {
  const map = new Map<string, T[]>()
  for (const item of items)
    for (const key of new Set(
      keys(item)
        .map((k) => k.trim())
        .filter(Boolean),
    )) {
      if (!map.has(key)) map.set(key, [])
      map.get(key)!.push(item)
    }
  return [...map]
    .map(([name, items]) => ({ name, items }))
    .sort((a, b) => b.items.length - a.items.length || a.name.localeCompare(b.name))
}
export type Bucket = { name: string; items: Movie[] }
export const rank = (buckets: Bucket[], best: boolean) => {
  const stats = buckets.map((b) => {
    const values = scores(b.items)
    return { ...b, avg: mean(values), n: values.length }
  })
  return best
    ? stats
        .filter((b) => b.n >= 3)
        .sort((a, b) => b.avg! - a.avg! || b.n - a.n || a.name.localeCompare(b.name))
    : stats
}
export function distribution(values: number[]) {
  const sorted = [...values].sort((a, b) => a - b)
  const mid = Math.floor(values.length / 2)
  const bins = Array.from({ length: 21 }, () => [] as number[])
  for (const value of sorted) bins[Math.floor(value * 2)].push(value)
  const counts = group(sorted, (v) => [String(v)])
  const modes = counts.filter((x) => x.items.length === counts[0]?.items.length)
  return {
    bins,
    average: mean(values),
    median: mean(sorted.slice(Math.max(0, mid - (values.length % 2 ? 0 : 1)), mid + 1)),
    mode: modes.length === 1 ? modes[0].name : '—',
    perfect: values.filter((x) => x === 10).length,
    high: values.length ? Math.round((100 * values.filter((x) => x >= 8).length) / values.length) + '%' : '—',
  }
}
export function activity(events: Event[]) {
  const days = group(events, (e) => [e.day])
  const dates = days.map((d) => d.name).sort()
  let run = 0,
    longest = 0,
    prev = 0
  for (const day of dates) {
    const now = stamp(day).getTime()
    run = prev && now - prev === 86400000 ? run + 1 : 1
    longest = Math.max(run, longest)
    prev = now
  }
  return {
    days,
    longest,
    dates,
    months: group(events, (e) => [e.day.slice(0, 7)]),
    weekday: group(events, (e) => [
      stamp(e.day).toLocaleDateString('en', { weekday: 'long', timeZone: 'UTC' }),
    ])[0]?.name,
  }
}
export const lengths = ['Under 60', '60–89', '90–119', '120–149', '150–179', '180+']
export function report(data: Snapshot, range: Range) {
  const dated = !!(range.from || range.to)
  const latest = new Map<number, Rating>()
  const counts = new Map<number, number>()
  // The API returns visits in rating-write order, independent of the calendar.
  const selected = data.visits.filter((v) => inside(v.day, range))
  for (const v of selected) {
    const old = latest.get(v.tmdbId)
    latest.set(v.tmdbId, { score: v.score ?? old?.score ?? null, aspects: { ...old?.aspects, ...v.aspects } })
    counts.set(v.tmdbId, (counts.get(v.tmdbId) ?? 0) + 1)
  }
  const films = dated
    ? data.films.filter((f) => latest.has(f.tmdbId)).map((f) => ({ ...f, ...latest.get(f.tmdbId)! }))
    : data.films
  const ids = new Map(films.map((f) => [f.tmdbId, f]))
  const events = selected
    .map((v) => ({ ...v, film: ids.get(v.tmdbId)! }))
    .filter((e) => e.film)
    .sort((a, b) => a.day.localeCompare(b.day))
  const minutes = films.reduce((sum, f) => sum + (f.runtimeMinutes ?? 0) * (counts.get(f.tmdbId) ?? 1), 0)
  const missing = films.filter((f) => !f.runtimeMinutes).length
  const genres = group(films, (f) => f.metadata?.genres ?? [])
  const directors = group(films, (f) => f.metadata?.directors ?? [])
  const actors = group(films, (f) => f.metadata?.actors ?? [])
  const countries = group(films, (f) => f.metadata?.countries ?? [])
  const languages = group(films, (f) => [language(f.metadata?.language)])
  const decades = group(films, (f) =>
    !f.releaseYear ? [] : [f.releaseYear < 1930 ? 'Before 1930' : Math.floor(f.releaseYear / 10) * 10 + 's'],
  )
  const runtime = group(films, (f) =>
    f.runtimeMinutes
      ? [lengths[[60, 90, 120, 150, 180, Infinity].findIndex((n) => f.runtimeMinutes! < n)]]
      : [],
  ).sort((a, b) => lengths.indexOf(a.name) - lengths.indexOf(b.name))
  const rated = films
    .filter((f) => f.score != null)
    .sort((a, b) => b.score! - a.score! || a.title.localeCompare(b.title))
  const byLength = films.filter((f) => f.runtimeMinutes).sort((a, b) => a.runtimeMinutes! - b.runtimeMinutes!)
  const repeats = films
    .filter((f) => (counts.get(f.tmdbId) ?? 0) > 1)
    .sort((a, b) => counts.get(b.tmdbId)! - counts.get(a.tmdbId)!)
  const annotations = events.map((e) => ({ film: e.film, details: e.details }))
  if (!dated) for (const film of films) annotations.push({ film, details: film.details })
  // Each label counts a film once, even if it appears on both a rating and a viewing.
  function tags(key: keyof Details, separator: string) {
    return group(annotations, (a) => a.details[key]?.split(separator) ?? [])
      .map((b) => ({
        name: b.name,
        items: [...new Set(b.items.map((i) => i.film))],
      }))
      .sort((a, b) => b.items.length - a.items.length || a.name.localeCompare(b.name))
  }
  return {
    films,
    events,
    genres,
    directors,
    actors,
    countries,
    languages,
    decades,
    runtime,
    minutes,
    missing,
    counts,
    rated,
    byLength,
    repeats,
    activity: activity(events),
    stats: distribution(scores(rated)),
    feelings: tags('mood', ' · '),
    formats: tags('format', ' + '),
    cuts: tags('cut', '\n'),
  }
}
export type Report = ReturnType<typeof report>
