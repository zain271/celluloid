import { it, expect } from 'vitest'
import { all, distribution, report, rank, type Movie, type Snapshot } from './analytics'

const film: Movie = {
  tmdbId: 1,
  title: 'A',
  posterUrl: null,
  releaseYear: 1929,
  runtimeMinutes: 100,
  metadata: null,
  score: 0,
  aspects: { acting: 8 },
  details: { format: 'IMAX', mood: 'Hopeful · Moved' },
}
const data: Snapshot = {
  films: [film, { ...film, tmdbId: 2, score: null, details: {} }],
  visits: [
    { tmdbId: 1, day: '2024-03-01', score: 8, aspects: { acting: 8 }, details: { format: 'IMAX + 3D' } },
    { tmdbId: 1, day: '2024-02-29', score: 0, aspects: { sound: 0 }, details: {} },
    { tmdbId: 1, day: '2023-01-01', score: null, aspects: null, details: {} },
  ],
}
it('counts every visit and one runtime for an undated-only film', () => {
  const r = report(data, all)
  expect(r.minutes).toBe(400)
  expect(r.stats.average).toBe(0)
  expect(r.films).toHaveLength(2)
  expect(r.decades[0].name).toBe('Before 1930')
  expect(r.feelings).toHaveLength(2)
  expect(r.formats.find((f) => f.name === 'IMAX')?.items).toHaveLength(1)
})
it('uses inclusive calendar dates, latest rating writes and independent aspect values', () => {
  const r = report(data, { from: '2024-02-29', to: '2024-03-01' })
  expect(r.films).toHaveLength(1)
  expect(r.films[0]).toMatchObject({ score: 0, aspects: { acting: 8, sound: 0 } })
  expect(r.activity.longest).toBe(2)
  expect(r.minutes).toBe(200)
  expect(r.feelings).toEqual([])
  expect(r.events[0].day).toBe('2024-02-29')
})
it('excludes unrated titles from eligibility and keeps genuine zeros', () => {
  expect(rank([{ name: 'a', items: [film, film, { ...film, score: null }] }], true)).toEqual([])
  expect(rank([{ name: 'b', items: [film, film, film] }], true)[0].avg).toBe(0)
})
it('keeps perfect tens separate and computes medians and ties', () => {
  const s = distribution([10, 0, 9.9, 8])
  expect(s.bins[20]).toEqual([10])
  expect(s.bins[19]).toEqual([9.9])
  expect(s.median).toBeCloseTo(8.95)
  expect(s.high).toBe('75%')
  expect(s.mode).toBe('—')
  expect(distribution([]).average).toBeNull()
  expect(distribution([8, 9, 8]).median).toBe(8)
})
