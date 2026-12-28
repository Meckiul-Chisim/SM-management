import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import MyProfile from './MyProfile.jsx'
import Network from './Network.jsx'

const auth = { loading: false, user: { id: 'u' }, getToken: vi.fn(async () => 'tok') }
vi.mock('../hooks/useAuth.js', () => ({ useAuth: () => auth }))
const api = vi.hoisted(() => ({
  fetchCreators: vi.fn(), fetchFollowing: vi.fn(), followCreator: vi.fn(), unfollowCreator: vi.fn(),
  fetchMyProfile: vi.fn(), saveMyProfile: vi.fn(),
}))
vi.mock('../services/networkApi.js', () => api)

const ana = { handle: 'ana', name: '@ana', bio: 'Travel films', views: 500_000, platform: 'YouTube', followers: 3, following: false }
const wrap = (page) => render(<MemoryRouter>{page}</MemoryRouter>)

beforeEach(() => {
  vi.clearAllMocks()
  api.fetchCreators.mockResolvedValue({ creators: [ana] })
  api.fetchFollowing.mockResolvedValue({ creators: [] })
})

describe('Discover creators', () => {
  it('lists public creators and follows one', async () => {
    const user = userEvent.setup()
    api.followCreator.mockResolvedValue({ following: true })
    wrap(<Network />)
    expect(await screen.findByText('@ana')).toBeInTheDocument()
    expect(screen.getByText('Travel films')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Follow @ana' }))
    await waitFor(() => expect(api.followCreator).toHaveBeenCalledWith('tok', 'ana'))
  })

  it('explains an empty list and an empty Following view', async () => {
    const user = userEvent.setup()
    api.fetchCreators.mockResolvedValue({ creators: [] })
    wrap(<Network />)
    expect(await screen.findByText('No public profiles yet')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Following' }))
    expect(await screen.findByText('You are not following anyone yet')).toBeInTheDocument()
  })
})

describe('Your profile', () => {
  it('asks for a connected channel first', async () => {
    api.fetchMyProfile.mockResolvedValue({ verified: false, handle: '', bio: '', public: false })
    wrap(<MyProfile />)
    expect(await screen.findByText('Connect your YouTube channel first')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Save profile' })).not.toBeInTheDocument()
  })

  it('saves the bio and the public switch', async () => {
    const user = userEvent.setup()
    api.fetchMyProfile.mockResolvedValue({ verified: true, handle: 'me', bio: '', public: false })
    api.saveMyProfile.mockResolvedValue({ saved: true, public: true, bio: 'Hello' })
    wrap(<MyProfile />)
    await user.type(await screen.findByLabelText('Short bio'), 'Hello')
    await user.click(screen.getByRole('checkbox'))
    await user.click(screen.getByRole('button', { name: 'Save profile' }))
    await waitFor(() => expect(api.saveMyProfile).toHaveBeenCalledWith('tok', { bio: 'Hello', isPublic: true }))
    expect(await screen.findByText(/visible in the Network/)).toBeInTheDocument()
  })
})
