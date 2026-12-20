/* global process */
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { defineConfig } from 'vitest/config'

// One id per release. Vercel and the Android workflow both build the same commit on main,
// so the website and the APK built from it share an id. The app compares its own id with
// /version.json on the live site to know when a newer release exists.
const BUILD_ID =
  process.env.VERCEL_GIT_COMMIT_SHA || process.env.GITHUB_SHA || `local-${Date.now()}`

// Writes dist/version.json next to the app so a running copy can ask "is there a newer build?".
function versionFile() {
  return {
    name: 'tsoma-version-file',
    generateBundle() {
      this.emitFile({
        type: 'asset',
        fileName: 'version.json',
        source: JSON.stringify({ build: BUILD_ID }),
      })
    },
  }
}

export default defineConfig({
  plugins: [react(), tailwindcss(), versionFile()],
  define: { __APP_BUILD_ID__: JSON.stringify(BUILD_ID) },
  test: {
    environment: 'jsdom',
    setupFiles: ['./src/test/setup.js'],
    css: false,
    testTimeout: 15000,
  },
})
