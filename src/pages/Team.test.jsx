import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import Team from './Team.jsx'
import JoinTeam from './public/JoinTeam.jsx'

const ctx = vi.hoisted(() => ({
  auth: { configured: true, loading: false, user: { id: 'u1', email: 'me@x.test' }, getToken: async () => 'tok' },
  teams: { teams: [], activeTeamId: '', setActiveTeamId: vi.fn(), refresh: vi.fn(async () => {}), error: '', settled: true },
  show: vi.fn(),
}))
vi.mock('../hooks/useAuth.js', () => ({ useAuth: () => ctx.auth }))
vi.mock('../hooks/useTeams.js', () => ({ useTeams: () => ctx.teams }))
vi.mock('../hooks/useToast.js', () => ({ useToast: () => ({ show: ctx.show }) }))
const api = vi.hoisted(() => ({ createTeam: vi.fn(), createInvite: vi.fn(), revokeInvite: vi.fn(), acceptInvite: vi.fn(), setMemberRole: vi.fn(), removeMember: vi.fn(), leaveTeam: vi.fn() }))
vi.mock('../services/teamsApi.js', () => api)
const navigate = vi.hoisted(() => vi.fn())
vi.mock('react-router-dom', async (original) => ({ ...(await original()), useNavigate: () => navigate, useParams: () => ({ token: 'tok-from-link' }) }))

const team = (role) => ({
  id: 't1', name: 'Acme', role, plan: 'business', seats: { used: 2, limit: 5 },
  members: [{ userId: 'u1', email: 'me@x.test', role, you: true }, { userId: 'u2', email: 'ed@x.test', role: 'editor', you: false }],
  invites: role === 'owner' ? [{ id: 'i1', role: 'viewer', expiresAt: '2026-12-30T00:00:00Z' }] : [],
})
const renderTeam = () => render(<MemoryRouter><Team /></MemoryRouter>)

beforeEach(() => { vi.clearAllMocks(); ctx.teams.teams = []; ctx.teams.activeTeamId = ''; ctx.teams.error = ''; ctx.auth.user = { id: 'u1', email: 'me@x.test' } })

describe('Team page', () => {
  it('creates a team and opens it', async () => {
    api.createTeam.mockResolvedValue({ teamId: 't9' })
    renderTeam()
    // Nothing to type until the person chooses to add a team.
    expect(screen.queryByLabelText('Team name')).not.toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Add team' }))
    await userEvent.type(screen.getByLabelText('Team name'), 'Studio')
    await userEvent.click(screen.getByRole('button', { name: 'Create team' }))
    await waitFor(() => expect(api.createTeam).toHaveBeenCalledWith('tok', 'Studio'))
    expect(ctx.teams.setActiveTeamId).toHaveBeenCalledWith('t9')
  })

  it('shows the plan message when the server refuses', async () => {
    api.createTeam.mockRejectedValue(new Error('This team has no free seats.'))
    renderTeam()
    await userEvent.click(screen.getByRole('button', { name: 'Add team' }))
    await userEvent.type(screen.getByLabelText('Team name'), 'Studio')
    await userEvent.click(screen.getByRole('button', { name: 'Create team' }))
    expect(await screen.findByRole('alert')).toHaveTextContent(/no free seats/)
  })

  it('lets the owner invite, change a role and revoke; shows the link once', async () => {
    ctx.teams.teams = [team('owner')]
    api.createInvite.mockResolvedValue({ token: 'secret-token', expiresAt: '2026-12-30T00:00:00Z' })
    api.setMemberRole.mockResolvedValue({ done: true })
    api.revokeInvite.mockResolvedValue({ done: true })
    renderTeam()
    await userEvent.selectOptions(screen.getByLabelText('Role'), 'approver')
    await userEvent.click(screen.getByRole('button', { name: 'Create invite link' }))
    expect(await screen.findByLabelText('Invite link')).toHaveValue(`${window.location.origin}/join/secret-token`)
    expect(api.createInvite).toHaveBeenCalledWith('tok', 't1', 'approver')
    await userEvent.selectOptions(screen.getByLabelText('Role for ed@x.test'), 'viewer')
    await waitFor(() => expect(api.setMemberRole).toHaveBeenCalledWith('tok', 't1', 'u2', 'viewer'))
    await userEvent.click(screen.getByRole('button', { name: 'Revoke' }))
    await waitFor(() => expect(api.revokeInvite).toHaveBeenCalledWith('tok', 't1', 'i1'))
  })

  it('closes the add-team dialog without creating anything when cancelled', async () => {
    renderTeam()
    await userEvent.click(screen.getByRole('button', { name: 'Add team' }))
    await userEvent.click(screen.getByRole('button', { name: 'Cancel' }))
    expect(screen.queryByLabelText('Team name')).not.toBeInTheDocument()
    expect(api.createTeam).not.toHaveBeenCalled()
  })

  it('gives non-owners no invite or role controls, only Leave', () => {
    ctx.teams.teams = [team('editor')]
    renderTeam()
    expect(screen.queryByText('Invite someone')).not.toBeInTheDocument()
    expect(screen.queryByLabelText('Role for ed@x.test')).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Leave team' })).toBeInTheDocument()
  })
})

describe('Join page', () => {
  it('asks a visitor to sign in first, keeping the invite link', () => {
    ctx.auth.user = null
    render(<MemoryRouter><JoinTeam /></MemoryRouter>)
    expect(screen.getByRole('link', { name: 'Sign in' })).toHaveAttribute('href', '/login?next=%2Fjoin%2Ftok-from-link')
  })

  it('joins, opens the team and goes to the dashboard', async () => {
    api.acceptInvite.mockResolvedValue({ teamId: 't1', role: 'editor' })
    render(<MemoryRouter><JoinTeam /></MemoryRouter>)
    await userEvent.click(screen.getByRole('button', { name: 'Join team' }))
    await waitFor(() => expect(api.acceptInvite).toHaveBeenCalledWith('tok', 'tok-from-link'))
    expect(ctx.teams.setActiveTeamId).toHaveBeenCalledWith('t1')
    expect(navigate).toHaveBeenCalledWith('/dashboard', { replace: true })
  })

  it('shows why an invite failed', async () => {
    api.acceptInvite.mockRejectedValue(new Error('This invite link is invalid, expired or already used.'))
    render(<MemoryRouter><JoinTeam /></MemoryRouter>)
    await userEvent.click(screen.getByRole('button', { name: 'Join team' }))
    expect(await screen.findByRole('alert')).toHaveTextContent(/expired or already used/)
  })
})
