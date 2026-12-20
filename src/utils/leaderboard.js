// Pure helpers for the creator leaderboard page: sorting, filtering and number formatting.

export const SORTS = {
  audience: { label: 'Subscribers / followers', value: (creator) => creator.audience },
  views: { label: 'Total views', value: (creator) => creator.views },
  growth: { label: 'Growth (last 30 days)', value: (creator) => creator.growth?.audience ?? null },
}

// Highest first. Creators without a number for the chosen sort go to the bottom, in a stable order.
export function rankCreators(creators, { platform = 'all', sort = 'audience' } = {}) {
  const read = (SORTS[sort] || SORTS.audience).value
  return creators
    .filter((creator) => platform === 'all' || creator.platform === platform)
    .map((creator, index) => ({ creator, index, value: read(creator) }))
    .sort((a, b) => {
      if (a.value === null && b.value === null) return a.index - b.index
      if (a.value === null) return 1
      if (b.value === null) return -1
      return b.value - a.value || a.index - b.index
    })
    .map((entry) => entry.creator)
}

const COMPACT = new Intl.NumberFormat('en', { notation: 'compact', maximumFractionDigits: 1 })
const FULL = new Intl.NumberFormat('en')

export const compactNumber = (value) => (value === null || value === undefined ? '—' : COMPACT.format(value))
export const fullNumber = (value) => (value === null || value === undefined ? '—' : FULL.format(value))

export function signedNumber(value) {
  if (value === null || value === undefined) return '—'
  return `${value > 0 ? '+' : value < 0 ? '−' : ''}${COMPACT.format(Math.abs(value))}`
}

export const audienceLabel = (platform) => (platform === 'youtube' ? 'subscribers' : 'followers')
