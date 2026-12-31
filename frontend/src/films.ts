import { scoped } from './scope'
export type Film = {
  tmdbId: number
  title: string
  releaseYear: number | null
  posterUrl: string | null
}
export type FilmPage = { items: Film[]; page: number; hasMore: boolean }
export type Metadata = {originalTitle:string|null; releaseDate:string|null; language:string|null; countries:string[]; genres:string[]; directors:string[]; actors:string[]; average:number|null; votes:number}
export type Details = Film & {
  metadata: Metadata
  backdropUrl: string | null
  runtimeMinutes: number | null
  genres: string[]
  synopsis: string | null
  credits: { name: string; role: string; personId?: number }[]
  related: Film[]
}

export function searchPath(title = '', page = 1) {
  if (!title.trim()) return '/films'
  const params = new URLSearchParams({ q: title.trim() })
  if (page > 1) params.set('page', String(page))
  return '/films?' + params
}

export function readRoute(url: URL) {
  const query = url.searchParams.get('q')?.trim() ?? ''
  const page = Number(url.searchParams.get('page'))
  const path = url.pathname.replace(/^\/demo\//, '/')
  const id = path.match(/^\/films\/([0-9]+)$/)?.[1]
  return {
    credits: path === '/credits', id, query,
    page: query && Number.isInteger(page) && page > 0 && page <= 500 ? page : 1,
  }
}

export function runtime(minutes: number | null) {
  if (!minutes || minutes < 1) return ''
  const hours = Math.floor(minutes / 60)
  return [hours && hours + 'h', minutes % 60 && minutes % 60 + 'm'].filter(Boolean).join(' ')
}

export class CatalogueError extends Error {
  constructor(readonly status: number) { super('Catalogue request failed') }
}

export async function lookup(route: ReturnType<typeof readRoute>, signal: AbortSignal): Promise<Details | FilmPage> {
  const { id, query, page } = route
  const params = new URLSearchParams({query, page: String(page)})
  const suffix = id ? '/' + id : query ? '?' + params : '/trending'
  const response = await fetch(scoped('/api/v1/films' + suffix), {
    signal: AbortSignal.any([signal, AbortSignal.timeout(4800)]),
    headers: { Accept: 'application/json' },
  })
  if (!response.ok) throw new CatalogueError(response.status)
  return response.json()
}
