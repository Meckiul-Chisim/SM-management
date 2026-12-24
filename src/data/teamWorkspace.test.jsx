import { beforeEach, describe, expect, it, vi } from 'vitest'
import { act, render, screen, waitFor } from '@testing-library/react'
import { authContext } from '../context/authContext.js'
import { TeamContext } from '../context/teamContext.js'
import { WorkspaceProvider } from '../context/WorkspaceProvider.jsx'
import { useWorkspace } from '../hooks/useWorkspace.js'

vi.mock('../services/mediaStore.js', () => ({ getMediaFile: vi.fn(), saveMediaFile: vi.fn() }))
vi.mock('../services/remoteMedia.js', () => ({ downloadRemoteFile: vi.fn(async () => null), setMediaScope: vi.fn() }))

// Stand-ins for the two tables, keyed by the column each one uses.
const tables = { workspaces: new Map(), team_workspaces: new Map() }
const columns = { workspaces: 'user_id', team_workspaces: 'team_id' }
function fakeClient() {
  return {
    from: (name) => {
      const filters = {}
      let patch = null
      let inserted = null
      const key = () => filters[columns[name]]
      const query = {
        select: () => query,
        eq: (column, value) => { filters[column] = value; return query },
        maybeSingle: async () => ({ data: tables[name].get(key()) || null, error: null }),
        insert: (row) => { inserted = row; return query },
        update: (values) => { patch = values; return query },
        then: (resolve) => {
          if (inserted) { tables[name].set(inserted[columns[name]], { ...inserted }); return resolve({ data: null, error: null }) }
          const row = tables[name].get(key())
          if (patch && row && String(row.revision) === String(filters.revision)) {
            tables[name].set(key(), { ...row, ...patch })
            return resolve({ data: [{ revision: patch.revision }], error: null })
          }
          return resolve({ data: [], error: null })
        },
      }
      return query
    },
  }
}
vi.mock('../services/supabase.js', () => ({ getSupabase: async () => fakeClient(), isAuthConfigured: () => true }))

const empty = { brands: [], posts: [], interactions: [] }
beforeEach(() => {
  window.localStorage.clear()
  tables.workspaces.clear()
  tables.team_workspaces.clear()
  tables.workspaces.set('maya', { data: { ...empty, brands: [] }, revision: 1 })
  tables.team_workspaces.set('team-1', { data: { ...empty, brands: [{ id: 'b1', name: 'Team brand', accounts: [], tags: [], createdAt: '2026-01-01T00:00:00.000Z' }] }, revision: 1 })
})

function Probe() {
  const { data, status, readOnly, notice, addBrand } = useWorkspace()
  return (
    <div>
      <p data-testid="status">{status}</p>
      <p data-testid="brands">{data.brands.map((brand) => brand.name).join(',')}</p>
      <p data-testid="readonly">{String(readOnly)}</p>
      <p data-testid="notice">{notice?.message || ''}</p>
      <button onClick={() => addBrand({ name: 'Added', accounts: [], tags: [] })}>add</button>
    </div>
  )
}

const auth = { configured: true, loading: false, user: { id: 'maya', email: 'maya@example.com' }, getToken: async () => 't' }
const teams = (role) => ({ teams: [{ id: 'team-1', role }], settled: true, error: '', activeTeam: { id: 'team-1', role }, activeTeamId: 'team-1', setActiveTeamId: () => {}, refresh: async () => {} })
const renderIn = (value) => render(<authContext.Provider value={auth}><TeamContext.Provider value={value}><WorkspaceProvider><Probe /></WorkspaceProvider></TeamContext.Provider></authContext.Provider>)

describe('team workspace', () => {
  it('opens the team workspace and saves edits to it, not to the personal one', async () => {
    renderIn(teams('editor'))
    await waitFor(() => expect(screen.getByTestId('status')).toHaveTextContent('ready'))
    expect(screen.getByTestId('brands')).toHaveTextContent('Team brand')
    act(() => screen.getByText('add').click())
    await waitFor(() => expect(tables.team_workspaces.get('team-1').data.brands).toHaveLength(2), { timeout: 3000 })
    expect(tables.workspaces.get('maya').data.brands).toHaveLength(0)
  })

  it('lets a viewer read, but ignores their edits and saves nothing', async () => {
    renderIn(teams('viewer'))
    await waitFor(() => expect(screen.getByTestId('status')).toHaveTextContent('ready'))
    expect(screen.getByTestId('readonly')).toHaveTextContent('true')
    act(() => screen.getByText('add').click())
    expect(screen.getByTestId('brands')).toHaveTextContent('Team brand')
    expect(screen.getByTestId('brands')).not.toHaveTextContent('Added')
    expect(screen.getByTestId('notice')).toHaveTextContent(/view-only/)
    await new Promise((resolve) => setTimeout(resolve, 1000))
    expect(tables.team_workspaces.get('team-1').revision).toBe(1)
  })

  it('shows the personal workspace when no team is open', async () => {
    renderIn({ ...teams('editor'), activeTeam: null, activeTeamId: '' })
    await waitFor(() => expect(screen.getByTestId('status')).toHaveTextContent('ready'))
    expect(screen.getByTestId('brands')).toBeEmptyDOMElement()
    expect(screen.getByTestId('readonly')).toHaveTextContent('false')
  })

  it('waits for the team list before opening any workspace', async () => {
    renderIn({ ...teams('editor'), settled: false })
    await new Promise((resolve) => setTimeout(resolve, 200))
    expect(screen.getByTestId('status')).toHaveTextContent('loading')
  })
})

describe('approvals survive loading', () => {
  it('keeps a post approval when the team workspace is loaded', async () => {
    tables.team_workspaces.set('team-1', { revision: 1, data: { ...empty, posts: [{ id: 'p1', title: 'Launch', caption: 'x', platform: 'YouTube', status: 'Draft', createdAt: '2026-12-01T00:00:00.000Z', updatedAt: '2026-12-01T00:00:00.000Z', approval: { state: 'approved', by: 'a@x.test', at: '2026-12-02T00:00:00.000Z' } }] } })
    function Posts() { const { data, status } = useWorkspace(); return <p data-testid="p">{status}:{data.posts[0]?.approval?.state}</p> }
    render(<authContext.Provider value={auth}><TeamContext.Provider value={teams('editor')}><WorkspaceProvider><Posts /></WorkspaceProvider></TeamContext.Provider></authContext.Provider>)
    await waitFor(() => expect(screen.getByTestId('p')).toHaveTextContent('ready:approved'))
  })
})
