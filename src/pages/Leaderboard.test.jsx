import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import Leaderboard from './Leaderboard.jsx'

const auth = { loading: false, user: null, getToken: vi.fn(async () => 'tok') }
vi.mock('../hooks/useAuth.js', () => ({ useAuth: () => auth }))
const api = vi.hoisted(() => ({ fetchLeaderboard: vi.fn() }))
vi.mock('../services/leaderboardApi.js', () => api)

const entries = [
  { rank: 1, code: 'AAAAA', name: 'Creator AAAAA', views: 1_250_000, platform: 'YouTube' },
  { rank: 2, code: 'BBBBB', name: '@mira.das', views: 98_000, platform: 'Instagram' },
]
const renderPage = () => render(<MemoryRouter><Leaderboard /></MemoryRouter>)

beforeEach(() => {
  vi.clearAllMocks()
  auth.user = null
  api.fetchLeaderboard.mockResolvedValue({ entries })
})

describe('Leaderboard page', () => {
  it('shows the ranked board to a visitor who is not signed in, without sending a token', async () => {
    renderPage()
    expect(await screen.findByText('Creator AAAAA')).toBeInTheDocument()
    expect(api.fetchLeaderboard).toHaveBeenCalledWith('')
    expect(screen.getByText('1.3M')).toBeInTheDocument()
    expect(screen.getByText(/not verified/i)).toBeInTheDocument()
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

  it('shows a signed-in member their place, with nothing to fill in', async () => {
    auth.user = { id: 'u1' }
    api.fetchLeaderboard.mockResolvedValue({ entries, me: { code: 'ZZZZZ', name: '@meckiul', views: 500, platform: 'YouTube', rank: 3 } })
    renderPage()
    expect(await screen.findByText('Your place')).toBeInTheDocument()
    expect(api.fetchLeaderboard).toHaveBeenCalledWith('tok')
    expect(screen.getByText(/You appear as @meckiul/)).toHaveTextContent('ranks #3')
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /save/i })).not.toBeInTheDocument()
    expect(screen.queryByText(/no profile handle/)).not.toBeInTheDocument()
  })

  it('points a member without a saved handle to Brands & profiles', async () => {
    auth.user = { id: 'u1' }
    api.fetchLeaderboard.mockResolvedValue({ entries, me: { code: 'ZZZZZ', name: 'Creator ZZZZZ', views: 500, platform: 'YouTube', rank: 3 } })
    renderPage()
    expect(await screen.findByText(/no profile handle is saved/)).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /Brands & profiles/ })).toHaveAttribute('href', '/brands')
  })
})
