import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import Leaderboard from './Leaderboard.jsx'

const auth = { loading: false, user: null, getToken: vi.fn(async () => 'tok') }
const show = vi.fn()
vi.mock('../hooks/useAuth.js', () => ({ useAuth: () => auth }))
vi.mock('../hooks/useToast.js', () => ({ useToast: () => ({ show }) }))
const api = vi.hoisted(() => ({ fetchLeaderboard: vi.fn(), saveListing: vi.fn() }))
vi.mock('../services/leaderboardApi.js', () => api)

const entries = [
  { rank: 1, code: 'AAAAA', name: 'Creator AAAAA', views: 1_250_000, platform: 'YouTube' },
  { rank: 2, code: 'BBBBB', name: 'Mira', views: 98_000, platform: 'Instagram' },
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
    await screen.findByText('Mira')
    expect(screen.getByLabelText(/Rank 1, top of the leaderboard/)).toBeInTheDocument()
    expect(screen.getByLabelText('Rank 2')).toHaveTextContent('2')
  })

  it('explains an empty board', async () => {
    api.fetchLeaderboard.mockResolvedValue({ entries: [] })
    renderPage()
    expect(await screen.findByText('Nobody is on the board yet')).toBeInTheDocument()
  })

  it('lets a signed-in member save a public name and hide themselves', async () => {
    auth.user = { id: 'u1' }
    api.fetchLeaderboard.mockResolvedValue({ entries, me: { code: 'ZZZZZ', displayName: '', hidden: false, views: 500, platform: 'YouTube', rank: 3 } })
    api.saveListing.mockResolvedValue({ saved: true })
    renderPage()
    expect(await screen.findByText('Your listing')).toBeInTheDocument()
    expect(api.fetchLeaderboard).toHaveBeenCalledWith('tok')
    expect(screen.getByText(/ranks #3/)).toBeInTheDocument()
    await userEvent.type(screen.getByLabelText(/Public name/), 'Meckiul')
    await userEvent.click(screen.getByLabelText('Hide me from the leaderboard'))
    await userEvent.click(screen.getByRole('button', { name: 'Save listing' }))
    await waitFor(() => expect(api.saveListing).toHaveBeenCalledWith('tok', { displayName: 'Meckiul', hidden: true }))
    expect(show).toHaveBeenCalledWith('Listing saved.')
  })

  it('shows a server error from saving', async () => {
    auth.user = { id: 'u1' }
    api.fetchLeaderboard.mockResolvedValue({ entries, me: { code: 'ZZZZZ', displayName: '', hidden: false, views: 0, platform: '', rank: null } })
    api.saveListing.mockRejectedValue(new Error('A public name cannot contain an email, link or website.'))
    renderPage()
    await userEvent.type(await screen.findByLabelText(/Public name/), 'me@x.com')
    await userEvent.click(screen.getByRole('button', { name: 'Save listing' }))
    expect(await screen.findByRole('alert')).toHaveTextContent(/cannot contain an email/)
  })
})
