import { beforeEach, describe, expect, it, vi } from 'vitest'

// Stand-in for the Supabase storage bucket, keyed by file path.
const files = new Map()
const client = {
  auth: { getSession: async () => ({ data: { session: { user: { id: 'user-a' } } } }) },
  storage: {
    from: () => ({
      upload: async (path, file) => (files.has(path) ? { error: { message: 'exists' } } : (files.set(path, file), { error: null })),
      download: async (path) => (files.has(path) ? { data: files.get(path), error: null } : { data: null, error: { message: 'not found' } }),
      remove: async (paths) => { paths.forEach((p) => files.delete(p)); return { error: null } },
      createSignedUrl: async (path) => ({ data: { signedUrl: `https://signed.example/${path}` }, error: null }),
    }),
  },
}

vi.mock('./supabase.js', () => ({ isAuthConfigured: () => true, getSupabase: async () => client }))

const { saveMediaFile, getMediaFile, deleteMediaFile, getMediaUrl } = await import('./mediaStore.js')

describe('account media storage', () => {
  beforeEach(() => files.clear())

  it('stores files inside the signed-in person’s own folder', async () => {
    const file = new Blob(['x'], { type: 'image/png' })
    await saveMediaFile('m1', file)
    expect([...files.keys()]).toEqual(['user-a/m1'])
    expect(await getMediaFile('m1')).toBe(file)
  })

  it('refuses files over 50 MB before uploading', async () => {
    const big = { size: 51 * 1024 * 1024, type: 'video/mp4' }
    await expect(saveMediaFile('m2', big)).rejects.toThrow('50 MB')
    expect(files.size).toBe(0)
  })

  it('deletes a file and gives a private temporary link', async () => {
    await saveMediaFile('m3', new Blob(['x'], { type: 'image/png' }))
    expect(await getMediaUrl('m3')).toBe('https://signed.example/user-a/m3')
    await deleteMediaFile('m3')
    expect(files.size).toBe(0)
  })
})
