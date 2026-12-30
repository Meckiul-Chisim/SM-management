# TSOMA

TSOMA is a content planning and organisation workspace for creators, freelancers and businesses. It helps users organise brands and social profile notes, prepare content, plan dates, track manual follow-ups and review activity recorded in their own workspace.

## What works today

- **Workspace and accounts:** users can sign in and sync workspace records through Supabase. Backups and restore are available in Settings.
- **Brands and profiles:** create brand records and save social handles as notes for reference only.
- **Content studio:** create and edit drafts, attach media, organise posts by platform and status, duplicate or repurpose content, and copy text for manual publishing.
- **Planning calendar:** organise planned dates and review the posting schedule. A planned date is a reminder in TSOMA; it is not sent to a social platform.
- **Manual follow-ups:** log comments or messages yourself, set follow-up dates and track completion. This is not a live inbox and does not import or send messages.
- **Planning insights:** see counts and patterns calculated from your own workspace posts. These are not live platform analytics.
- **Starter draft helper:** creates editable starter copy from built-in templates. It is not connected to a generative-AI model.
- **Billing:** subscription and entitlement records are managed through Dodo Payments and verified server-side.

## Product boundaries

Social handles are saved as notes only. Connecting social accounts, checking account access or permissions, importing platform activity, and publishing or scheduling posts through social platforms are not part of TSOMA. Users prepare content in the app, then copy it and publish it themselves.

## Future improvements

Potential future work includes a shared media library, AI-assisted writing and additional workspace reporting. These are not currently available.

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
- `supabase/migrations/` — SQL schema changes. Historical connection-related migrations are retained for existing installations; this product does not use social account connections.
- `vercel.json` — Vercel routing and response headers.

Never expose server-only secrets in browser-prefixed variables. Use separate test credentials and a separate database for preview environments; production credentials belong only in production deployments.

## Important product limits

- The current Supabase media storage path enforces a 50 MB per-file limit.
- Social platform choices are used to organise content only. TSOMA does not import platform activity or schedule posts. YouTube and Instagram are the optional connections: read-only YouTube for the Leaderboard, a separate upload-only YouTube permission, and an Instagram permission to post a video as a Reel to your own Professional account. Each is switched on by the member in Settings. Instagram needs the Meta app settings `INSTAGRAM_APP_ID` and `INSTAGRAM_APP_SECRET`.
- Brand and post usage limits are currently primarily enforced in the browser. Do not treat browser-only limits as security controls.
- There is no desktop app yet. TSOMA is a web app. The earlier `desktop` and `dist` scripts pointed at an Electron folder that was never part of the project, so they were removed. A desktop version would need an Electron (or similar) shell, packaging, signing and an authentication flow built from scratch.

## Plans

Plan definitions, limits and feature flags live in `src/config/plans.js`. Server endpoints must verify entitlements using trusted subscription or admin-override records; frontend-only checks are for user experience and are not security controls.

## Android app (APK)

TSOMA can also be packaged as an Android app using Capacitor. The Android wrapper loads the same locally bundled React application; it does not create a separate native rewrite.

### Build an installable debug APK

1. Open the repository's **Actions** tab.
2. Select **Build Android APK**.
3. Choose **Run workflow** on the branch you want to build.
4. When the workflow finishes, download the **Creators-Space-Android-APK** artifact and extract it.
5. Transfer `app-debug.apk` to your Android phone and open it. If Android asks, allow installation from that source.

The APK is a sideloadable debug build for testing and direct installation. It is not a Play Store release; publishing to Google Play requires a signed release build/AAB and store setup. App data and authentication continue to use the existing Supabase project. Keep production secrets on the server; do not add service-role keys to the Android app.

### Local Android development

Requirements: Node.js, Android Studio, Android SDK, and a Java 21 JDK.

```bash
npm install
npm run build
npx cap add android
npx cap sync android
npx cap open android
```

## Brand and site settings

- Product name: **TSOMA**. It is a constant (`PRODUCT_NAME` in `src/app/navigation.js`), not a setting, so users cannot rename it. Internal identifiers keep their old values so existing data and installs keep working (the browser storage keys, the Android app id `com.multipublish.app`, the npm package name, the `multipublish:open-install` event).
- Logo and icons: `public/brand/` (symbol, light and dark logos, PWA icons, maskable icon, social image `og-image.png`). `public/favicon.svg` and `public/pwa-icon.svg` are the favicon and install icon.
- Colours and typography live in `src/styles/index.css` (tokens) and `src/styles/luxury-house.css` (layout and components) and `src/styles/brand.css` (brand lockup). Light and dark themes redefine the same tokens.
- Public site address: the canonical URL, `sitemap.xml`, `robots.txt`, Open Graph tags and structured data in `index.html` use `https://multipublish.vercel.app`. When the TSOMA domain is ready, replace that address in `index.html`, `public/sitemap.xml` and `public/robots.txt`.
- Account emails (sign-up, password reset) are edited in the Supabase dashboard; see `docs/email-templates.md`.

