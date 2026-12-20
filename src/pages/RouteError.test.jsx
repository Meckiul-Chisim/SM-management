import { describe, expect, it } from 'vitest'
import { render, screen } from '@testing-library/react'
import { createMemoryRouter, RouterProvider } from 'react-router-dom'
import RouteError from './RouteError.jsx'

function renderWithError(error) {
  const router = createMemoryRouter([{ path: '/', element: <p>ok</p>, loader: () => { throw error }, errorElement: <RouteError /> }])
  return render(<RouterProvider router={router} />)
}

describe('route error page', () => {
  it('says TSOMA was updated when a page file failed to load', async () => {
    renderWithError(new TypeError('Failed to fetch dynamically imported module: /assets/x.js'))
    expect(await screen.findByRole('heading', { name: 'TSOMA was updated' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /reload/i })).toBeInTheDocument()
  })
  it('keeps the general message for other errors', async () => {
    renderWithError(new Error('boom'))
    expect(await screen.findByRole('heading', { name: 'Something went wrong' })).toBeInTheDocument()
  })
})
