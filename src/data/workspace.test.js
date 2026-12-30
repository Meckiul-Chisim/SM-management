import { describe, expect, it } from 'vitest'
import { buildBackup, backupFilename, parseBackup } from './backup.js'
import { RECOVERY_KEY, STORAGE_KEY } from './constants.js'
import { createSampleWorkspace } from './sampleData.js'
import { loadWorkspace, saveWorkspace } from './storage.js'
import { validateBrand, validatePost, validateInteraction, validateIdea, validateSnippet } from './validators.js'
import { countBrandRecords, countSampleRecords, workspaceReducer } from './workspaceReducer.js'
import { createEmptyWorkspace, normalizeWorkspace } from './workspaceSchema.js'

const NOW = new Date(2026, 9, 23, 12, 0)

function memoryStorage(initial = {}) {
  const map = new Map(Object.entries(initial))
  return {
    getItem: (key) => (map.has(key) ? map.get(key) : null),
    setItem: (key, value) => map.set(key, String(value)),
    map,
  }
}

describe('persistence', () => {
  it('starts with an empty workspace on first visit', () => {
    const { data, notice } = loadWorkspace(memoryStorage(), NOW)
    expect(notice).toBeNull()
    expect(data.brands).toHaveLength(0)
    expect(data.posts).toHaveLength(0)
    expect(data.interactions).toHaveLength(0)
  })

  it('saves and reloads the same workspace', () => {
    const storage = memoryStorage()
    const data = createSampleWorkspace(NOW)
    expect(saveWorkspace(data, storage).ok).toBe(true)
    expect(loadWorkspace(storage, NOW).data.posts).toHaveLength(data.posts.length)
  })

  it('keeps a recovery copy when saved data is corrupt', () => {
    const storage = memoryStorage({ [STORAGE_KEY]: '{not json' })
    const { data, notice } = loadWorkspace(storage, NOW)
    expect(data.brands).toHaveLength(0)
    expect(notice.tone).toBe('warning')
    expect(storage.map.get(RECOVERY_KEY)).toBe('{not json')
  })

  it('reports when storage is unavailable or full', () => {
    expect(loadWorkspace(null, NOW).notice).not.toBeNull()
    const full = { setItem: () => { throw new Error('quota') } }
    expect(saveWorkspace(createSampleWorkspace(NOW), full).ok).toBe(false)
  })
})

describe('brands', () => {
  it('validates and rejects duplicate names', () => {
    const brands = createSampleWorkspace(NOW).brands
    expect(validateBrand({ name: '  ' }).errors.name).toBeTruthy()
    expect(validateBrand({ name: 'northstar studio' }, { brands }).errors.name).toMatch(/already exists/)
    expect(validateBrand({ name: 'Fresh Co', accounts: [{ platform: 'Instagram', handle: ' @fresh ' }] }).values.accounts[0])
      .toEqual({ platform: 'Instagram', handle: '@fresh', connected: false })
  })

  it('deletes a brand but keeps its posts as General by default', () => {
    const data = createSampleWorkspace(NOW)
    const counts = countBrandRecords(data, 'brand-northstar')
    expect(counts.posts).toBe(2)
    const next = workspaceReducer(data, { type: 'brand/delete', id: 'brand-northstar' })
    expect(next.brands.find((brand) => brand.id === 'brand-northstar')).toBeUndefined()
    expect(next.posts).toHaveLength(data.posts.length)
    expect(next.posts.find((post) => post.id === 'post-welcome').brandId).toBe('')
  })

  it('can delete a brand together with its records', () => {
    const data = createSampleWorkspace(NOW)
    const next = workspaceReducer(data, { type: 'brand/delete', id: 'brand-northstar', removeRecords: true })
    expect(next.posts.some((post) => post.brandId === 'brand-northstar')).toBe(false)
    expect(next.posts).toHaveLength(data.posts.length - 2)
  })

  it('removes only sample records', () => {
    let data = createSampleWorkspace(NOW)
    data = workspaceReducer(data, { type: 'post/add', post: { id: 'mine', title: 'Mine', caption: '', brandId: 'brand-sunday', platform: 'Instagram', status: 'Draft', scheduledAt: '' } })
    const next = workspaceReducer(data, { type: 'workspace/removeSample' })
    expect(next.brands).toHaveLength(0)
    expect(next.posts.map((post) => post.id)).toEqual(['mine'])
    expect(next.posts[0].brandId).toBe('')
  })
})

describe('posts', () => {
  it('requires a date for planned posts and rejects impossible dates', () => {
    const base = { title: 'Hi', caption: '', platform: 'Instagram', status: 'Planned' }
    expect(validatePost({ ...base, scheduledAt: '' }).errors.scheduledAt).toBeTruthy()
    expect(validatePost({ ...base, scheduledAt: '2026-02-30T10:00' }).errors.scheduledAt).toBeTruthy()
    expect(validatePost({ ...base, scheduledAt: '2028-02-29T10:00' }).errors).toEqual({})
  })

  it('updates a post and stamps updatedAt', () => {
    const data = createSampleWorkspace(NOW)
    const next = workspaceReducer(data, { type: 'post/update', id: 'post-welcome', changes: { status: 'Ready' }, updatedAt: 'later' })
    const post = next.posts.find((item) => item.id === 'post-welcome')
    expect(post.status).toBe('Ready')
    expect(post.updatedAt).toBe('later')
  })
})

