// Where the Android app is downloaded from. The "Build Android APK" workflow uploads the
// latest build to this GitHub release on every release of the app.
export const ANDROID_APK_URL = 'https://github.com/Meckiul-Chisim/SM-management/releases/download/android-latest/TSOMA.apk'

// The live site. The Android app ships its own copy of the pages, so it asks this address
// whether a newer release exists.
export const SITE_URL = 'https://multipublish.vercel.app'
