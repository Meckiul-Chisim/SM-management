// Talks to Supabase over plain HTTPS (no extra library), using the SERVER-ONLY service key.
// The service key bypasses row-level security, so it must never leave the server.

const JSON_HEADERS = { 'Content-Type': 'application/json' }

export function createRest({ url, serviceKey, fetchImpl = fetch }) {
  const base = `${url}/rest/v1`
  // Older Supabase keys are JWTs and are also sent as a Bearer token. The newer sb_secret_ keys
  // are not JWTs and go in the apikey header only.
  const isJwt = serviceKey.startsWith('eyJ')
  const headers = (extra = {}) => ({ apikey: serviceKey, ...(isJwt ? { Authorization: `Bearer ${serviceKey}` } : {}), ...JSON_HEADERS, ...extra })

  async function call(path, init) {
    const response = await fetchImpl(`${base}/${path}`, init)
    if (!response.ok) {
      const text = await response.text().catch(() => '')
      throw new Error(`Database request failed (${response.status}) ${text.slice(0, 200)}`)
    }
    const text = await response.text()
    return text ? JSON.parse(text) : null
  }

  return {
    select: (table, query) => call(`${table}?${query}`, { headers: headers() }),
    insert: (table, row, { ignoreDuplicates = false } = {}) =>
      call(table, {
        method: 'POST',
        headers: headers({ Prefer: `return=representation${ignoreDuplicates ? ',resolution=ignore-duplicates' : ''}` }),
        body: JSON.stringify(row),
      }),
    upsert: (table, row, onConflict) =>
      call(`${table}?on_conflict=${encodeURIComponent(onConflict)}`, {
        method: 'POST',
        headers: headers({ Prefer: 'return=representation,resolution=merge-duplicates' }),
        body: JSON.stringify(row),
      }),
    patch: (table, query, values) =>
      call(`${table}?${query}`, { method: 'PATCH', headers: headers({ Prefer: 'return=representation' }), body: JSON.stringify(values) }),
    remove: (table, query) => call(`${table}?${query}`, { method: 'DELETE', headers: headers() }),
    rpc: (name, args) => call(`rpc/${name}`, { method: 'POST', headers: headers(), body: JSON.stringify(args) }),
  }
}

const eq = (value) => `eq.${encodeURIComponent(value)}`

// The data the billing code needs, expressed as questions. Tests replace this with an
// in-memory version that answers the same questions.
export function createStore(rest) {
  return {
    async getPlanOverride(userId) {
      const rows = await rest.select('admin_plan_overrides', `user_id=${eq(userId)}&select=plan_id,active,expires_at&limit=1`)
      return rows?.[0] || null
    },
    async getSubscriptions(userId) {
      return (await rest.select('subscriptions', `user_id=${eq(userId)}&order=updated_at.desc`)) || []
    },
    async getSubscriptionByDodoId(dodoSubscriptionId) {
      const rows = await rest.select('subscriptions', `dodo_subscription_id=${eq(dodoSubscriptionId)}&limit=1`)
      return rows?.[0] || null
    },
    async getPayments(userId, limit = 50) {
      return (await rest.select('payments', `user_id=${eq(userId)}&order=dodo_created_at.desc.nullslast&limit=${limit}`)) || []
    },
    async getCustomerId(userId) {
      const rows = await rest.select('billing_customers', `user_id=${eq(userId)}&limit=1`)
      return rows?.[0]?.dodo_customer_id || null
    },
    async findUserByCustomer(dodoCustomerId) {
      const rows = await rest.select('billing_customers', `dodo_customer_id=${eq(dodoCustomerId)}&limit=1`)
      return rows?.[0]?.user_id || null
    },
    async findUserByConfirmedEmail(email) {
      const id = await rest.rpc('user_id_for_confirmed_email', { lookup_email: email })
      return typeof id === 'string' ? id : null
    },
    async saveCustomer(userId, dodoCustomerId) {
      await rest.upsert('billing_customers', { user_id: userId, dodo_customer_id: dodoCustomerId }, 'user_id')
    },
    async upsertSubscription(row) {
      await rest.upsert('subscriptions', row, 'dodo_subscription_id')
    },
    async upsertPayment(row) {
      await rest.upsert('payments', row, 'dodo_payment_id')
    },
    async updatePaymentStatus(dodoPaymentId, status) {
      await rest.patch('payments', `dodo_payment_id=${eq(dodoPaymentId)}`, { status })
    },
    // Records that a webhook arrived. Returns { duplicate: true } when this exact event was
    // already handled successfully, so it is never applied twice.
    async beginEvent(webhookId, type) {
      const inserted = await rest.insert('webhook_events', { webhook_id: webhookId, type, status: 'received' }, { ignoreDuplicates: true })
      if (inserted && inserted.length) return { duplicate: false }
      const rows = await rest.select('webhook_events', `webhook_id=${eq(webhookId)}&limit=1`)
      const existing = rows?.[0]
      // An earlier attempt that failed may be retried by Dodo; only a finished one is a duplicate.
      return { duplicate: existing?.status === 'processed' || existing?.status === 'ignored' }
    },
    async finishEvent(webhookId, { status, userId = null, error = null }) {
      await rest.patch('webhook_events', `webhook_id=${eq(webhookId)}`, {
        status,
        user_id: userId,
        error: error ? String(error).slice(0, 500) : null,
        processed_at: new Date().toISOString(),
      })
    },
  }
}

// Checks a sign-in token with Supabase and returns the person it belongs to.
export async function getUserFromToken({ url, serviceKey, token, fetchImpl = fetch }) {
  if (!token) return null
  const response = await fetchImpl(`${url}/auth/v1/user`, { headers: { apikey: serviceKey, Authorization: `Bearer ${token}` } })
  if (!response.ok) return null
  const user = await response.json()
  if (!user?.id) return null
  return { id: user.id, email: user.email || '', emailConfirmed: Boolean(user.email_confirmed_at || user.confirmed_at) }
}
