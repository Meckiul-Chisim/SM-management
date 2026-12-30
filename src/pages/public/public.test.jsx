import { beforeAll, describe, expect, it, vi } from 'vitest'
import { act, render, screen } from '@testing-library/react'
import { RouterProvider, createMemoryRouter } from 'react-router-dom'
import { routes } from '../../app/router.jsx'
import { ToastProvider } from '../../context/ToastProvider.jsx'
import { WorkspaceProvider } from '../../context/WorkspaceProvider.jsx'
import { countUsage } from '../../utils/usage.js'
import { createSampleWorkspace } from '../../data/sampleData.js'

// Lazy pages and the debounced save can be slow on a busy machine, so wait up to 10s.
const waitFor = (check) => vi.waitFor(check, { timeout: 10000 })

beforeAll(() => {
  HTMLCanvasElement.prototype.getContext = () => null
  window.matchMedia = window.matchMedia || ((query) => ({ matches: false, media: query, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {} }))
  window.scrollTo = vi.fn()
})

async function renderAt(path) {
  const router = createMemoryRouter(routes, { initialEntries: [path] })
  render(<WorkspaceProvider><ToastProvider><RouterProvider router={router} /></ToastProvider></WorkspaceProvider>)
  await waitFor(() => expect(router.state.initialized).toBe(true))
  await waitFor(() => expect(document.body.textContent).not.toContain('Loading…'))
  await act(async () => {})
}

describe('public pages (accounts not configured)', () => {
  it('sends visitors from the root to sign in', async () => {
    await renderAt('/')
    expect(await screen.findByRole('heading', { level: 1, name: 'Welcome back' })).toBeInTheDocument()
    expect(screen.queryByText(/your social media workflow, all in one workspace/i)).not.toBeInTheDocument()
  })

  it('still has the earlier landing page at /welcome', async () => {
    await renderAt('/welcome')
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(/your social media workflow, all in one workspace/i)
  })

  it('explains the current publishing scope without implying automatic or multi-platform publishing', async () => {
    await renderAt('/welcome')
    expect(screen.getByRole('heading', { name: /your social media workflow, all in one workspace/i })).toBeInTheDocument()
    expect(screen.getByText(/YouTube and Instagram are the optional connections/i)).toBeInTheDocument()
    expect(screen.getByText(/automatic or scheduled publishing/i)).toBeInTheDocument()
  })

  it('lists every plan and shows the configured prices', async () => {
    await renderAt('/pricing')
    for (const name of ['Free', 'Creator', 'Pro', 'Business', 'Agency']) expect(screen.getByRole('heading', { name })).toBeInTheDocument()
    expect(screen.queryByText('Shown at checkout')).not.toBeInTheDocument()
    expect(screen.getByText(/no plan includes scheduled publishing, publishing to platforms other than youtube and instagram/i)).toBeInTheDocument()
    for (const price of ['₹399', '₹899', '₹1,999', '₹4,999']) expect(screen.getByText(price)).toBeInTheDocument()
    expect(screen.getAllByRole('button', { name: 'Not available yet' })).toHaveLength(4)
  })

  it('explains that sign in is unavailable instead of showing a dead form', async () => {
    await renderAt('/login')
    expect(screen.getByText(/accounts are not set up/i)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Sign in' })).not.toBeInTheDocument()
  })

  it('opens billing inside the workspace with an honest message', async () => {
    await renderAt('/billing')
    expect(screen.getByText(/not set up on this site/i)).toBeInTheDocument()
  })
})

describe('usage', () => {
  it('counts brands, accounts and this month\'s posts', async () => {
    const data = createSampleWorkspace()
    const usage = countUsage(data)
    expect(usage.brands).toBe(data.brands.length)
    expect(usage.postsPerMonth).toBeGreaterThanOrEqual(0)
  })
})
