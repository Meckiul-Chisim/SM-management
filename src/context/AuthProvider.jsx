import { useCallback, useEffect, useMemo, useState } from 'react'
import { getSupabase, isAuthConfigured } from '../services/supabase.js'
import { authContext } from './authContext.js'

// Keeps track of who is signed in. When Supabase is not configured it does nothing and the
// app behaves as a local-only workspace.
export function AuthProvider({ children }) {
  const configured = isAuthConfigured()
  const [session, setSession] = useState(null)
  const [loading, setLoading] = useState(configured)

  useEffect(() => {
    if (!configured) return undefined
    let unsubscribe = () => {}
    let active = true
    getSupabase().then(async (client) => {
      const { data } = await client.auth.getSession()
      if (!active) return
      setSession(data.session)
      setLoading(false)
      const listener = client.auth.onAuthStateChange((_event, next) => setSession(next))
      unsubscribe = () => listener.data.subscription.unsubscribe()
    })
    return () => {
      active = false
      unsubscribe()
    }
  }, [configured])

  const getToken = useCallback(async () => {
    const client = await getSupabase()
    const { data } = (await client?.auth.getSession()) || { data: {} }
    return data.session?.access_token || ''
  }, [])

  const signIn = useCallback(async (email, password) => {
    const client = await getSupabase()
    const { error } = await client.auth.signInWithPassword({ email, password })
    return { error: error ? error.message : '' }
  }, [])

  const signUp = useCallback(async (email, password) => {
    const client = await getSupabase()
    const { data, error } = await client.auth.signUp({ email, password, options: { emailRedirectTo: `${window.location.origin}/billing` } })
    // With email confirmation on, there is no session until the link in the email is opened.
    return { error: error ? error.message : '', needsConfirmation: !error && !data.session }
  }, [])

  // Sends the person to Google, GitHub etc. and back. Supabase finishes the sign-in on return.
  const signInWithProvider = useCallback(async (provider, next = '/billing') => {
    const client = await getSupabase()
    const { error } = await client.auth.signInWithOAuth({ provider, options: { redirectTo: `${window.location.origin}${next}` } })
    return { error: error ? error.message : '' }
  }, [])

  // Emails a link that opens /reset-password, where a new password can be chosen.
  const resetPassword = useCallback(async (email) => {
    const client = await getSupabase()
    const { error } = await client.auth.resetPasswordForEmail(email, { redirectTo: `${window.location.origin}/reset-password` })
    return { error: error ? error.message : '' }
  }, [])

  const updatePassword = useCallback(async (password) => {
    const client = await getSupabase()
    const { error } = await client.auth.updateUser({ password })
    return { error: error ? error.message : '' }
  }, [])

  const signOut = useCallback(async () => {
    const client = await getSupabase()
    await client?.auth.signOut()
  }, [])

  const value = useMemo(
    () => ({
      configured,
      loading,
      user: session?.user ? { id: session.user.id, email: session.user.email || '' } : null,
      getToken,
      signIn,
      signUp,
      signInWithProvider,
      resetPassword,
      updatePassword,
      signOut,
    }),
    [configured, loading, session, getToken, signIn, signUp, signInWithProvider, resetPassword, updatePassword, signOut],
  )

  return <authContext.Provider value={value}>{children}</authContext.Provider>
}
