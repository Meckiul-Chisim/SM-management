/* global __APP_BUILD_ID__ */
// Id of the release this copy of the app was built from (injected by Vite, see vite.config.js).
// Local development has no id, so update checks stay off there.
export const APP_BUILD_ID = typeof __APP_BUILD_ID__ === 'undefined' ? 'dev' : __APP_BUILD_ID__
