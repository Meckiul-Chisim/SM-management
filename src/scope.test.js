// @vitest-environment node
// Guards the product scope: TSOMA plans and organises content. It does not connect
// social accounts, publish, or upload to platforms. These tests fail if that code or those
// claims come back by accident.

import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { PLANS } from './config/plans.js'

const root = fileURLToPath(new URL('..', import.meta.url))

function walk(dir, found = []) {
  for (const name of readdirSync(dir)) {
    const path = join(dir, name)
    if (statSync(path).isDirectory()) walk(path, found)
    else found.push(path)
  }
  return found
}

const sourceFiles = [...walk(join(root, 'src')), ...walk(join(root, 'api')), join(root, 'index.html'), join(root, 'README.md')]
  .filter((file) => !/\.test\.[jt]sx?$/.test(file))

// Claims that would promise something the product does not do.
const MISLEADING = [
  /upload(s|ing)? (a |your |the )?(prepared )?(videos? )?to youtube/i,
  /youtube (upload|publishing)/i,
  /connect your (youtube|instagram|facebook|tiktok|linkedin|x)\b/i,
  /connected accounts?\b/i,
  /publish(es|ing)? automatically/i,
  /oauth/i,
  /until you choose to upload/i,
]

describe('product scope', () => {
  it('has no social connection or publishing code or endpoints', () => {
    for (const path of ['api/connections.js', 'api/oauth-callback.js', 'api/_lib/providers.js', 'api/_lib/crypto.js', 'src/components/content/YouTubeUploadModal.jsx', 'src/components/settings/ConnectionsSection.jsx', 'src/services/connectionsApi.js', 'src/services/youtube.js']) {
      expect(existsSync(join(root, path)), path).toBe(false)
    }
  })

  it('makes no misleading claims in app code, metadata or the README', () => {
    const hits = []
    for (const file of sourceFiles) {
      const text = readFileSync(file, 'utf8')
      // "Sign in with Google/GitHub" for the person's own TSOMA login is allowed.
      if (file.endsWith('AuthProvider.jsx') || file.endsWith('authProviders.js')) continue
      for (const pattern of MISLEADING) if (pattern.test(text)) hits.push(`${file.replace(root, '')}: ${pattern}`)
    }
    expect(hits).toEqual([])
  })

  it('does not sell connected accounts or platform uploads as plan features', () => {
    for (const plan of Object.values(PLANS)) {
      expect(Object.keys(plan.limits).sort()).toEqual(['brands', 'postsPerMonth', 'seats'])
      expect(Object.keys(plan.features)).not.toContain('youtubeUpload')
    }
  })

  it('has no desktop scripts pointing at a missing Electron folder', () => {
    const pkg = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'))
    const needsElectron = Object.values(pkg.scripts).some((script) => /electron/.test(script)) || Boolean(pkg.main?.includes('electron'))
    expect(needsElectron && !existsSync(join(root, 'electron'))).toBe(false)
  })
})

// The product is called TSOMA. The only places old names may remain are the stored-name
// migration, internal identifiers (storage keys, package and Android ids) and comments.
describe('branding', () => {
  const OLD_NAMES = /multipublish|multi publish|creators space|\bhaven\b|sm management/i
  const allowed = [
    'src/data/workspaceSchema.js', // migrates stored workspace names
    'src/data/constants.js', // internal storage keys
    'src/utils/theme.js', // internal storage key
    'src/components/ui/PWAInstallPrompt.jsx', // internal event name
    'src/components/layout/Header.jsx', // internal event name
    'src/config/downloads.js', // repository URL
    'index.html', // the current production domain (SITE_URL) and the theme storage key
  ]

  it('shows no old product name anywhere a person can read it', () => {
    const offenders = []
    for (const file of sourceFiles) {
      const rel = file.slice(root.length).replace(/\\/g, '/')
      if (allowed.includes(rel) || !/\.(jsx?|html|json)$/.test(rel)) continue
      const text = readFileSync(file, 'utf8')
      // Ignore code comments and class names; look at everything else.
      const visible = text.split('\n').filter((line) => !/^\s*(\/\/|\*|\/\*|\{\/\*)/.test(line)).join('\n')
      if (OLD_NAMES.test(visible.replace(/haven-[a-z-]+/gi, '').replace(/HavenLogo/g, ''))) offenders.push(rel)
    }
    expect(offenders).toEqual([])
  })

  it('has a fixed product name that is not read from settings', () => {
    const settings = readFileSync(join(root, 'src/pages/Settings.jsx'), 'utf8')
    expect(settings).not.toMatch(/name="workspaceName"|productName/i)
  })

  it('ships the brand assets, manifest icons and sitemap', () => {
    for (const path of ['public/brand/tsoma-symbol.svg', 'public/brand/tsoma-logo-light.svg', 'public/brand/tsoma-logo-dark.svg', 'public/brand/icon-192.png', 'public/brand/icon-512.png', 'public/brand/icon-maskable-512.png', 'public/brand/og-image.png', 'public/sitemap.xml', 'public/googlea6b6bb91bf4159a8.html']) {
      expect(existsSync(join(root, path)), path).toBe(true)
    }
    const manifest = JSON.parse(readFileSync(join(root, 'public/manifest.webmanifest'), 'utf8'))
    expect(manifest.name).toBe('TSOMA')
    expect(manifest.icons.some((icon) => icon.purpose === 'maskable')).toBe(true)
  })
})