describe('follow-ups', () => {
  it('requires person and message', () => {
    const { errors } = validateInteraction({ person: '', message: '', platform: 'Instagram', status: 'Unread' })
    expect(Object.keys(errors).sort()).toEqual(['message', 'person'])
  })
})

describe('export and import', () => {
  it('round-trips a backup', () => {
    const data = createSampleWorkspace(NOW)
    const result = parseBackup(JSON.stringify(buildBackup(data, NOW)), { now: NOW })
    expect(result.ok).toBe(true)
    expect(result.summary.posts).toBe(data.posts.length)
  })

  it('names backups with the local date', () => {
    expect(backupFilename('My Studio!', new Date(2026, 0, 2, 0, 10))).toBe('my-studio-backup-2026-01-02.json')
    expect(backupFilename('', NOW)).toBe('workspace-backup-2026-10-23.json')
  })

  it.each([
    ['empty file', ''],
    ['not JSON', 'hello'],
    ['array', '[]'],
    ['wrong app', JSON.stringify({ app: 'other', schemaVersion: 1, brands: [], posts: [], interactions: [] })],
    ['newer schema', JSON.stringify({ app: 'haven-social-workspace', schemaVersion: 99, brands: [], posts: [], interactions: [] })],
    ['missing arrays', JSON.stringify({ app: 'haven-social-workspace', schemaVersion: 1, brands: [] })],
  ])('rejects %s', (_label, text) => {
    const result = parseBackup(text, { now: NOW })
    expect(result.ok).toBe(false)
    expect(result.errors.length).toBeGreaterThan(0)
  })

  it('rejects a backup containing a bad record without replacing anything', () => {
    const backup = buildBackup(createSampleWorkspace(NOW), NOW)
    backup.posts[0].platform = 'MySpace'
    expect(parseBackup(JSON.stringify(backup), { now: NOW }).ok).toBe(false)
  })

  it('repairs minor problems and reports them as warnings', () => {
    const backup = buildBackup(createSampleWorkspace(NOW), NOW)
    backup.posts[0].scheduledAt = '2026-13-45T10:00'
    const result = parseBackup(JSON.stringify(backup), { now: NOW })
    expect(result.ok).toBe(true)
    expect(result.warnings.length).toBeGreaterThan(0)
    expect(result.data.posts[0].scheduledAt).toBe('')
  })

  it('never imports connected social accounts', () => {
    const backup = buildBackup(createSampleWorkspace(NOW), NOW)
    backup.brands[0].accounts[0].connected = true
    const result = parseBackup(JSON.stringify(backup), { now: NOW })
    expect(result.data.brands[0].accounts.every((account) => account.connected === false)).toBe(true)
  })
})

describe('normalizeWorkspace', () => {
  it('rejects non-objects', () => {
    expect(normalizeWorkspace(null).data).toBeNull()
  })
})

describe('optional sample data', () => {
  it('is added next to real content without replacing it, and only once', () => {
    const mine = { ...createEmptyWorkspace(), brands: [{ id: 'mine', name: 'My brand', industry: '', color: '#000000', accounts: [], createdAt: '2026-01-01T00:00:00.000Z', isSample: false }] }
    const once = workspaceReducer(mine, { type: 'workspace/addSample', sample: createSampleWorkspace() })
    expect(once.brands.some((b) => b.id === 'mine')).toBe(true)
    expect(countSampleRecords(once)).toBeGreaterThan(0)
    expect(workspaceReducer(once, { type: 'workspace/addSample', sample: createSampleWorkspace() })).toBe(once)
    const removed = workspaceReducer(once, { type: 'workspace/removeSample' })
    expect(removed.brands.map((b) => b.id)).toEqual(['mine'])
  })
})

