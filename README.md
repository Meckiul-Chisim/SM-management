# MultiPublish — social media workspace (local-first demo)

MultiPublish helps creators, freelancers and small agencies plan social content in one place: organise brands, write and track posts, see a content calendar, and keep a list of follow-ups.

**Current implementation status: frontend-first demo.** Workspace data is stored in the visitor's own browser. The app does not provide cloud accounts, team sync or general social-platform publishing yet.

## What you can do

- **Dashboard** – counts and lists calculated from your own records: the next 7 days, drafts, follow-ups, overdue items.
- **Brands & accounts** – create, edit and delete brands. Handles are saved as notes only. Deleting a brand tells you how many posts and follow-ups it has and lets you keep them (moved to "General workspace") or delete them with it.
- **Content studio** – create, edit, delete, search and filter posts by brand, platform and status; change status in place; copy text; duplicate or repurpose a post; switch between a list and a **pipeline board** (Draft, Ready, Planned, Published); undo a deletion right after it happens. A starter-text helper fills built-in **templates** (it is not AI and makes no network calls).
- **Content calendar** – month view of posts that have a planned date, with a day panel. Entries are plans inside the app.
- **Engagement** – a manual follow-up list with due dates, overdue highlighting, mark done / reopen, edit and filters. Nothing is imported from social platforms.
- **Insights** – planning insights worked out from your own posts: pipeline, platform and brand mix, the next 28 days. These are not social platform analytics.
- **Roadmap** – an honest list of what this demo does not do yet and what each item would need. Nothing on it is clickable because none of it exists.
- **Quick actions** – press Ctrl+K (Cmd+K on Mac) to jump to a page, create something or find a post.
- **YouTube upload (real)** – attach a video to a YouTube post and upload it to your own channel straight from the browser (Google sign-in, no server). It is private by default and you confirm each upload. It needs a one-time Google client ID: see [docs/youtube-upload-setup.md](docs/youtube-upload-setup.md). Attached files are kept in this browser (IndexedDB) and are not part of backups.
- **Settings** – rename the workspace, connect YouTube, export a JSON backup, import a backup (validated and previewed before it replaces anything), remove or reset sample data, delete all data, turn the animated background off.
- A warm light and dark theme with an animated background: two short looping videos rendered for this app (`public/media`, about 30 KB and 65 KB). With reduced motion or data saver on, a still image is shown and the video is never downloaded. The background can be switched off in Settings.
- Keyboard-accessible dialogs and reduced-motion support.

### What a post status means

| Status | Meaning |
| --- | --- |
| Draft | Still being written. |
| Ready | Written and waiting to be planned or posted. |
| Planned | Has a planned date **in this app**. Nothing is scheduled on any platform. |
| Published | You posted it yourself and marked it here. The app never publishes anything. |

## Not included yet

MultiPublish has **no** sign-in, cloud sync, team collaboration, Instagram or general multi-platform publishing, automated scheduled publishing, live comments/messages, live analytics or AI generation. YouTube upload works on demand but could not be tested against the real YouTube in the build environment; it is covered by unit tests with a mocked network, so try one private upload first. The brands, posts and people in the sample data are invented and labelled "Sample".

## Run it locally

Requires Node.js 20.19+ (or 22.12+) and npm.

```bash
npm install
npm run dev        # http://localhost:5173
```

```bash
npm run build      # production build into dist/
npm run preview    # serve the production build locally
npm run lint       # ESLint
npm test           # Vitest unit and component tests
```

## How data is stored

- The workspace is saved in the browser's `localStorage` (key `haven-social-workspace-v1`), with a `schemaVersion`. The theme and animated-background choices are saved separately.
- Dates are stored as local text (`2026-10-23` or `2026-10-23T10:00`) with no time zone, so a planned post never moves to another day.
- If saved data cannot be read, a copy is kept in the browser under `haven-social-workspace-recovery` and sample data is loaded, with a visible warning. If the browser blocks storage, a banner says changes are not being saved.
- Clearing site data deletes the workspace. Use **Settings → Export backup** to keep a copy. Another tab on the same site stays in step automatically.
- Anyone with access to the browser profile can read the data. Do not store sensitive customer information in this demo.

## Deploy (static hosting)

The build output in `dist/` is static files.

**Vercel:** import the GitHub repository. The framework preset is Vite (build command `npm run build`, output directory `dist`). `vercel.json` already rewrites every route to `index.html`, so refreshing `/calendar` works. No environment variables are needed.

**Netlify / Cloudflare Pages:** build command `npm run build`, publish directory `dist`. `public/_redirects` handles routing.

## Project structure

```
src/
  app/          router and navigation list
  components/   layout shell, ui primitives, and feature components
  context/      workspace and toast providers
  data/         schema, validation, reducer, storage, backup, sample data
  hooks/        shared hooks
  pages/        one file per route
  utils/        dates, calendar, filters, follow-ups, drafts, theme
  styles/       design tokens (light and dark) and component classes
```

## Before MultiPublish can become the planned multi-user SaaS

1. Authentication and per-user/workspace access control.
2. A server database with server-side validation, migrations and backups.
3. Roles and team collaboration (comments, approvals).
4. Official platform APIs (OAuth, per-platform publishing rules and rate limits) for real connections and publishing.
5. Real analytics and media upload/storage.
6. Subscription billing, plan entitlements and usage metering.
7. Privacy policy, data export/deletion for users, monitoring and security review.

## Product name

MultiPublish is the selected working product name. Existing browser storage keys and backup identifiers retain their previous internal identifiers so that existing local data and backups continue to work after the rebrand.
## Accounts and paid plans

Optional. MultiPublish runs as a local workspace by default. To enable accounts and Dodo Payments subscriptions, follow [docs/billing-setup.md](docs/billing-setup.md). Plans and limits live in `src/config/plans.js`.
