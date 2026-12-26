import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { WorkspaceContext } from '../context/workspaceContext.js'
import Leaderboard from './Leaderboard.jsx'

const auth = { loading: false, user: null, getToken: vi.fn(async () => 'tok') }
vi.mock('../hooks/useAuth.js', () => ({ useAuth: () => auth }))
const api = vi.hoisted(() => ({ fetchLeaderboard: vi.fn(), refreshViews: vi.fn(), startChannel: vi.fn(), verifyChannel: vi.fn(), unlinkChannel: vi.fn() }))
vi.mock('../services/leaderboardApi.js', () => api)

const entries = [
  { rank: 1, code: 'AAAAA', name: 'Creator AAAAA', views: 1_250_000, platform: 'YouTube' },
  { rank: 2, code: 'BBBBB', name: '@mira.das', views: 98_000, platform: 'Instagram' },
]
const renderPage = (data = null) => render(<MemoryRouter><WorkspaceContext.Provider value={data ? { data } : null}><Leaderboard /></WorkspaceContext.Provider></MemoryRouter>)

beforeEach(() => {
  vi.clearAllMocks()
  auth.user = null
  api.fetchLeaderboard.mockResolvedValue({ entries })
  api.refreshViews.mockResolvedValue({ checked: false, reason: 'no_channel' })
})

describe('Leaderboard page', () => {
  it('shows the ranked board to a visitor who is not signed in, without sending a token', async () => {
    renderPage()
    expect(await screen.findByText('Creator AAAAA')).toBeInTheDocument()
    expect(api.fetchLeaderboard).toHaveBeenCalledWith('')
    expect(screen.getByText('1.3M')).toBeInTheDocument()
    expect(screen.getByText(/proves the channel is theirs with a code/i)).toBeInTheDocument()
    expect(api.refreshViews).not.toHaveBeenCalled()
    expect(screen.getByRole('link', { name: 'Sign in' })).toBeInTheDocument()
    expect(screen.queryByText('Your listing')).not.toBeInTheDocument()
  })

  it('puts the crown on rank 1 only', async () => {
    renderPage()
    await screen.findByText('@mira.das')
    expect(screen.getByLabelText(/Rank 1, top of the leaderboard/)).toBeInTheDocument()
    expect(screen.getByLabelText('Rank 2')).toHaveTextContent('2')
  })

  it('explains an empty board', async () => {
    api.fetchLeaderboard.mockResolvedValue({ entries: [] })
    renderPage()
    expect(await screen.findByText('Nobody is on the board yet')).toBeInTheDocument()
  })

  const me = (over = {}) => ({ code: 'ZZZZZ', name: 'Creator ZZZZZ', views: 0, platform: '', rank: null, channel: { status: 'none' }, ...over })

  it('shows a linked member their place, refreshing views first', async () => {
    auth.user = { id: 'u1' }
    api.fetchLeaderboard.mockResolvedValue({ entries, me: me({ name: '@meckiul', views: 500, platform: 'YouTube', rank: 3, channel: { status: 'verified', handle: 'meckiul' } }) })
    renderPage()
    expect(await screen.findByText('Your place')).toBeInTheDocument()
    expect(api.refreshViews).toHaveBeenCalledWith('tok')
    expect(api.fetchLeaderboard).toHaveBeenCalledWith('tok')
    expect(screen.getByText(/You appear as @meckiul/)).toHaveTextContent('ranks #3')
    expect(screen.getByRole('button', { name: 'Unlink channel' })).toBeInTheDocument()
  })

  it('asks a member without a channel for their handle once, and shows the code', async () => {
    auth.user = { id: 'u1' }
    api.fetchLeaderboard.mockResolvedValue({ entries, me: me() })
    api.startChannel.mockResolvedValue({ channel: { status: 'pending', handle: 'nova', code: 'tsoma-0a1b2c3d' } })
    renderPage()
    const input = await screen.findByPlaceholderText('@yourchannel')
    expect(screen.getByRole('button', { name: 'Get code' })).toBeDisabled()
    fireEvent.change(input, { target: { value: '@nova' } })
    fireEvent.click(screen.getByRole('button', { name: 'Get code' }))
    await waitFor(() => expect(api.startChannel).toHaveBeenCalledWith('tok', '@nova'))
  })

  it('fills in the YouTube handle already saved in Brands & profiles', async () => {
    auth.user = { id: 'u1' }
    api.fetchLeaderboard.mockResolvedValue({ entries, me: me() })
    api.startChannel.mockResolvedValue({ channel: { status: 'pending', handle: 'nova', code: 'tsoma-0a1b2c3d' } })
    renderPage({ brands: [{ accounts: [{ platform: 'YouTube', handle: 'nova.studio' }] }] })
    expect(await screen.findByPlaceholderText('@yourchannel')).toHaveValue('@nova.studio')
    fireEvent.click(screen.getByRole('button', { name: 'Get code' }))
    await waitFor(() => expect(api.startChannel).toHaveBeenCalledWith('tok', '@nova.studio'))
  })

  it('walks a pending member through the code and says when it is not found yet', async () => {
    auth.user = { id: 'u1' }
    api.fetchLeaderboard.mockResolvedValue({ entries, me: me({ channel: { status: 'pending', handle: 'nova', code: 'tsoma-0a1b2c3d' } }) })
    api.verifyChannel.mockResolvedValue({ verified: false, reason: 'code_not_found' })
    renderPage()
    expect(await screen.findByText('tsoma-0a1b2c3d')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Verify' }))
    expect(await screen.findByText(/code was not found in the channel description/)).toBeInTheDocument()
  })

  it('shows a server message when YouTube is not switched on', async () => {
    auth.user = { id: 'u1' }
    api.fetchLeaderboard.mockResolvedValue({ entries, me: me() })
    api.startChannel.mockRejectedValue(new Error('Views from YouTube are not switched on for this site yet.'))
    renderPage()
    fireEvent.change(await screen.findByPlaceholderText('@yourchannel'), { target: { value: '@nova' } })
    fireEvent.click(screen.getByRole('button', { name: 'Get code' }))
    expect(await screen.findByText(/not switched on/)).toBeInTheDocument()
    expect(screen.getByText('Creator AAAAA')).toBeInTheDocument()
  })
})
