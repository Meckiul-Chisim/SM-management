# MultiPublish

MultiPublish is a workspace for creators, freelancers and agencies to organise brands, manage social content, plan publishing work and manage connected platform accounts.

The application includes account and subscription infrastructure powered by Supabase and Dodo Payments. Plan entitlements are defined centrally in `src/config/plans.js`; subscription access is granted from verified billing records or an explicit server-side admin grant.

## Current platform support

- **YouTube:** connected-account OAuth, direct video upload, published-video deletion and thumbnail management.
- **Instagram, Facebook, TikTok and LinkedIn:** shown as future integrations; they are not currently connectable or publishable.
- **Publishing schedule:** planning dates and calendar views are in-app planning tools. They do not automatically publish content at a scheduled time.
- **Analytics and engagement:** workspace planning information and manual follow-ups, not live platform analytics or inbox data.
- **AI generation:** do not assume the built-in writing helpers are a connected generative-AI service.

YouTube account connections and uploads are protected by server-side plan checks. A user's browser cannot grant itself a paid entitlement by changing client state or sending a different plan ID.

## Development

Requirements: Node.js 20.19+ (or 22.12+) and npm.

```bash
npm install
npm run dev
```

Quality checks:

```bash
npm run build
npm run lint
npm test
npm run check:billing
```

## Configuration and deployment

- `docs/billing-setup.md` — Supabase and Dodo Payments billing setup.
- `docs/connections-setup.md` — YouTube OAuth and encrypted connected-account setup.
- `supabase/migrations/` — SQL schema changes. Apply migrations in the documented order to the intended Supabase environment and verify the resulting schema before deploying code that depends on them.
- `vercel.json` — Vercel routing and response headers.

Never expose server-only secrets in browser-prefixed variables. In particular, do not use a `VITE_` prefix for Supabase service-role keys, Dodo API credentials, webhook secrets, OAuth client secrets or the connected-account encryption key. Use separate test credentials and a separate database for preview environments; production credentials belong only in production deployments.

## Important product limits

- The Supabase media storage path currently enforces a 50 MB per-file limit. This is a storage-path limit, not YouTube's maximum upload size.
- Only the YouTube integration is active. Other platform labels are not a promise of current functionality.
- Desktop packaging is not yet a supported release workflow. The `desktop` and `dist` scripts require the Electron runtime and packaging configuration to be completed before distributing a Windows installer.

## Plans

Plan definitions, limits and feature flags live in `src/config/plans.js`. Server endpoints must verify entitlements using trusted subscription or admin-override records; frontend-only checks are for user experience and are not security controls.
