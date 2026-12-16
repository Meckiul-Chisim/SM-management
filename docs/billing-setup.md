# Billing setup (Dodo Payments + accounts)

Creators Space can run as a browser-only workspace when account services are not configured. Supabase enables sign-in and cloud workspace sync; Dodo Payments enables paid subscriptions. **Test billing in test mode first** (see "Testing").

## How it fits together

```
Browser (React)  ──sign in──▶  Supabase Auth
      │
      │  Authorization: Bearer <token>
      ▼
/api/checkout  ─▶ Dodo Payments checkout (hosted page)  ─▶ customer pays
                                                              │
/api/webhook   ◀── signed event from Dodo  ◀──────────────────┘
      │  verify signature → ignore duplicates → write to Supabase
      ▼
subscriptions / payments tables  ─▶  /api/subscription  ─▶  plan shown in the app
```

The key rule: **a paid subscription is granted only by a verified webhook**, never because the browser came
back from checkout. A separate server-only administrator override can grant access without a payment; it is not a Dodo subscription. After paying, the Billing page waits for the webhook and then shows the plan.

## 1. Supabase (accounts and billing records)

1. Create a project at supabase.com.
2. SQL Editor → run `supabase/migrations/0001_billing.sql`, then `supabase/migrations/0002_workspaces.sql`, then `supabase/migrations/0003_media_storage.sql`. They only add tables and a storage bucket.
   (0002 stores each account's brands, posts and calendar; with accounts on, the workspace records live there and sync across devices. 0003 creates a private `media` bucket: each account can reach only its own folder, up to 50 MB per file, images and videos only.)
3. Authentication → Providers → Email: keep **Confirm email** on (checkout requires a confirmed email).
4. Authentication → URL Configuration: set Site URL to your `APP_URL` and add `APP_URL/billing` to redirect URLs.
5. Project Settings → API: copy the URL, the `anon` key and the `service_role` key.

## 2. Dodo Payments

1. Create products in test mode: one subscription product per plan and billing period you want to sell
   (for example Pro monthly). Set the real prices there. The price a customer pays is the one on the product.
2. Developer → API Keys: create a test key.
3. Developer → Webhooks: add endpoint `APP_URL/api/webhook` and subscribe to the `payment.*`, `subscription.*`
   and `refund.succeeded` events. Copy its signing secret (`whsec_…`).
4. Copy each product ID (`pdt_…`).

## 3. Environment variables

Copy `.env.example` to `.env` for local work, and add the same names in Vercel → Project Settings →
Environment Variables. Check them with:

```
node --env-file=.env scripts/check-billing.mjs
```

It prints which names are set or missing, never the values. A plan with no product ID shows as
"not available yet" and cannot be bought.

## 4. Environment separation (important)

Configure Vercel environment variables by deployment target. Do not attach live credentials to
Preview deployments:

- **Production:** live Dodo API key, live webhook secret, live product IDs, and the production
  Supabase URL/service-role key.
- **Preview:** Dodo test-mode key, test product IDs and test webhook secret, plus a separate
  non-production Supabase project and its service-role key.
- **Development:** use test credentials and a non-production database.

Keep server-only credentials scoped to the environment that owns them; avoid selecting
"All Environments" for live Dodo or production Supabase secrets. A preview deployment should
never be able to create a live charge or mutate production customer/workspace data.

Set `APP_URL` separately for each environment and make it match the canonical host used by
that environment. Keep the Google OAuth redirect URI and Dodo webhook/return URLs aligned with
the same host. For production, use the canonical public domain consistently rather than mixing
the primary domain and a secondary Vercel alias.

## 5. Plans and prices

Edit `src/config/plans.js` to change plan names, limits, feature flags and the price **text** shown on the pricing page (`displayPrice`). Keep displayed prices aligned with the corresponding Dodo product; Dodo is the source of the actual charge. A paid plan without a configured Dodo product ID cannot be purchased.

## Local development

`npm run dev` serves the app only. To run the `/api` functions locally use `npx vercel dev`
(and a tunnel such as ngrok so Dodo can reach your webhook URL).

## Testing in test mode

1. Set `DODO_PAYMENTS_ENVIRONMENT=test_mode` and a test key.
2. Create an account, confirm the email, open Pricing and choose a plan.
3. Pay with Dodo's test card details (see Dodo's docs) on the hosted checkout.
4. You return to Billing, which shows "Confirming your payment…" until the webhook arrives, then the plan.
5. In Supabase, check `webhook_events` (status `processed`), `subscriptions` and `payments`.
6. Also test: cancel and resume, change plan, a failed renewal (Dodo test tools), and the customer portal.

Automated tests cover signature checks, duplicate and out-of-order events, entitlements, checkout and
ownership rules (`npm test`). They use Dodo's real signature verification but not Dodo's servers, so a
real end-to-end test payment is still needed before going live.

## Accounts and workspace data

When `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` are set, the workspace requires sign-in and each account's workspace records are saved in the `workspaces` table (row-level security: a person can only read and write their own row). New accounts start empty. On a person's first sign-in, work already created in that browser is copied into the account; sample data is not. Attached media may be stored in private account storage or remain on the device where it was added, depending on the upload and recovery flow. Password reset uses Supabase's email link and the `/reset-password` page.

## Known limits (be aware)

- Brand and post limits are enforced in the database as well as in the browser: a trigger on `workspaces` (migration `0006_workspace_quotas.sql`) refuses a save that would ADD brands or posts beyond the person's plan. Saves that keep or reduce the count always work, so someone over a limit after a downgrade can still edit and delete. The plan used is read from verified records only (an active manual override, or a subscription written by the payment webhook). "Posts per month" counts posts created in the current UTC month, the browser uses the local month, so the two can differ for a few hours at a month boundary. Keep the numbers in `plan_limit()` in step with `src/config/plans.js`; a test fails if they drift.
- Social handles saved under Brands are reference notes only. Creators Space does not connect to social accounts or publish content, so there is no connected-account quota.
- The media storage path enforces a 50 MB per-file limit.
- A webhook whose customer cannot be matched to an account is stored as `unmatched` in `webhook_events`
  and grants nothing. Review those rows manually.
- If `APP_URL` or the webhook endpoint is wrong, payments can succeed at Dodo while the plan never appears.
- Going live: switch to `live_mode`, a live key, live product IDs and a live webhook endpoint/secret.
