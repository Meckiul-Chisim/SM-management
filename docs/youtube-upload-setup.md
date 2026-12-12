# YouTube upload: one-time setup

MultiPublish uploads a selected post's video to the signed-in user's own YouTube channel.
OAuth is handled by the MultiPublish server: the server stores the refresh token encrypted
and issues short-lived access tokens only after checking the user's plan entitlement.

**YouTube upload requires a signed-in account on the Creator plan or higher and an active
YouTube connection.** There is no browser-side Google sign-in fallback.

## 1. Create a Google Cloud project

1. Open <https://console.cloud.google.com/> and create a project for MultiPublish.
2. In **APIs & Services → Library**, enable **YouTube Data API v3**.
3. Configure the OAuth consent screen (also called Google Auth Platform).
4. Add these scopes:
   - `https://www.googleapis.com/auth/youtube.upload`
   - `https://www.googleapis.com/auth/youtube.force-ssl`
5. While the app is in Testing mode, add the Google accounts you will use under **Test users**.

## 2. Create a server-side OAuth client

1. Go to **APIs & Services → Credentials → Create credentials → OAuth client ID**.
2. Choose **Web application**.
3. Under **Authorized redirect URIs**, add the exact callback URL:
   `https://<your-canonical-domain>/api/oauth-callback`
4. Copy both the **Client ID** and **Client secret**. The secret must remain server-side.

Do not put the client secret in a `VITE_` variable or browser code. A JavaScript origin entry is
not a substitute for the server callback URI.

## 3. Configure the server

Set these environment variables in the intended Vercel environment:

- `GOOGLE_CLIENT_ID`
- `GOOGLE_CLIENT_SECRET`
- `CONNECTIONS_ENCRYPTION_KEY` — generate 32 random bytes encoded as base64, for example:
  `openssl rand -base64 32`

The connections API also needs the server-side Supabase URL and service-role credential.
See [billing setup](billing-setup.md) for the shared Supabase environment configuration.

After changing environment variables, redeploy the matching Vercel environment. Add the
same callback URI to the Google OAuth client used by that environment.

## 4. Connect and upload

1. Sign in to MultiPublish and choose a plan that includes YouTube uploads.
2. Open **Settings → Connected accounts** and connect YouTube.
3. In **Content studio**, open a post with a video attachment and choose **Upload to YouTube**.
4. Choose the privacy setting, answer the "made for kids" question, confirm, and start the upload.

The browser requests a short-lived access token from the server. The server verifies the
current entitlement before returning it. The video itself is uploaded directly from the
browser to YouTube, and the token remains in memory for the upload.

## Things to know

- **Testing users:** while the Google consent screen is in Testing mode, only listed test users can connect.
- **Private videos:** Google may restrict uploads from API projects that have not passed its compliance audit, including keeping uploads private.
- **Daily quota:** YouTube Data API uploads consume project quota. Check the Google Cloud Quotas page for current limits.
- **Media storage:** the current MultiPublish Supabase media bucket limit is 50 MB per file. This is separate from YouTube's much larger upload limit.
- **Disconnect:** users can disconnect a YouTube account in Settings even if their plan no longer includes uploads.
- **Encryption key:** if `CONNECTIONS_ENCRYPTION_KEY` is lost or changed, saved refresh tokens cannot be decrypted and users will need to connect again.

## YouTube thumbnails

- On a published YouTube post, use **Thumbnail** to upload a JPG or PNG custom thumbnail.
- Uploading another image replaces the current custom thumbnail.
- The YouTube Data API does not provide a standalone operation to clear a custom thumbnail. To return to a generated thumbnail, open the video's edit page in YouTube Studio and choose one there.
- YouTube thumbnail eligibility and file-size restrictions still apply.

## Other platforms

Instagram, Facebook, TikTok and LinkedIn are not yet available as connected publishing integrations.
