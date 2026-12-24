import { beforeEach, describe, expect, it, vi } from 'vitest'
import { act, render, screen, waitFor } from '@testing-library/react'
import { authContext } from '../context/authContext.js'
import { WorkspaceProvider } from '../context/WorkspaceProvider.jsx'
import { useWorkspace } from '../hooks/useWorkspace.js'
import { createRemoteWorkspace, fetchRemoteWorkspace, saveRemoteWorkspace } from './remoteWorkspace.js'
import { STORAGE_KEY } from './constants.js'
import { createSampleWorkspace } from './sampleData.js'
import { createEmptyWorkspace } from './workspaceSchema.js'

const mediaMocks = vi.hoisted(() => ({
  getMediaFile: vi.fn(),
  saveMediaFile: vi.fn(),
  downloadRemoteFile: vi.fn(),
}))
vi.mock('../services/mediaStore.js', () => ({
  getMediaFile: mediaMocks.getMediaFile,
  saveMediaFile: mediaMocks.saveMediaFile,
}))
vi.mock('../services/remoteMedia.js', () => ({
  downloadRemoteFile: mediaMocks.downloadRemoteFile,
  setMediaScope: vi.fn(),
}))

// A tiny in-memory stand-in for the Supabase "workspaces" table, with the revision rule.
const table = new Map()
function fakeClient() {
  return {
    from: () => {
      const filters = {}
      let patch = null
      let inserted = null
      const query = {
        select: () => query,
        eq: (column, value) => { filters[column] = value; return query },
        maybeSingle: async () => ({ data: table.get(filters.user_id) || null, error: null }),
        insert: (row) => { inserted = row; return query },
        update: (values) => { patch = values; return query },
        then: (resolve) => {
          if (inserted) {
            if (table.has(inserted.user_id)) return resolve({ data: null, error: { code: '23505', message: 'duplicate' } })
            table.set(inserted.user_id, { ...inserted })
            return resolve({ data: null, error: null })
          }
          const row = table.get(filters.user_id)
          if (patch && row && String(row.revision) === String(filters.revision)) {
            table.set(filters.user_id, { ...row, ...patch })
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

beforeEach(() => { table.clear(); window.localStorage.clear(); vi.clearAllMocks(); mediaMocks.downloadRemoteFile.mockResolvedValue(null); mediaMocks.getMediaFile.mockResolvedValue(null); mediaMocks.saveMediaFile.mockResolvedValue(undefined) })

describe('remote workspace functions', () => {
  it('creates once, then saves only from the latest revision', async () => {
    const client = fakeClient()
    expect(await fetchRemoteWorkspace(client, 'u1')).toBeNull()
    expect(await createRemoteWorkspace(client, 'u1', createEmptyWorkspace())).toEqual({ revision: 1 })
    expect(await createRemoteWorkspace(client, 'u1', createEmptyWorkspace())).toEqual({ conflict: true })
    expect(await saveRemoteWorkspace(client, 'u1', createEmptyWorkspace(), 1)).toEqual({ revision: 2 })
    expect(await saveRemoteWorkspace(client, 'u1', createEmptyWorkspace(), 1)).toEqual({ conflict: true })
  })
})

function Probe() {
  const { data, status, addBrand } = useWorkspace()
  return (
    <div>
      <p data-testid="status">{status}</p>
      <p data-testid="brands">{data.brands.length}</p>
      <button onClick={() => addBrand({ name: 'Acme', accounts: [], tags: [] })}>add</button>
    </div>
  )
}

const account = (id) => ({ configured: true, loading: false, user: { id, email: `${id}@example.com` }, getToken: async () => 't' })
const renderFor = (id) => render(
  <authContext.Provider value={account(id)}><WorkspaceProvider><Probe /></WorkspaceProvider></authContext.Provider>,
)

describe('account workspace', () => {
  it('starts a new account empty, with no sample data', async () => {
    renderFor('new-user')
    await waitFor(() => expect(screen.getByTestId('status')).toHaveTextContent('ready'))
    expect(screen.getByTestId('brands')).toHaveTextContent('0')
    expect(table.get('new-user').revision).toBe(1)
  })

  it('saves edits to the database and loads them again on the next visit', async () => {
    const first = renderFor('maya')
    await waitFor(() => expect(screen.getByTestId('status')).toHaveTextContent('ready'))
    act(() => screen.getByText('add').click())
    await waitFor(() => expect(table.get('maya').data.brands).toHaveLength(1), { timeout: 3000 })
    first.unmount()

    renderFor('maya')
    await waitFor(() => expect(screen.getByTestId('brands')).toHaveTextContent('1'))
  })

  it("never shows one account's data to another", async () => {
    const first = renderFor('maya')
    await waitFor(() => expect(screen.getByTestId('status')).toHaveTextContent('ready'))
    act(() => screen.getByText('add').click())
    await waitFor(() => expect(table.get('maya')?.data.brands).toHaveLength(1), { timeout: 3000 })
    first.unmount()

    renderFor('sam')
    await waitFor(() => expect(screen.getByTestId('status')).toHaveTextContent('ready'))
    expect(screen.getByTestId('brands')).toHaveTextContent('0')
  })



  it('repairs missing cloud files for an already-existing account workspace', async () => {
    const workspace = {
      ...createEmptyWorkspace(),
      posts: [{ id: 'existing-post', title: 'Video', platform: 'YouTube', status: 'Ready', media: { id: 'legacy-video', name: 'clip.mp4', type: 'video/mp4', size: 3 } }],
    }
    table.set('existing-user', { user_id: 'existing-user', data: workspace, revision: 2 })
    const video = new Blob(['mp4'], { type: 'video/mp4' })
    mediaMocks.getMediaFile.mockResolvedValue(video)
    renderFor('existing-user')
    await waitFor(() => expect(screen.getByTestId('status')).toHaveTextContent('ready'))
    expect(mediaMocks.downloadRemoteFile).toHaveBeenCalledWith('legacy-video')
    expect(mediaMocks.getMediaFile).toHaveBeenCalledWith('legacy-video')
    expect(mediaMocks.saveMediaFile).toHaveBeenCalledWith('legacy-video', video)
  })

  it('migrates attached local video files into private account storage on first sign-in', async () => {
    const sample = createSampleWorkspace()
    const mine = {
      ...sample,
      brands: [{ id: 'mine', name: 'Mine', isSample: false }],
      posts: [{ ...sample.posts[0], id: 'post-1', isSample: false, media: { id: 'video-1', name: 'clip.mp4', type: 'video/mp4', size: 3 } }],
    }
    const video = new Blob(['mp4'], { type: 'video/mp4' })
    mediaMocks.getMediaFile.mockResolvedValue(video)
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(mine))
    renderFor('video-user')
    await waitFor(() => expect(screen.getByTestId('status')).toHaveTextContent('ready'))
    expect(mediaMocks.downloadRemoteFile).toHaveBeenCalledWith('video-1')
    expect(mediaMocks.getMediaFile).toHaveBeenCalledWith('video-1')
    expect(mediaMocks.saveMediaFile).toHaveBeenCalledWith('video-1', video)
    expect(table.get('video-user').data.posts[0].media.name).toBe('clip.mp4')
  })

  it('brings over work from this browser on first sign-in but leaves sample data behind', async () => {
    const sample = createSampleWorkspace()
    const mine = { ...sample, brands: [...sample.brands, { ...sample.brands[0], id: 'mine', name: 'Mine', isSample: false }] }
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(mine))
    renderFor('lee')
    await waitFor(() => expect(screen.getByTestId('status')).toHaveTextContent('ready'))
    expect(screen.getByTestId('brands')).toHaveTextContent('1')
    expect(table.get('lee').data.brands.map((brand) => brand.name)).toEqual(['Mine'])
  })
})
