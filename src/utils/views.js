// Views typed in by hand on a post. TSOMA never reads views from a platform.

export const MAX_VIEWS = 2_000_000_000

// A whole number from a number or numeric text ("12,400" is fine), or null when empty or invalid.
export function readViews(value) {
  if (value === null || value === undefined) return null
  const text = typeof value === 'number' ? '' : String(value).replace(/[,\s]/g, '')
  if (typeof value !== 'number' && text === '') return null
  const number = typeof value === 'number' ? value : Number(text)
  return Number.isInteger(number) && number >= 0 && number <= MAX_VIEWS ? number : null
}

// True when something was typed but it is not a usable count.
export const viewsProblem = (value) => String(value ?? '').trim() !== '' && readViews(value) === null
