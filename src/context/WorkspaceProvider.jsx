import { useCallback, useEffect, useMemo, useReducer, useRef, useState } from 'react'
import { STORAGE_KEY } from '../data/constants.js'
import { createSampleWorkspace } from '../data/sampleData.js'
import { createRemoteWorkspace, fetchRemoteWorkspace, saveRemoteWorkspace, teamScope } from '../data/remoteWorkspace.js'
import { getBrowserStorage, loadWorkspace, saveWorkspace } from '../data/storage.js'
import { workspaceReducer } from '../data/workspaceReducer.js'
import { createEmptyWorkspace, normalizeWorkspace } from '../data/workspaceSchema.js'
import { useAuth } from '../hooks/useAuth.js'
import { useTeams } from '../hooks/useTeams.js'
import { getSupabase } from '../services/supabase.js'
import { getMediaFile, saveMediaFile } from '../services/mediaStore.js'
import { downloadRemoteFile, setMediaScope } from '../services/remoteMedia.js'
import { createId } from '../utils/id.js'
import { WorkspaceContext } from './workspaceContext.js'

// Holds the workspace, saves every change to localStorage, and keeps other open
// tabs in step. Pages never touch storage directly; they call the actions below.
//
// With accounts switched on, the workspace lives in the database under the signed-in
// account instead (see the "account mode" effects below) and starts empty.
export function WorkspaceProvider({ children }) {
  const { configured: remote, user, loading: authLoading } = useAuth()
  const userId = user?.id || ''
  // A person can open their personal workspace or a team's shared one. Viewers can read a team
  // workspace but not change it (the database refuses their saves too).
  const { settled: teamsSettled, activeTeam } = useTeams()
  const teamId = activeTeam?.id || ''
  const readOnly = Boolean(teamId) && activeTeam.role === 'viewer'
  const scope = teamId ? teamScope(teamId) : userId
  const [initial] = useState(() => (remote ? { data: createEmptyWorkspace(), notice: null } : loadWorkspace()))
  const [data, dispatch] = useReducer(workspaceReducer, initial.data)
  const [notice, setNotice] = useState(initial.notice)
  const [saveFailed, setSaveFailed] = useState(false)
  const [status, setStatus] = useState(remote ? 'loading' : 'ready') // loading | ready | error
  const [loadError, setLoadError] = useState('')
  const revision = useRef(0)
  const synced = useRef(null) // the workspace last known to match the database

  // The last workspace that is known to match storage. When loading produced a warning
  // (damaged or unavailable storage) the loaded data is NOT written straight back, so a
  // damaged save is never overwritten before the person has seen the warning. Otherwise
  // the first visit stores the sample workspace right away.
  const lastSaved = useRef(initial.notice ? initial.data : null)

  useEffect(() => {
    if (remote || data === lastSaved.current) return
    lastSaved.current = data
    setSaveFailed(!saveWorkspace(data).ok)
  }, [data, remote])

  // ---- Account mode: load this person's workspace from the database -------------------
  useEffect(() => {
    if (!remote) return undefined
    synced.current = null
    dispatch({ type: 'workspace/replace', data: createEmptyWorkspace() })
    if (!userId) {
      setStatus(authLoading ? 'loading' : 'ready')
      return undefined
    }
    setStatus('loading')
    // Wait until the person's teams are known, so the right workspace opens the first time.
    if (!teamsSettled) return undefined
    let cancelled = false

    async function load() {
      // Attached files are looked up in the folder of the workspace being opened.
      setMediaScope(teamId)
      try {
        const client = await getSupabase()
        let row = await fetchRemoteWorkspace(client, scope)
        let message = ''
        if (!row && teamId) throw new Error('This team workspace could not be found.')
        if (!row) {
          // First sign-in. If this browser already holds a workspace the person built, bring
          // their own records along; the sample records are left behind.
          const local = workspaceReducer(loadWorkspace().data, { type: 'workspace/removeSample' })
          const hasOwnWork = local.brands.length + local.posts.length + local.interactions.length + local.ideas.length + local.snippets.length > 0
          const start = hasOwnWork ? local : createEmptyWorkspace()
          // Workspace records can be copied from this browser, but attached Blobs live
          // separately in IndexedDB. Move those files into this account's private bucket
          // before creating the remote workspace, otherwise posts show a filename while
          // the actual file cannot be retrieved.
          let migratedMedia = 0
          let unavailableMedia = 0
          if (hasOwnWork) {
            for (const post of start.posts) {
              const media = post.media
              if (!media?.id) continue
              try {
                const alreadyRemote = await downloadRemoteFile(media.id)
                if (alreadyRemote) continue
                const localFile = await getMediaFile(media.id)
                if (!localFile) { unavailableMedia += 1; continue }
                await saveMediaFile(media.id, localFile)
                migratedMedia += 1
              } catch {
                unavailableMedia += 1
              }
            }
          }
          const created = await createRemoteWorkspace(client, userId, start)
          row = created.conflict ? await fetchRemoteWorkspace(client, userId) : { data: start, revision: 1 }
          if (hasOwnWork && !created.conflict) {
            message = 'We copied the workspace from this browser into your account.'
            if (migratedMedia) message += ` ${migratedMedia} attached file(s) were moved to private account storage.`
            if (unavailableMedia) message += ` ${unavailableMedia} attachment(s) could not be found or copied; reattach those files if you still need them.`
          }
        }
        // Also repair already-existing account workspaces. Earlier account imports could
        // copy post metadata without moving the actual IndexedDB Blob into cloud storage.
        // (Personal workspaces only: a team's files are not in this browser.)
        for (const post of teamId ? [] : row.data?.posts || []) {
          const media = post.media
          if (!media?.id) continue
          try {
            const alreadyRemote = await downloadRemoteFile(media.id)
            if (alreadyRemote) continue
            const localFile = await getMediaFile(media.id)
            if (localFile) await saveMediaFile(media.id, localFile)
          } catch {
            // Keep the workspace available; the UI will explain if an attachment is missing.
          }
        }
        const { data: next } = normalizeWorkspace(row.data, { now: new Date() })
        if (!next) throw new Error('Unreadable workspace')
        if (cancelled) return
        revision.current = row.revision
        synced.current = next
        dispatch({ type: 'workspace/replace', data: next })
        if (message) setNotice({ tone: 'info', message })
        setStatus('ready')
      } catch (failure) {
        if (cancelled) return
        setLoadError(failure?.message || 'Unknown error')
        setStatus('error')
      }
    }
    load()
    return () => { cancelled = true }
  }, [remote, userId, authLoading, teamsSettled, teamId]) // eslint-disable-line react-hooks/exhaustive-deps -- scope is derived from userId and teamId

  // ---- Account mode: save changes shortly after they happen ---------------------------
  useEffect(() => {
    if (!remote || status !== 'ready' || !userId || readOnly || data === synced.current || synced.current === null) return undefined
    const timer = setTimeout(async () => {
      try {
        const client = await getSupabase()
        const result = await saveRemoteWorkspace(client, scope, data, revision.current)
        if (result.conflict) {
          // Another device saved first. Take its version rather than overwrite it.
          const latest = await fetchRemoteWorkspace(client, scope)
          const { data: next } = normalizeWorkspace(latest.data, { now: new Date() })
          revision.current = latest.revision
          synced.current = next
          dispatch({ type: 'workspace/replace', data: next })
          setNotice({ tone: 'warning', message: 'Your workspace was changed on another device, so it was reloaded. Your last edit was not saved.' })
          return
        }
        revision.current = result.revision
        synced.current = data
        setSaveFailed(false)
      } catch (failure) {
        if (/approval_forbidden|approval_required|self_approval/.test(failure?.message || '')) {
          try {
            const client = await getSupabase()
            const latest = await fetchRemoteWorkspace(client, scope)
            const { data: next } = normalizeWorkspace(latest.data, { now: new Date() })
            revision.current = latest.revision
            synced.current = next
            dispatch({ type: 'workspace/replace', data: next })
            const text = failure?.message || ''
            const message = /self_approval/.test(text)
              ? 'Someone else has to approve a post you submitted, so that change was not saved.'
              : /approval_required/.test(text)
                ? 'This team needs a post approved before it is Ready or Planned, so that change was not saved.'
                : 'Only an approver or the team owner can approve a post or request changes, so that change was not saved.'
            setNotice({ tone: 'warning', message })
            return
          } catch {
            // Fall through to the generic save warning.
          }
        }
        if (/plan_limit/.test(failure?.message || '')) {
          // The database refused a change that goes over the plan. Show what is really saved
          // instead of leaving an unsaved over-limit change on screen.
          try {
            const client = await getSupabase()
            const latest = await fetchRemoteWorkspace(client, scope)
            const { data: next } = normalizeWorkspace(latest.data, { now: new Date() })
            revision.current = latest.revision
            synced.current = next
            dispatch({ type: 'workspace/replace', data: next })
            setNotice({
              tone: 'warning',
              message: teamId
                ? 'That change goes over the team owner’s plan limit, so it was not saved.'
                : 'That change goes over your plan’s limit, so it was not saved. Open Billing to see your plan and upgrade.',
            })
            return
          } catch {
            // Fall through to the generic save warning.
          }
        }
        setSaveFailed(true)
      }
    }, 700)
    return () => clearTimeout(timer)
  }, [remote, status, userId, data, readOnly]) // eslint-disable-line react-hooks/exhaustive-deps -- scope is derived from userId and teamId

  // Another tab changed the workspace: adopt its version instead of overwriting it later.
  useEffect(() => {
    if (remote) return undefined
    function onStorage(event) {
      if (event.key !== STORAGE_KEY || event.storageArea !== getBrowserStorage()) return
      const { data: next } = loadWorkspace()
      lastSaved.current = next
      dispatch({ type: 'workspace/replace', data: next })
    }
    window.addEventListener('storage', onStorage)
    return () => window.removeEventListener('storage', onStorage)
  }, [remote])

  // A viewer's edits are ignored, with a short explanation, instead of piling up unsaved.
  const readOnlyRef = useRef(false)
  readOnlyRef.current = readOnly
  const guarded = useCallback((action) => {
    if (readOnlyRef.current) {
      setNotice({ tone: 'info', message: 'You have view-only access to this team workspace, so changes are not saved. Ask the owner for the editor role.' })
      return
    }
    dispatch(action)
  }, [])

  const actions = useMemo(() => ({
    renameWorkspace: (name) => guarded({ type: 'workspace/rename', name }),
    replaceWorkspace: (next) => guarded({ type: 'workspace/replace', data: next }),
    clearWorkspace: () => guarded({ type: 'workspace/clear' }),
    removeSampleData: () => guarded({ type: 'workspace/removeSample' }),
    addSampleData: () => guarded({ type: 'workspace/addSample', sample: createSampleWorkspace() }),

    addBrand(values) {
      const id = createId()
      guarded({ type: 'brand/add', brand: { ...values, id, createdAt: new Date().toISOString(), isSample: false } })
      return id
    },
    updateBrand: (id, changes) => guarded({ type: 'brand/update', id, changes }),
    deleteBrand: (id, { removeRecords = false } = {}) => guarded({ type: 'brand/delete', id, removeRecords }),

    addPost(values) {
      const id = createId()
      const now = new Date().toISOString()
      guarded({ type: 'post/add', post: { ...values, id, createdAt: now, updatedAt: now, isSample: false } })
      return id
    },
    updatePost: (id, changes) => guarded({ type: 'post/update', id, changes, updatedAt: new Date().toISOString() }),
    deletePost: (id) => guarded({ type: 'post/delete', id }),
    // Puts back a record that was just deleted (the Undo button), with its original id.
    restorePost: (post) => guarded({ type: 'post/add', post }),
    duplicatePost(post) {
      const id = createId()
      const now = new Date().toISOString()
      guarded({
        type: 'post/add',
        // A copy never shares the original's attached file or a legacy video link.
        post: { ...post, id, title: `${post.title} (copy)`, status: 'Draft', scheduledAt: '', media: undefined, youtube: undefined, createdAt: now, updatedAt: now, isSample: false },
      })
      return id
    },

    addInteraction(values) {
      const id = createId()
      guarded({ type: 'interaction/add', interaction: { ...values, id, createdAt: new Date().toISOString(), isSample: false } })
      return id
    },
    updateInteraction: (id, changes) => guarded({ type: 'interaction/update', id, changes }),
    deleteInteraction: (id) => guarded({ type: 'interaction/delete', id }),
    restoreInteraction: (interaction) => guarded({ type: 'interaction/add', interaction }),

    addIdea(values) {
      const id = createId()
      guarded({ type: 'idea/add', idea: { ...values, id, createdAt: new Date().toISOString() } })
      return id
    },
    // Also used by Undo, which passes the original idea back with its id.
    restoreIdea: (idea) => guarded({ type: 'idea/add', idea }),
    deleteIdea: (id) => guarded({ type: 'idea/delete', id }),

    addSnippet(values) {
      const id = createId()
      guarded({ type: 'snippet/add', snippet: { ...values, id, createdAt: new Date().toISOString() } })
      return id
    },
    restoreSnippet: (snippet) => guarded({ type: 'snippet/add', snippet }),
    deleteSnippet: (id) => guarded({ type: 'snippet/delete', id }),
  }), [guarded])

  const dismissNotice = useCallback(() => setNotice(null), [])

  const value = useMemo(
    () => ({ data, notice, dismissNotice, saveFailed, status, loadError, remote, readOnly, teamId, ...actions }),
    [data, notice, dismissNotice, saveFailed, status, loadError, remote, readOnly, teamId, actions],
  )

  return <WorkspaceContext.Provider value={value}>{children}</WorkspaceContext.Provider>
}
