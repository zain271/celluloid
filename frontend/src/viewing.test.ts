import {describe, expect, it} from 'vitest'
import {day, prettyDate, readScore, scoreColour, scoreInk} from './viewing'

describe('private viewing', () => {
  it('preserves the local calendar day even at midnight and around leap day', () => {
    expect(day(0, new Date(2024,2,1,0,1))).toBe('2024-03-01')
    expect(day(-1, new Date(2024,2,1,0,1))).toBe('2024-02-29')
    expect(prettyDate('2024-02-29')).toBe('29 Feb 2024')
  })
  it('accepts zero, tenths and comma keyboards while preserving an unrated log', () => {
    expect(['','0','0.0','8.9','8,9','10.0'].map(readScore)).toEqual([null,0,0,8.9,8.9,10])
  })
  it('rejects invalid scores without rounding', () => {
    for (const value of ['8.99','10.1','-1','-0.1','9e0','nan','11']) expect(readScore(value)).toBeNaN()
  })
  it('reserves gold for 10 and keeps zero distinct from unrated', () => {
    expect(scoreColour(null)).not.toBe(scoreColour(0))
    expect(scoreColour(9.6)).toBe('rgb(61 233 136)')
    expect(scoreColour(9.9)).not.toBe(scoreColour(10))
    expect(scoreColour(10)).toBe('#ffda75')
  })
})

it('keeps all rating numerals readable on the lightest diary surface', () => {
  function luminance(rgb: number[]) {
    return rgb.map(value => ((value/255 + .055)/1.055)**2.4)
      .reduce((sum, linear, index) => sum + linear * [.2126,.7152,.0722][index], 0)
  }
  for (let i=0; i<=100; i++) {
    const ink = scoreInk(i/10)
    const rgb = ink.startsWith('#') ? [255,218,117] : ink.match(/[0-9]+/g)!.map(Number)
    expect((luminance(rgb) + .05)/(luminance([21,38,61]) + .05)).toBeGreaterThanOrEqual(4.5)
  }
  expect(scoreInk(8.3)).toBe(scoreColour(8.3))
  expect(scoreInk(10)).toBe('#ffda75')
})
