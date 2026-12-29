import { expect, it } from 'vitest'
import { aspects, weighted, perfect, sameParts } from './weights'

it('normalizes only entered scores, with tenths and zero distinct from skipped', () => {
  expect(aspects.map(x=>x[2])).toEqual([25,20,15,15,15,10])
  expect(weighted({})).toBeNull()
  expect(weighted({impact:9,story:8})).toBe(8.6)
  expect(weighted({impact:9,story:0})).toBe(5)
  expect(weighted({sound:0})).toBe(0)
  expect(weighted({impact:9,direction:8.5,cinematography:10,sound:9.5})).toBe(9.2)
  expect(sameParts({sound:0},{})).toBe(false)
})
it('rounds ties up once and reserves gold for exact tens', () => {
  expect(weighted({acting:9,direction:9.1})).toBe(9.1)
  const parts = {impact:10,story:10,direction:10,cinematography:10,acting:10,sound:9.9}
  expect(weighted(parts)).toBe(10)
  expect(perfect(weighted(parts),parts)).toBe(false)
  expect(perfect(10,{sound:10})).toBe(true)
})
