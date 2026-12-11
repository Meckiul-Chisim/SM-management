// Reads and writes one person's workspace in the database. `client` is the Supabase browser
// client; the database's row-level security limits every call to the signed-in person's row.

export async function fetchRemoteWorkspace(client, userId) {
  const { data, error } = await client.from('workspaces').select('data, revision').eq('user_id', userId).maybeSingle()
  if (error) throw new Error(error.message)
  return data ? { data: data.data, revision: Number(data.revision) } : null
}

// First save for a new account. { conflict: true } means a row appeared in the meantime.
export async function createRemoteWorkspace(client, userId, workspace) {
  const { error } = await client.from('workspaces').insert({ user_id: userId, data: workspace, revision: 1 })
  if (error) {
    if (error.code === '23505') return { conflict: true }
    throw new Error(error.message)
  }
  return { revision: 1 }
}

// Saves only if `revision` is still the latest one. { conflict: true } means another device
// saved first, and the caller should reload instead of overwriting.
export async function saveRemoteWorkspace(client, userId, workspace, revision) {
  const { data, error } = await client
    .from('workspaces')
    .update({ data: workspace, revision: revision + 1, updated_at: new Date().toISOString() })
    .eq('user_id', userId)
    .eq('revision', revision)
    .select('revision')
  if (error) throw new Error(error.message)
  if (!data || data.length === 0) return { conflict: true }
  return { revision: revision + 1 }
}