describe('idea bank', () => {
  const idea = { id: 'i1', title: 'Reel: weekly planning', notes: 'hook first', brandId: '', platform: 'Instagram', createdAt: NOW.toISOString() }

  it('treats a workspace saved before ideas existed as having none', () => {
    const { data, errors } = normalizeWorkspace({ brands: [], posts: [], interactions: [] }, { now: NOW })
    expect(errors).toEqual([])
    expect(data.ideas).toEqual([])
  })

  it('keeps ideas through a backup export and import', () => {
    const start = { ...createEmptyWorkspace(), ideas: [idea] }
    const result = parseBackup(JSON.stringify(buildBackup(start, NOW)), { now: NOW })
    expect(result.ok).toBe(true)
    expect(result.data.ideas).toEqual([idea])
    expect(result.summary.ideas).toBe(1)
  })

  it('rejects an idea without a title and repairs a missing brand', () => {
    const { data, errors, warnings } = normalizeWorkspace(
      { brands: [], posts: [], interactions: [], ideas: [{ ...idea, id: 'i2', title: '' }, { ...idea, brandId: 'gone', platform: 'Nope' }] },
      { now: NOW },
    )
    expect(errors.some((message) => message.includes('title is missing'))).toBe(true)
    expect(data.ideas).toHaveLength(1)
    expect(data.ideas[0].brandId).toBe('')
    expect(data.ideas[0].platform).toBe('')
    expect(warnings.some((message) => message.includes('brand no longer exists'))).toBe(true)
  })

  it('validates the form values', () => {
    expect(validateIdea({ title: '  ' }).errors.title).toBeTruthy()
    const ok = validateIdea({ title: ' Idea ', notes: '', brandId: 'b', platform: 'Mastodon' })
    expect(ok.errors).toEqual({})
    expect(ok.values).toEqual({ title: 'Idea', notes: '', brandId: 'b', platform: '' })
  })

  it('adds, deletes and detaches ideas with their brand', () => {
    let state = { ...createEmptyWorkspace(), brands: [{ id: 'b1', name: 'B' }] }
    state = workspaceReducer(state, { type: 'idea/add', idea: { ...idea, brandId: 'b1' } })
    expect(state.ideas).toHaveLength(1)
    const kept = workspaceReducer(state, { type: 'brand/delete', id: 'b1' })
    expect(kept.ideas[0].brandId).toBe('')
    const removed = workspaceReducer(state, { type: 'brand/delete', id: 'b1', removeRecords: true })
    expect(removed.ideas).toHaveLength(0)
    expect(workspaceReducer(state, { type: 'idea/delete', id: 'i1' }).ideas).toHaveLength(0)
  })

  it('is untouched by adding or removing sample data', () => {
    let state = { ...createEmptyWorkspace(), ideas: [idea] }
    state = workspaceReducer(state, { type: 'workspace/addSample', sample: createSampleWorkspace(NOW) })
    state = workspaceReducer(state, { type: 'workspace/removeSample' })
    expect(state.ideas).toEqual([idea])
  })
})

describe('snippet library', () => {
  const snippet = { id: 's1', name: 'Coding hashtags', text: '#coding #startup', kind: 'Hashtags', createdAt: NOW.toISOString() }

  it('treats older data as having no snippets', () => {
    const { data, errors } = normalizeWorkspace({ brands: [], posts: [], interactions: [] }, { now: NOW })
    expect(errors).toEqual([])
    expect(data.snippets).toEqual([])
  })

  it('keeps snippets through a backup and falls back to "Other" for an unknown type', () => {
    const start = { ...createEmptyWorkspace(), snippets: [snippet, { ...snippet, id: 's2', kind: 'Weird' }] }
    const result = parseBackup(JSON.stringify(buildBackup(start, NOW)), { now: NOW })
    expect(result.ok).toBe(true)
    expect(result.data.snippets.map((item) => item.kind)).toEqual(['Hashtags', 'Other'])
    expect(result.summary.snippets).toBe(2)
  })

  it('rejects a snippet with no name or text', () => {
    const { data, errors } = normalizeWorkspace(
      { brands: [], posts: [], interactions: [], snippets: [{ ...snippet, name: '' }, { ...snippet, id: 's3', text: '' }, snippet] },
      { now: NOW },
    )
    expect(errors).toHaveLength(2)
    expect(data.snippets).toHaveLength(1)
  })

  it('validates form values', () => {
    expect(validateSnippet({ name: '', text: '' }).errors).toHaveProperty('name')
    expect(validateSnippet({ name: 'A', text: '' }).errors).toHaveProperty('text')
    expect(validateSnippet({ name: ' A ', text: ' #x ', kind: 'Nope' }).values).toEqual({ name: 'A', text: '#x', kind: 'Other' })
  })

  it('adds and deletes, and survives sample data changes', () => {
    let state = workspaceReducer(createEmptyWorkspace(), { type: 'snippet/add', snippet })
    expect(state.snippets).toHaveLength(1)
    state = workspaceReducer(state, { type: 'workspace/addSample', sample: createSampleWorkspace(NOW) })
    state = workspaceReducer(state, { type: 'workspace/removeSample' })
    expect(state.snippets).toEqual([snippet])
    expect(workspaceReducer(state, { type: 'snippet/delete', id: 's1' }).snippets).toHaveLength(0)
  })
})

describe('Instagram link on a post', () => {
  const withPost = (instagram) => normalizeWorkspace({ brands: [], interactions: [], posts: [{ id: 'p1', title: 'Reel', platform: 'Instagram', status: 'Published', caption: 'Hi', instagram }] }, { now: new Date('2026-12-30T10:00:00Z') }).data.posts[0]
  it('keeps a real Instagram link and drops anything else', () => {
    const kept = withPost({ url: 'https://www.instagram.com/reel/abc/', mediaId: '123', postedAt: '2026-12-30T10:00:00.000Z' })
    expect(kept.instagram).toEqual({ url: 'https://www.instagram.com/reel/abc/', mediaId: '123', postedAt: '2026-12-30T10:00:00.000Z' })
    expect(withPost({ url: 'https://evil.example/x', mediaId: '1' }).instagram).toBeUndefined()
    expect(withPost('nope').instagram).toBeUndefined()
  })
})
