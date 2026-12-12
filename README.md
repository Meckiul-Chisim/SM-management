# MultiPublish

MultiPublish is a social-content workspace for creators, freelancers and agencies. It helps users organise brands and profile references, prepare content, plan publishing dates, track manual engagement follow-ups and upload videos to YouTube.

## What works today

- **Workspace and accounts:** users can sign in and sync workspace records through Supabase. Backups and restore are available in Settings.
- **Brands and profiles:** create brand records and save social handles as references. These profile references are not authenticated social-platform connections.
- **Content studio:** create and edit drafts, attach media, organise posts by platform and status, duplicate or repurpose content, and copy text for manual publishing.
- **Planning calendar:** organise planned dates and review the posting schedule. A planned date is not sent to a platform and does not trigger automatic publishing.
- **YouTube:** connect a YouTube channel, upload a prepared video on demand, update its thumbnail and delete an uploaded video. YouTube upload access is plan-gated and checked by the server.
- **Manual engagement:** log comments or messages, set follow-up dates and track completion. This is not a live inbox and does not import or send messages.
- **Planning insights:** see counts and patterns calculated from the user's own workspace posts. These are not live platform analytics.
- **Starter draft helper:** creates editable starter copy from built-in templates. It is not connected to a generative-AI model.
- **Billing:** subscription and entitlement records are managed through Dodo Payments and verified server-side.

## Not available yet

- Automatic or scheduled publishing.
- Publishing integrations for Instagram, Facebook, TikTok or LinkedIn.
- A live social inbox, automatic comment/message import or replies.
- Live reach, views, likes, clicks or platform analytics.
- Team seats, roles and approval workflows.
- AI-powered writing.
- A searchable shared media library.

The in-app Roadmap lists these gaps. Public pages and feature descriptions should be updated when a capability is actually released.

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

- The current Supabase media storage path enforces a 50 MB per-file limit. This is a storage-path limit, not YouTube's maximum upload size.
- Only YouTube is an active publishing integration. Other platform choices are for planning and manually publishing elsewhere.
- Brand and post usage limits are currently primarily enforced in the browser. YouTube entitlement and connected-account limits are checked server-side; do not treat browser-only limits as security controls.
- Desktop packaging is not yet a supported release workflow. The `desktop` and `dist` scripts require the Electron runtime and packaging configuration to be completed before distributing a Windows installer.

## Plans

Plan definitions, limits and feature flags live in `src/config/plans.js`. Server endpoints must verify entitlements using trusted subscription or admin-override records; frontend-only checks are for user experience and are not security controls.
