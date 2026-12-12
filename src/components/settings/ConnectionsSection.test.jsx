import { afterEach, describe, expect, it, vi } from 'vitest'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { authContext } from '../../context/authContext.js'
import { ToastProvider } from '../../context/ToastProvider.jsx'
import ConnectionsSection from './ConnectionsSection.jsx'

const platforms = [
  { id: 'youtube', label: 'YouTube', available: true, status: 'not_connected', accountName: '', note: '' },
  { id: 'instagram', label: 'Instagram', available: false, status: 'unavailable', accountName: '', note: 'Needs a Meta developer app.' },
]

function renderSection() {
  const auth = { configured: true, user: { id: 'u' }, getToken: async () => 'token' }
  return render(
    <MemoryRouter>
      <authContext.Provider value={auth}>
        <ToastProvider><ConnectionsSection /></ToastProvider>
      </authContext.Provider>
    </MemoryRouter>,
  )
}

afterEach(() => vi.unstubAllGlobals())

describe('connected accounts', () => {
  it('lists platforms honestly and sends Connect to the platform’s sign-in page', async () => {
    const calls = []
    vi.stubGlobal('fetch', vi.fn(async (path, init) => {
      calls.push([path, init?.body])
      const body = init?.method === 'POST' ? { url: 'https://accounts.google.com/o/oauth2/v2/auth?x=1' } : { platforms }
      return { ok: true, status: 200, json: async () => body }
    }))
    const assign = vi.fn()
    vi.stubGlobal('location', { ...window.location, assign })

    renderSection()
    expect(await screen.findByText('Not available yet. Needs a Meta developer app.')).toBeInTheDocument()
    expect(screen.getAllByRole('button', { name: /connect/i })).toHaveLength(1)

    await userEvent.setup().click(screen.getByRole('button', { name: /connect/i }))
    await waitFor(() => expect(assign).toHaveBeenCalledWith('https://accounts.google.com/o/oauth2/v2/auth?x=1'))
    expect(JSON.parse(calls.at(-1)[1])).toEqual({ action: 'start', provider: 'youtube' })
  })

  it('shows who is connected and offers to disconnect', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => ({ ok: true, status: 200, json: async () => ({ platforms: [{ ...platforms[0], status: 'active', accountName: 'me@example.com' }] }) })))
    renderSection()
    expect(await screen.findByText('Connected as me@example.com')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /disconnect/i })).toBeInTheDocument()
  })
})
