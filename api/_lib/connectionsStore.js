// The database questions the connection code asks. Table: platform_connections
// (supabase/migrations/0004_connections.sql). Only the server can read it, because the
// stored login is in there (encrypted).

const eq = (value) => `eq.${encodeURIComponent(value)}`
const SAFE_COLUMNS = 'provider,account_id,account_name,scopes,status,connected_at,updated_at'

export function createConnectionStore(rest) {
  return {
    // What the browser may see: never the stored login.
    async list(userId) {
      return (await rest.select('platform_connections', `select=${SAFE_COLUMNS}&user_id=${eq(userId)}&order=connected_at.asc`)) || []
    },
    async get(userId, provider) {
      const rows = await rest.select('platform_connections', `user_id=${eq(userId)}&provider=${eq(provider)}&limit=1`)
      return rows?.[0] || null
    },
    async save(row) {
      await rest.upsert('platform_connections', row, 'user_id,provider')
    },
    async setStatus(userId, provider, status) {
      await rest.patch('platform_connections', `user_id=${eq(userId)}&provider=${eq(provider)}`, { status, updated_at: new Date().toISOString() })
    },
    async remove(userId, provider) {
      await rest.remove('platform_connections', `user_id=${eq(userId)}&provider=${eq(provider)}`)
    },
  }
}
