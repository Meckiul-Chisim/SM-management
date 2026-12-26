import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import Leaderboard from './Leaderboard.jsx'

const auth = { loading: false, user: null, getToken: vi.fn(async () => 'tok') }
vi.mock('../hooks/useAuth.js', () => ({ useAuth: () => auth }))
const api = vi.hoisted(() => ({ fetchLeaderboard: vi.fn(), refreshViews: vi.fn(), startConnect: vi.fn(), unlinkChannel: vi.fn() }))
vi.mock('../services/leaderboardApi.js', () => api)

const entries = [
  { rank: 1, code: 'AAAAA', name: 'Creator AAAAA', views: 1_250_000, platform: 'YouTube' },
  { rank: 2, code: 'BBBBB', name: '@mira.das', views: 98_000, platform: 'Instagram' },
]
const renderPage = (path = '/leaderboard') => render(<MemoryRouter initialEntries={[path]}><Leaderboard /></MemoryRouter>)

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
    expect(screen.getByText(/read-only access/i)).toBeInTheDocument()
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
  const assign = vi.fn()
  beforeEach(() => { Object.defineProperty(window, 'location', { configurable: true, value: { ...window.location, assign, origin: 'https://site.test' } }) })

  it('shows a connected member their place, refreshing views first', async () => {
    auth.user = { id: 'u1' }
    api.fetchLeaderboard.mockResolvedValue({ entries, me: me({ name: '@meckiul', views: 500, platform: 'YouTube', rank: 3, channel: { status: 'connected', handle: 'meckiul' } }) })
    renderPage()
    expect(await screen.findByText('Your place')).toBeInTheDocument()
    expect(api.refreshViews).toHaveBeenCalledWith('tok')
    expect(screen.getByText(/You appear as @meckiul/)).toHaveTextContent('ranks #3')
    expect(screen.getByRole('button', { name: 'Disconnect YouTube' })).toBeInTheDocument()
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument()
  })

  it('offers Connect YouTube, with no handle to type, and goes to Google', async () => {
    auth.user = { id: 'u1' }
    api.fetchLeaderboard.mockResolvedValue({ entries, me: me() })
    api.startConnect.mockResolvedValue({ url: 'https://accounts.google.com/o/oauth2/v2/auth?x=1' })
    renderPage()
    fireEvent.click(await screen.findByRole('button', { name: 'Connect YouTube' }))
    await waitFor(() => expect(assign).toHaveBeenCalledWith('https://accounts.google.com/o/oauth2/v2/auth?x=1'))
    expect(api.startConnect).toHaveBeenCalledWith('tok')
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument()
  })

  it('asks to reconnect when Google no longer accepts the saved login', async () => {
    auth.user = { id: 'u1' }
    api.fetchLeaderboard.mockResolvedValue({ entries, me: me({ channel: { status: 'needs_reconnect', handle: 'nova' } }) })
    renderPage()
    expect(await screen.findByRole('button', { name: 'Reconnect YouTube' })).toBeInTheDocument()
    expect(screen.getByText(/no longer accepts the saved YouTube connection/)).toBeInTheDocument()
  })

  it('tells the member how the connection went when Google sends them back', async () => {
    auth.user = { id: 'u1' }
    api.fetchLeaderboard.mockResolvedValue({ entries, me: me() })
    renderPage('/leaderboard?connect_error=denied')
    expect(await screen.findByText(/did not allow access/)).toBeInTheDocument()
  })

  it('shows a server message when connecting is not switched on, and keeps the board', async () => {
    auth.user = { id: 'u1' }
    api.fetchLeaderboard.mockResolvedValue({ entries, me: me() })
    api.startConnect.mockRejectedValue(new Error('Connecting YouTube is not switched on for this site yet.'))
    renderPage()
    fireEvent.click(await screen.findByRole('button', { name: 'Connect YouTube' }))
    expect(await screen.findByText(/not switched on/)).toBeInTheDocument()
    expect(screen.getByText('Creator AAAAA')).toBeInTheDocument()
  })
})
