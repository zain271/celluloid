import { describe, expect, it } from 'vitest'
import { readRoute, runtime, searchPath } from './films'

describe('catalogue navigation and metadata', () => {
  it('retains punctuation, spaces, accents and page on a round trip', () => {
    const title = 'Rock & Roll + ½?'
    const path = searchPath('  ' + title + '  ', 2)
    const route = readRoute(new URL(path, 'https://example.test'))
    expect(route.query).toBe(title)
    expect(route.page).toBe(2)
  })

  it('resolves a release by ID even for two identical titles', () => {
    const route = readRoute(new URL('https://example.test/films/70002?q=Last+Light&page=3'))
    expect(route.id).toBe('70002')
    expect(searchPath(route.query, route.page)).toBe('/films?q=Last+Light&page=3')
  })

  it('sends blank input back to the catalogue and normalizes bad pages', () => {
    expect(searchPath('   ')).toBe('/films')
    expect(readRoute(new URL('https://example.test/films?q=test&page=-1')).page).toBe(1)
  })

  it('omits missing runtime and formats hours and minutes', () => {
    expect([null, 0, 38, 60, 98].map(runtime)).toEqual(['', '', '38m', '1h', '1h 38m'])
  })
})
