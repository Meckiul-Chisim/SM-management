// Number formatting for the members leaderboard.

const COMPACT = new Intl.NumberFormat('en', { notation: 'compact', maximumFractionDigits: 1 })
const FULL = new Intl.NumberFormat('en')

export const compactNumber = (value) => (value === null || value === undefined ? '—' : COMPACT.format(value))
export const fullNumber = (value) => (value === null || value === undefined ? '—' : FULL.format(value))
