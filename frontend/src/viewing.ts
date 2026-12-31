import type { Scores, RatingInput } from './weights'
import type { Film } from './films'
import { request, write } from './accountApi'

export const prompts = ['mood', 'note', 'format', 'cut'] as const
export type Prompt = typeof prompts[number]
type Details = Record<Prompt, string | null> & { tmdbId: number; watchedOn: string }
export type Draft = Details & RatingInput
export type Entry = Omit<Details,'tmdbId'> & {viewingNumber:number; score: number | null; aspects: Scores | null; breakdownKey: string | null; id: string; film: Film; visibility: 'PRIVATE'; createdAt: string}
type Page = {items: Entry[]; hasMore: boolean; page: number}

export function listEntries(handle: string, page: number, id?: number, signal?: AbortSignal) {
  const params = new URLSearchParams({page: String(page), size: '18'})
  if (id) params.set('tmdbId', String(id))
  return request<Page>('viewings?' + params, {signal: signal ? AbortSignal.any([signal,AbortSignal.timeout(12000)]) :
    AbortSignal.timeout(12000), headers:{'X-Expected-Handle':handle}})
}

export function saveEntry(handle: string, draft: Draft, key: string) {
  return write<Entry>('viewings', 'POST', draft, {'Idempotency-Key': key, 'X-Expected-Handle': handle})
}

export function day(offset = 0, now = new Date()) {
  const when = new Date(now.getFullYear(), now.getMonth(), now.getDate() + offset, 12)
  return [when.getFullYear(), String(when.getMonth() + 1).padStart(2, '0'), String(when.getDate()).padStart(2, '0')].join('-')
}

export function prettyDate(date: string, part: 'month'|'full' = 'full') {
  return new Date(date + 'T12:00:00Z').toLocaleDateString('en-GB', {
    timeZone: 'UTC', day: part === 'full' ? 'numeric' : undefined, month: part === 'full' ? 'short' : 'long', year:'numeric',
  })
}

// Blank means unrated. Invalid input must never silently become an unrated save.
export function readScore(raw: string) {
  if (!raw.trim()) return null
  const normal = raw.trim().replace(',', '.')
  return /^(?:[0-9](?:[.][0-9])?|10(?:[.]0)?|[.][0-9])$/.test(normal) ? Number(normal) : NaN
}

const stops: [number, number[]][] = [
  [0,[103,23,51]], [1,[129,29,62]], [3,[173,55,66]], [5,[250,148,68]],
  [7,[231,216,88]], [8.5,[153,220,118]], [9.6,[61,233,136]],
]
// Dark reds work on the scale but need lighter tints for small text on midnight blue.
const textStops: typeof stops = [
  [0,[248,128,155]], [1,[255,131,147]], [3,[255,133,116]], ...stops.slice(3),
]
export const scoreInk = (score: number | null) => scoreColour(score, textStops)
export function scoreColour(score: number | null, palette = stops) {
  if (score === null || !Number.isFinite(score)) return '#b8c7de'
  if (score === 10) return '#ffda75'
  for (let i = 1; i < palette.length; i++) {
    const [end, target] = palette[i]
    if (score <= end) {
      const [start, source] = palette[i - 1]
      return 'rgb(' + target.map((value, j) => Math.round(source[j] + (value - source[j]) *
        (score - start) / (end - start))).join(' ') + ')'
    }
  }
  return 'rgb(61 233 136)'
}

// Store only presentation choices on this browser. Never persist entries or credentials.
export function preference(handle: string, name: string, fallback: string) {
  try { return localStorage.getItem('celluloid:' + handle + ':' + name) ?? fallback }
  catch { return fallback }
}
export function remember(handle: string, name: string, value: string) {
  try { localStorage.setItem('celluloid:' + handle + ':' + name, value) }
  catch { /* The current view remains usable when device storage is disabled. */ }
}

export function getEntry(handle: string, id: string, signal?: AbortSignal) {
  return request<Entry>('viewings/' + encodeURIComponent(id), {
    headers: {'X-Expected-Handle': handle},
    signal: signal ? AbortSignal.any([signal, AbortSignal.timeout(12000)]) : AbortSignal.timeout(12000),
  })
}

export function updateEntry(handle: string, entry: Entry, changes: Partial<Omit<Details, 'tmdbId'>> & Partial<RatingInput>) {
  return write<Entry>('viewings/' + entry.id, 'PATCH', changes, {
    'X-Expected-Handle': handle,
    'X-Previous-Score-Tenths': entry.breakdownKey ?? (entry.score === null ? 'unrated' : String(Math.round(entry.score * 10))),
  })
}

export function deleteEntry(handle:string, id:string) {
  return write<void>('viewings/'+id,'DELETE',undefined,{'X-Expected-Handle':handle})
}
