// The approval step on a team post: submit, approve, request changes.
// A post's "approval" is { state, by, at, note }, where state is pending, approved or
// changes_requested. No approval at all means "not submitted". The database enforces who may
// approve (approvers and the owner); these helpers decide what the buttons offer.

export const APPROVAL_STATES = ['pending', 'approved', 'changes_requested']
export const APPROVER_ROLES = ['owner', 'approver']
const WRITER_ROLES = ['owner', 'approver', 'editor']
export const NOTE_MAX = 300

export const APPROVAL_LABELS = {
  none: 'Not submitted',
  pending: 'Waiting for approval',
  approved: 'Approved',
  changes_requested: 'Changes requested',
}

export const approvalState = (post) => (APPROVAL_STATES.includes(post?.approval?.state) ? post.approval.state : 'none')

// Keeps a stored approval tidy when a workspace is loaded. Returns null when there is none.
export function cleanApproval(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value) || !APPROVAL_STATES.includes(value.state)) return null
  const text = (item, max) => (typeof item === 'string' ? item.trim().slice(0, max) : '')
  const at = text(value.at, 40)
  return {
    state: value.state,
    ...(text(value.by, 100) ? { by: text(value.by, 100) } : {}),
    ...(at && !Number.isNaN(Date.parse(at)) ? { at } : {}),
    ...(text(value.note, NOTE_MAX) ? { note: text(value.note, NOTE_MAX) } : {}),
    // Who submitted it. Stamped by the database when the team requires approval; never trusted
    // from the browser. Used only to hide the Approve button from the person who submitted.
    ...(text(value.sid, 40) ? { sid: text(value.sid, 40) } : {}),
  }
}

// What this person may do with a post in this state. Viewers and people outside a team get nothing.
// `ownPost` is true when the team requires approval and this person submitted the post: they
// cannot decide on it themselves.
export function approvalActions(role, state, { ownPost = false } = {}) {
  const writer = WRITER_ROLES.includes(role)
  const approver = APPROVER_ROLES.includes(role)
  const actions = []
  if (writer && (state === 'none' || state === 'changes_requested')) actions.push('submit')
  if (writer && state === 'pending') actions.push('withdraw')
  if (approver && state === 'pending' && !ownPost) actions.push('approve', 'requestChanges')
  if (writer && state === 'approved') actions.push('reopen')
  return actions
}

// The approval a post has after an action. undefined means "no approval".
export function nextApproval(action, { by = '', note = '', now = new Date() } = {}) {
  const at = now.toISOString()
  if (action === 'submit') return { state: 'pending', by, at }
  if (action === 'approve') return { state: 'approved', by, at }
  if (action === 'requestChanges') return { state: 'changes_requested', by, at, ...(note.trim() ? { note: note.trim().slice(0, NOTE_MAX) } : {}) }
  return undefined // withdraw, reopen
}

// Editing the words of an approved post cancels its approval, so "approved" always means
// "this text was approved".
export const editsContent = (before, values) =>
  ['title', 'caption', 'platform'].some((key) => key in values && values[key] !== before[key])

// When a team requires approval, a post may only be Ready or Planned once it is approved.
export const GATED_STATUSES = ['Ready', 'Planned']
export const statusNeedsApproval = (required, post, status) => Boolean(required) && GATED_STATUSES.includes(status) && approvalState(post) !== 'approved' && post?.status !== status
export const submittedBy = (post, userId) => Boolean(userId) && post?.approval?.sid === userId
