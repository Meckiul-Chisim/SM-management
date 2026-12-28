// @vitest-environment node
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { PLAN_ORDER, PLANS } from '../../src/config/plans.js'

// The database enforces the same limits as the app (supabase/migrations/0006). They are
// written in two places, so this test fails if they ever drift apart.
const sql = readFileSync(new URL('../../supabase/migrations/0006_workspace_quotas.sql', import.meta.url), 'utf8')

// Reads one `when '<kind>' then case plan when 'free' then 1 ... else null end` block.
function sqlLimits(kind) {
  const block = sql.match(new RegExp(`when '${kind}' then case plan(.*?)end`, 's'))?.[1] || ''
  const limits = Object.fromEntries([...block.matchAll(/when '(\w+)' then (\d+)/g)].map(([, plan, n]) => [plan, Number(n)]))
  const fallback = /else null/.test(block) ? null : undefined // plans not listed are unlimited
  return (plan) => (plan in limits ? limits[plan] : fallback)
}

describe('database quotas match the plans in the app', () => {
  for (const [kind, key] of [['brands', 'brands'], ['postsPerMonth', 'postsPerMonth']]) {
    it(`${kind}`, () => {
      const fromSql = sqlLimits(kind)
      for (const id of PLAN_ORDER) expect(fromSql(id), `${id} ${kind}`).toBe(PLANS[id].limits[key])
    })
  }
  it('the plan order in SQL matches the app', () => {
    expect(sql).toContain(`array['${PLAN_ORDER.join("','")}']`)
  })
  it('only growth is refused, and the helper functions are not callable from the browser', () => {
    expect(sql).toMatch(/new_brands > public\.count_brands\(old_data\)/)
    expect(sql).toMatch(/new_posts > public\.count_posts_this_month\(old_data\)/)
    expect(sql).toMatch(/revoke all on function public\.effective_plan\(uuid\) from public, anon, authenticated/)
  })
})
