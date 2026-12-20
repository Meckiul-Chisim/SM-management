import { beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import Leaderboard from './Leaderboard.jsx'
import { authContext } from '../context/authContext.js'
import { ToastProvider } from '../context/ToastProvider.jsx'
import * as api from '../services/creatorsApi.js'

vi.mock('../services/creatorsApi.js')

const SIGNED_IN = { configured: true, loading: false, user: { id: 'u1', email: 'a@b.c' }, getToken: async () => 'token' }
const youtube = { id: '1', platform: 'youtube', handle: 'alpha', name: 'Alpha', source: 'api', audience: 2500000, views: 900000000, videos: 10, checkedAt: '2026-12-19T00:00:00Z', growth: { audience: 12000, views: 1, since: '2026-12-01T00:00:00Z' } }
const insta = { id: '2', platform: 'instagram', handle: 'beta', name: 'Beta', source: 'manual', audience: 3000000, views: null, videos: null, checkedAt: '2026-12-19T00:00:00Z', growth: null }

function renderPage(auth = SIGNED_IN) {
  return render(
    <authContext.Provider value={auth}>
      <ToastProvider><MemoryRouter><Leaderboard /></MemoryRouter></ToastProvider>
    </authContext.Provider>,
  )
}

describe('creator leaderboard page', () => {
  beforeEach(() => {
    vi.resetAllMocks()
    api.fetchCreators.mockResolvedValue({ creators: [youtube, insta], youtubeConfigured: true, maxTracked: 25 })
  })

  it('asks signed-out visitors to sign in and loads nothing', () => {
    renderPage({ configured: true, loading: false, user: null, getToken: async () => '' })
    expect(screen.getByRole('link', { name: 'Sign in' })).toBeInTheDocument()
    expect(api.fetchCreators).not.toHaveBeenCalled()
  })

  it('ranks creators by audience and labels typed numbers as unverified', async () => {
    renderPage()
    const list = await screen.findByRole('list', { name: 'Leaderboard' })
    const rows = within(list).getAllByRole('article')
    expect(rows[0]).toHaveTextContent('Beta')
    expect(rows[0]).toHaveTextContent(/not verified/i)
    expect(rows[1]).toHaveTextContent('Alpha')
    expect(rows[1]).toHaveTextContent('2.5M')
  })

  it('shows a friendly empty state', async () => {
    api.fetchCreators.mockResolvedValue({ creators: [], youtubeConfigured: true, maxTracked: 25 })
    renderPage()
    expect(await screen.findByText('No creators yet')).toBeInTheDocument()
  })

  it('adds a YouTube creator by handle', async () => {
    api.addCreator.mockResolvedValue({ creator: youtube })
    renderPage()
    await screen.findByRole('list', { name: 'Leaderboard' })
    fireEvent.change(screen.getByLabelText('Handle'), { target: { value: '@alpha' } })
    fireEvent.click(screen.getByRole('button', { name: /add creator/i }))
    await waitFor(() => expect(api.addCreator).toHaveBeenCalledWith('token', { platform: 'youtube', handle: '@alpha' }))
  })

  it('asks for followers when adding an Instagram creator', async () => {
    renderPage()
    await screen.findByRole('list', { name: 'Leaderboard' })
    fireEvent.change(screen.getByLabelText('Platform', { selector: 'select' }), { target: { value: 'instagram' } })
    fireEvent.change(screen.getByLabelText('Handle'), { target: { value: '@gamma' } })
    fireEvent.click(screen.getByRole('button', { name: /add creator/i }))
    expect(await screen.findByRole('alert')).toHaveTextContent(/follower count/i)
    expect(api.addCreator).not.toHaveBeenCalled()
  })

  it('warns when YouTube is not switched on for the site', async () => {
    api.fetchCreators.mockResolvedValue({ creators: [], youtubeConfigured: false, maxTracked: 25 })
    renderPage()
    expect(await screen.findByText(/not switched on/i)).toBeInTheDocument()
  })
})