## Leaderboard

A public board that ranks members by the views of their most viewed recent YouTube video. Views are read from YouTube by the server; nothing is typed in.

- **Connect YouTube** (Leaderboard page): the member signs in with Google once and allows **read-only** YouTube access (`youtube.readonly`). TSOMA cannot upload, edit or delete anything. This is the only account connection in the product, and it exists only for the leaderboard (`api/_lib/providers.js`, `api/oauth-callback.js`). A scope test keeps upload permissions out.
- The refresh token is encrypted (AES-256-GCM, key `CONNECTIONS_ENCRYPTION_KEY`) in `platform_connections` (no browser access). The `state` sent to Google is signed and expires after 10 minutes. The return address is limited to our own sites.
- After connecting, opening the Leaderboard calls `POST /api/leaderboard` (`refresh`, at most once every 2 minutes per member): the server finds the member's own channel, reads its latest 100 uploads and keeps the highest view count. Actions: `connect`, `unlink` (revokes the login at Google and deletes it), `refresh`. One channel can belong to one member (unique index).
- If Google stops accepting the login (access removed, or Google's 7-day limit while the Google app is in testing mode) the member sees "Reconnect YouTube".
- Needs `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `CONNECTIONS_ENCRYPTION_KEY` and `APP_URL`. Google Cloud: enable "YouTube Data API v3", add the `youtube.readonly` scope, and add `https://<site>/api/oauth-callback` as an authorized redirect URI. Before public launch the app needs Google's verification for this sensitive scope.
- The board shows the channel's handle, or "Creator" plus a 5-character code until a channel is connected. Cost to the YouTube quota: about 5 units per refresh against a free 10,000 a day.
- Anyone can read the board without signing in (`GET /api/leaderboard`, cached for a minute). Row-level security is on with no policies on `leaderboard_entries`: only the server can read or write it. Migration `0013_youtube_views.sql` removed the old trigger that copied typed views; `0016_verified_youtube_channel.sql` adds the channel columns.
- Members cannot hide themselves or change the name shown. The `hidden` column remains so the site owner can take an abusive or impersonating entry off the board with one SQL update.
- The older private follow-list tables from migration 0008 (`tracked_creators`, `creator_snapshots`) are no longer used. They are left in place until dropping them is approved.

## Team workspaces

A shared workspace for a team, with roles and an approval step. Needs migration `0010_team_workspaces.sql` (and `0014_team_media.sql` for files). Your personal workspace is never changed.

- **Roles:** owner (members, invites, billing), approver (edits and approves), editor (edits and submits for approval), viewer (read only). The database enforces them, so a modified browser cannot bypass them.
- **Plans:** a team uses its owner's plan for limits. Seats (people, including the owner): Free 1, Creator 2, Pro 3, Business 5, Agency 15. They are `limits.seats` in `src/config/plans.js`; `team_seat_limit()` in migration `0011_plan_team_seats.sql` holds the same numbers and a test checks they match.
- **Invites:** the owner creates a link and shares it. It works once, expires in 7 days and only a hash of its token is stored. No email is sent.
- **Approval:** a post carries `approval: { state, by, at, note }` (pending, approved, changes_requested). Only approvers and the owner can approve or request changes. Editing the text of an approved post cancels its approval. The recorded name and time are display-only.
- **Optional approval rule** (migration `0015_approval_rule.sql`, off by default, switched on by the owner on the Team page): a post can only become Ready or Planned once approved, it must be submitted before it can be approved, and nobody can approve a post they submitted. The database stamps who submitted from the signed-in account (`approval.sid`), so it cannot be forged. Posts already Ready or Planned are left alone. The rule needs two people who can approve between them (for example the owner and one approver).
- **Files:** attachments in a team workspace are stored under `media/team/<team id>/` (migration `0014_team_media.sql`). Every member can open them; owner, editor and approver can add or remove them; viewers and outsiders cannot write. Files attached before this, in a personal workspace, stay private to their owner and are not moved.
- **Not shared yet:** nothing else is known to be missing here.
- Database rule checks that need a real Postgres are described in `supabase/tests/README.md`.
