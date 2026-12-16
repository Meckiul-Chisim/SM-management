// @vitest-environment node
// Guards the product scope: Creators Space plans and organises content. It does not connect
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
      // "Sign in with Google/GitHub" for the person's own Creators Space login is allowed.
      if (file.endsWith('AuthProvider.jsx') || file.endsWith('authProviders.js')) continue
      for (const pattern of MISLEADING) if (pattern.test(text)) hits.push(`${file.replace(root, '')}: ${pattern}`)
    }
    expect(hits).toEqual([])
  })

  it('does not sell connected accounts or platform uploads as plan features', () => {
    for (const plan of Object.values(PLANS)) {
      expect(Object.keys(plan.limits).sort()).toEqual(['brands', 'postsPerMonth'])
      expect(Object.keys(plan.features)).not.toContain('youtubeUpload')
    }
  })

  it('has no desktop scripts pointing at a missing Electron folder', () => {
    const pkg = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'))
    const needsElectron = Object.values(pkg.scripts).some((script) => /electron/.test(script)) || Boolean(pkg.main?.includes('electron'))
    expect(needsElectron && !existsSync(join(root, 'electron'))).toBe(false)
  })
})
