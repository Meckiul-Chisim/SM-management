// A short "before you post" checklist on each post, so nothing is forgotten when the person
// posts by hand. Steps are plain notes the person ticks off; Creators Space checks nothing for them.

export const CHECKLIST_LIMITS = { items: 20, text: 120 }

// Suggested steps, offered with one click in the post form. YouTube adds its own extras.
const COMMON_STEPS = [
  'Read the text one last time',
  'Check links and @mentions',
  'Media is attached and checked',
  'Date and time confirmed',
]
// What YouTube Studio's "Initial check" step looks for. YouTube runs it after upload; checking
// first avoids a restricted video.
export const INITIAL_CHECK_STEPS = [
  'Copyright check: music, clips and footage are mine or cleared',
  'Community Guidelines check: nothing likely to limit the video',
]
const YOUTUBE_STEPS = [
  'Title and description are final',
  'Tags and category are set',
  'Chapters are added',
  'Playlist and audience are chosen',
  'Disclosures answered: paid promotion and altered content',
  ...INITIAL_CHECK_STEPS,
]

export const suggestedSteps = (platform) => (platform === 'YouTube' ? [...YOUTUBE_STEPS, ...COMMON_STEPS] : COMMON_STEPS)

// Cleans a list of { text, done }: drops empty steps, trims and cuts text, caps the count.
// Anything that is not a list (damaged saved data) becomes an empty checklist.
export function cleanChecklist(input) {
  if (!Array.isArray(input)) return []
  return input
    .filter((item) => item && typeof item === 'object' && typeof item.text === 'string' && item.text.trim())
    .slice(0, CHECKLIST_LIMITS.items)
    .map((item) => ({ text: item.text.trim().slice(0, CHECKLIST_LIMITS.text), done: item.done === true }))
}

// Names the first problem in a checklist the person is editing, or '' when it is fine.
export function checklistProblem(input) {
  if (!Array.isArray(input)) return ''
  const steps = input.filter((item) => item && typeof item.text === 'string' && item.text.trim())
  if (steps.length > CHECKLIST_LIMITS.items) return `Use at most ${CHECKLIST_LIMITS.items} steps.`
  if (steps.some((item) => item.text.trim().length > CHECKLIST_LIMITS.text)) return `Keep each step under ${CHECKLIST_LIMITS.text} characters.`
  return ''
}

export function checklistProgress(checklist) {
  const steps = Array.isArray(checklist) ? checklist : []
  return { done: steps.filter((step) => step.done).length, total: steps.length }
}
