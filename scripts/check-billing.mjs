// Checks your billing settings and says what is still missing. Prints variable NAMES only,
// never their values.   Usage:  npm run check:billing
// It reads the environment of your terminal; to check a .env file, run:
//   node --env-file=.env scripts/check-billing.mjs
import { describeEnvProblems, productEnvName, readEnv } from '../api/_lib/env.js'
import { BILLING_INTERVALS, PLAN_ORDER, isPaidPlan } from '../src/config/plans.js'

const result = readEnv(process.env)
console.log(result.ok ? 'Server settings: OK' : `Server settings: INCOMPLETE\n  ${describeEnvProblems(result)}`)

console.log('\nProduct IDs (a plan without one cannot be bought yet):')
for (const planId of PLAN_ORDER.filter(isPaidPlan)) {
  for (const interval of BILLING_INTERVALS) {
    const name = productEnvName(planId, interval)
    console.log(`  ${process.env[name] ? 'set    ' : 'not set'}  ${name}`)
  }
}
console.log('\nBrowser settings (public):')
for (const name of ['VITE_SUPABASE_URL', 'VITE_SUPABASE_ANON_KEY']) console.log(`  ${process.env[name] ? 'set    ' : 'not set'}  ${name}`)
process.exit(result.ok ? 0 : 1)
