import type { CapacitorConfig } from '@capacitor/cli'

const config: CapacitorConfig = {
  appId: 'com.multipublish.app',
  appName: 'MultiPublish',
  webDir: 'dist',
  android: {
    // Keep the app on the secure Capacitor origin for local bundled assets.
    allowMixedContent: false,
  },
}

export default config
