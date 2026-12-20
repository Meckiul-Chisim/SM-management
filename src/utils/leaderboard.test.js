import { describe, expect, it } from 'vitest'
import { audienceLabel, compactNumber, rankCreators, signedNumber } from './leaderboard.js'

const make = (id, platform, audience, views, growth = null) => ({ id, platform, audience, views, growth })

describe('leaderboard helpers', () => {
  const list = [make('a', 'youtube', 100, 900, { audience: 5 }), make('b', 'instagram', 300, null, { audience: -2 }), make('c', 'youtube', null, 100), make('d', 'youtube', 200, 50)]

  it('ranks by the chosen number, highest first, with missing numbers last', () => {
    expect(rankCreators(list).map((c) => c.id)).toEqual(['b', 'd', 'a', 'c'])
    expect(rankCreators(list, { sort: 'views' }).map((c) => c.id)).toEqual(['a', 'c', 'd', 'b'])
    expect(rankCreators(list, { sort: 'growth' }).map((c) => c.id)).toEqual(['a', 'b', 'c', 'd'])
  })
  it('filters by platform', () => {
    expect(rankCreators(list, { platform: 'instagram' }).map((c) => c.id)).toEqual(['b'])
  })
  it('formats numbers', () => {
    expect(compactNumber(1234567)).toBe('1.2M')
    expect(compactNumber(null)).toBe('—')
    expect(signedNumber(1500)).toBe('+1.5K')
    expect(signedNumber(-20)).toBe('−20')
    expect(audienceLabel('youtube')).toBe('subscribers')
    expect(audienceLabel('instagram')).toBe('followers')
  })
})
