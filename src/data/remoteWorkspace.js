// Reads and writes a workspace in the database. `client` is the Supabase browser client; the
// database's row-level security limits every call to what the signed-in person may touch.
//
// A workspace is either personal (one row per account) or shared by a team (one row per team).
// Pass a user id for the personal one, or teamScope(teamId) for a team's.

export const teamScope = (teamId) => ({ table: 'team_workspaces', column: 'team_id', key: teamId })
const scopeOf = (scope) => (typeof scope === 'string' ? { table: 'workspaces', column: 'user_id', key: scope } : scope)

export async function fetchRemoteWorkspace(client, scope) {
  const { table, column, key } = scopeOf(scope)
  const { data, error } = await client.from(table).select('data, revision').eq(column, key).maybeSingle()
  if (error) throw new Error(error.message)
  return data ? { data: data.data, revision: Number(data.revision) } : null
}

// First save for a new account. { conflict: true } means a row appeared in the meantime.
// Personal workspaces only: a team's row is created by the server when the team is made.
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
export async function saveRemoteWorkspace(client, scope, workspace, revision) {
  const { table, column, key } = scopeOf(scope)
  const { data, error } = await client
    .from(table)
    .update({ data: workspace, revision: revision + 1, updated_at: new Date().toISOString() })
    .eq(column, key)
    .eq('revision', revision)
    .select('revision')
  if (error) throw new Error(error.message)
  if (!data || data.length === 0) return { conflict: true }
  return { revision: revision + 1 }
}
