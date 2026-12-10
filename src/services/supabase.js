// The browser connection to Supabase (sign-in only). It uses the PUBLIC anon key, which is
// designed to be visible in the page: row-level security in the database decides what a
// signed-in person can read. The secret service key is never used here.
//
// Loaded on demand so people who never sign in do not download the library.

const url = import.meta.env?.VITE_SUPABASE_URL
const anonKey = import.meta.env?.VITE_SUPABASE_ANON_KEY

export const isAuthConfigured = () => Boolean(url && anonKey)

let clientPromise = null

export function getSupabase() {
  if (!isAuthConfigured()) return Promise.resolve(null)
  if (!clientPromise) {
    clientPromise = import('@supabase/supabase-js').then(({ createClient }) =>
      createClient(url, anonKey, { auth: { persistSession: true, autoRefreshToken: true } }),
    )
  }
  return clientPromise
}
