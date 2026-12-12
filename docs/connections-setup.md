# Connected accounts: setup

Connected accounts let a person connect a platform once (Settings → Connected accounts) and
upload without signing in each time. The server keeps the saved login **encrypted**; the
browser only ever gets a short-lived token while an upload runs.

## What exists today
| Platform | State |
|---|---|
| YouTube | Built. Needs the three server settings below. |
| Instagram, Facebook, TikTok, LinkedIn | Not built. Each needs its own developer app first. The Connections list shows them as "not available yet". |

## One-time setup (YouTube)
1. Run `supabase/migrations/0004_connections.sql` in the Supabase SQL Editor (adds one table; the browser cannot read it).
2. In Google Cloud → Credentials, open your **Web application** OAuth client and add this under **Authorized redirect URIs** (exact, no trailing slash):
   `https://<your-site>/api/oauth-callback`
3. Add these to Vercel (Project → Settings → Environment Variables) and redeploy:
   - `GOOGLE_CLIENT_ID` (optional: `VITE_GOOGLE_CLIENT_ID` is used if this is missing)
   - `GOOGLE_CLIENT_SECRET` (the client's secret. Server only. Never a `VITE_` variable.)
   - `CONNECTIONS_ENCRYPTION_KEY` (32 random bytes in base64: `openssl rand -base64 32`)
4. Confirm the signed-in account is on a plan that includes YouTube uploads (Creator or higher), then go to Settings → Connected accounts → **Connect** next to YouTube.

Keep the encryption key safe. If it is lost or changed, saved logins cannot be read and each person must connect again.

## How it works
1. **Connect** asks the server for a Google address with a signed, 10-minute `state` that names the person.
2. Google sends the browser to `/api/oauth-callback`. The server checks the state, exchanges the one-time code, refuses the connection if the upload permission was unticked, encrypts the refresh token (AES-256-GCM) and saves it.
3. **Upload** asks the server for an access token (about 1 hour). Before issuing it, the server checks the signed-in user's current plan against the trusted subscription or admin-grant records. Free users cannot bypass this by editing browser state or calling the endpoint directly. The video goes from the browser straight to YouTube.
4. **Disconnect** tells Google to revoke the login, then deletes it. Disconnect remains available even if a plan expires, so a user can always remove an account.

## Adding another platform
Add an entry to `api/_lib/providers.js` (`authUrl`, `exchangeCode`, `refresh`, `revoke`), its credential names, its id to the `provider` check in the migration, and a publish step. Nothing else in the connection code changes.
