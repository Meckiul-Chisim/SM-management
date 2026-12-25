import { describe, expect, it } from 'vitest'
import { approvalActions, approvalState, cleanApproval, editsContent, nextApproval, statusNeedsApproval, submittedBy } from './approval.js'
import { filterPosts } from './filters.js'

describe('approvalActions', () => {
  it('lets editors submit and withdraw but not decide', () => {
    expect(approvalActions('editor', 'none')).toEqual(['submit'])
    expect(approvalActions('editor', 'pending')).toEqual(['withdraw'])
    expect(approvalActions('editor', 'changes_requested')).toEqual(['submit'])
    expect(approvalActions('editor', 'approved')).toEqual(['reopen'])
  })
  it('lets approvers and owners decide on pending posts', () => {
    for (const role of ['approver', 'owner']) expect(approvalActions(role, 'pending')).toEqual(['withdraw', 'approve', 'requestChanges'])
  })
  it('gives viewers and outsiders nothing', () => {
    for (const state of ['none', 'pending', 'approved', 'changes_requested']) {
      expect(approvalActions('viewer', state)).toEqual([])
      expect(approvalActions('', state)).toEqual([])
    }
  })
})

describe('nextApproval', () => {
  const now = new Date('2026-12-21T10:00:00Z')
  it('builds each state', () => {
    expect(nextApproval('submit', { by: 'e@x', now })).toEqual({ state: 'pending', by: 'e@x', at: now.toISOString() })
    expect(nextApproval('approve', { by: 'a@x', now }).state).toBe('approved')
    expect(nextApproval('requestChanges', { by: 'a@x', note: '  Shorten it ', now })).toMatchObject({ state: 'changes_requested', note: 'Shorten it' })
    expect(nextApproval('requestChanges', { by: 'a@x', note: '  ', now })).not.toHaveProperty('note')
    expect(nextApproval('withdraw')).toBeUndefined()
    expect(nextApproval('reopen')).toBeUndefined()
  })
})

describe('cleanApproval and approvalState', () => {
  it('keeps valid approvals and drops junk', () => {
    expect(cleanApproval({ state: 'approved', by: ' a@x ', at: '2026-12-21T10:00:00Z', note: '', extra: 1 })).toEqual({ state: 'approved', by: 'a@x', at: '2026-12-21T10:00:00Z' })
    for (const bad of [null, 'approved', [], { state: 'none' }, { state: 'bogus' }]) expect(cleanApproval(bad)).toBeNull()
    expect(cleanApproval({ state: 'pending', at: 'not a date' })).toEqual({ state: 'pending' })
    expect(approvalState({})).toBe('none')
    expect(approvalState({ approval: { state: 'pending' } })).toBe('pending')
  })
})

describe('editsContent', () => {
  it('is true only when the words or platform change', () => {
    const post = { title: 'A', caption: 'B', platform: 'YouTube', tags: [] }
    expect(editsContent(post, { title: 'A', caption: 'B', tags: ['x'] })).toBe(false)
    expect(editsContent(post, { caption: 'C' })).toBe(true)
  })
})

describe('approval filter', () => {
  it('shows only posts in the chosen state', () => {
    const posts = [{ id: '1', title: 'a', approval: { state: 'pending' } }, { id: '2', title: 'b' }]
    expect(filterPosts(posts, { approval: 'pending' }).map((post) => post.id)).toEqual(['1'])
    expect(filterPosts(posts, { approval: 'none' }).map((post) => post.id)).toEqual(['2'])
    expect(filterPosts(posts).length).toBe(2)
  })
})

describe('team approval rule', () => {
  const draft = { status: 'Draft' }
  it('blocks Ready and Planned until approved, only when the team requires it', () => {
    expect(statusNeedsApproval(true, draft, 'Ready')).toBe(true)
    expect(statusNeedsApproval(true, draft, 'Planned')).toBe(true)
    expect(statusNeedsApproval(true, draft, 'Draft')).toBe(false)
    expect(statusNeedsApproval(true, { ...draft, approval: { state: 'approved' } }, 'Ready')).toBe(false)
    expect(statusNeedsApproval(false, draft, 'Ready')).toBe(false)
  })
  it('leaves a post that is already Ready alone', () => {
    expect(statusNeedsApproval(true, { status: 'Ready' }, 'Ready')).toBe(false)
  })
  it('hides Approve from the person who submitted the post', () => {
    expect(approvalActions('approver', 'pending', { ownPost: true })).toEqual(['withdraw'])
    expect(approvalActions('approver', 'pending')).toEqual(['withdraw', 'approve', 'requestChanges'])
    expect(submittedBy({ approval: { sid: 'u1' } }, 'u1')).toBe(true)
    expect(submittedBy({ approval: { sid: 'u1' } }, 'u2')).toBe(false)
  })
  it('keeps the stamped submitter id when a workspace loads', () => {
    expect(cleanApproval({ state: 'pending', sid: 'u1' })).toMatchObject({ sid: 'u1' })
  })
})
