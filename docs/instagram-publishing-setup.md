# Instagram publishing setup

TSOMA uses Meta's Instagram Login flow and the Instagram API for professional accounts.

## Meta app configuration

1. Create or select a Meta app in the Meta for Developers dashboard.
2. Add the Instagram product and configure Instagram Login.
3. Add this exact OAuth redirect URI to the Instagram Login valid OAuth redirect URIs:

   `https://multipublish.vercel.app/api/instagram-callback`

4. Request these permissions:
   - `instagram_business_basic`
   - `instagram_business_content_publish`
5. Use an Instagram Business or Creator account. Personal accounts are not eligible for API publishing.
6. For testing, add your own Instagram account as an app tester / role and accept the invitation. To let customers outside app roles connect, request Advanced Access and complete Meta App Review and any required business verification.

## Vercel environment variables

Add these as **Production** environment variables in the `multipublish` Vercel project:

- `META_APP_ID` — Meta app ID (not secret).
- `META_APP_SECRET` — Meta app secret (sensitive).

The integration uses Graph API `v27.0` by default. To pin another supported version, set `META_GRAPH_API_VERSION` (for example, `v27.0`).

The existing `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, and `CONNECTIONS_ENCRYPTION_KEY` are reused. Never put the Meta app secret or encrypted connection key in a `VITE_*` variable.

## Database

After merging this feature, apply `supabase/migrations/0018_instagram_publishing.sql` to the production Supabase project. It extends the existing platform connection provider constraint and creates a server-only publishing history table. Both tables have RLS enabled and no browser policies.

## Current supported workflow

- Connect / disconnect one Instagram professional account per TSOMA user.
- Publish a JPEG image post or an MP4/MOV Reel immediately.
- View connection status in Settings.
- Publish directly from an Instagram post card in Content studio.
- Media must be uploaded to the signed-in user's TSOMA cloud storage so Meta can fetch its temporary HTTPS URL.

Scheduled publishing, carousels, Stories, Facebook, TikTok, LinkedIn, and multiple Instagram accounts are not included in this first integration slice.
