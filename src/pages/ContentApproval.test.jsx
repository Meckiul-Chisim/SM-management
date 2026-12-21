import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { TeamContext } from '../context/teamContext.js'
import { ToastProvider } from '../context/ToastProvider.jsx'
import { WorkspaceProvider } from '../context/WorkspaceProvider.jsx'
import { STORAGE_KEY } from '../data/constants.js'
import { createEmptyWorkspace } from '../data/workspaceSchema.js'
import ContentStudio from './ContentStudio.jsx'

const waitFor = (check) => vi.waitFor(check, { timeout: 10000 })
const post = (over = {}) => ({ id: 'p1', title: 'Launch video', caption: 'Hello', brandId: '', platform: 'YouTube', status: 'Draft', scheduledAt: '', createdAt: '2026-12-01T00:00:00.000Z', updatedAt: '2026-12-01T00:00:00.000Z', isSample: false, ...over })

beforeAll(() => { window.scrollTo = vi.fn() })
beforeEach(() => window.localStorage.clear())

function renderStudio(role, posts) {
  window.localStorage.setItem(STORAGE_KEY, JSON.stringify({ ...createEmptyWorkspace(), posts }))
  const team = { teams: [{ id: 't', role }], settled: true, error: '', activeTeam: { id: 't', role }, activeTeamId: 't', setActiveTeamId() {}, refresh: async () => {} }
  render(
    <TeamContext.Provider value={team}>
      <WorkspaceProvider><ToastProvider><MemoryRouter><ContentStudio /></MemoryRouter></ToastProvider></WorkspaceProvider>
    </TeamContext.Provider>,
  )
}
const card = () => screen.getByRole('article')
const stored = () => JSON.parse(window.localStorage.getItem(STORAGE_KEY)).posts[0]

describe('approval in Content studio', () => {
  it('an editor submits a post for approval', async () => {
    renderStudio('editor', [post()])
    await userEvent.click(await screen.findByRole('button', { name: 'Submit for approval' }))
    await waitFor(() => expect(stored().approval.state).toBe('pending'))
    expect(within(card()).getByText('Waiting for approval')).toBeInTheDocument()
    expect(within(card()).queryByRole('button', { name: 'Approve' })).not.toBeInTheDocument()
  })

  it('an approver approves, and is told how many posts are waiting', async () => {
    renderStudio('approver', [post({ approval: { state: 'pending', by: 'e@x.test' } })])
    expect(await screen.findByText(/1 post is waiting for your approval/)).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Approve' }))
    await waitFor(() => expect(stored().approval.state).toBe('approved'))
    expect(screen.getByText('Approved')).toBeInTheDocument()
  })

  it('an approver requests changes with a note the editor can read', async () => {
    renderStudio('approver', [post({ approval: { state: 'pending' } })])
    await userEvent.click(await screen.findByRole('button', { name: 'Request changes' }))
    await userEvent.type(screen.getByLabelText('Note (optional)'), 'Shorten the intro')
    await userEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Request changes' }))
    await waitFor(() => expect(stored().approval).toMatchObject({ state: 'changes_requested', note: 'Shorten the intro' }))
    expect(screen.getByText(/Shorten the intro/)).toBeInTheDocument()
  })

  it('a viewer sees the state but has no approval buttons', async () => {
    renderStudio('viewer', [post({ approval: { state: 'pending' } })])
    expect(await screen.findByText('Waiting for approval')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /approve|submit|withdraw/i })).not.toBeInTheDocument()
  })

  it('editing the text of an approved post cancels its approval', async () => {
    renderStudio('editor', [post({ approval: { state: 'approved', by: 'a@x.test' } })])
    await userEvent.click(await screen.findByRole('button', { name: /^Edit/ }))
    const text = await screen.findByLabelText('Internal title')
    await userEvent.type(text, ' v2')
    await userEvent.click(screen.getByRole('button', { name: 'Save changes' }))
    await waitFor(() => expect(stored().approval).toBeUndefined())
  })
})
