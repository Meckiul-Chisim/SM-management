// Calls to this app's own server endpoints (the files in /api). Every call sends the
// signed-in person's token (when there is one); the server checks it and decides what
// that person may do. A few public endpoints, such as the leaderboard, accept no token.

import { SITE_URL } from '../config/downloads.js'
import { isNativeApp } from '../utils/platform.js'

// The Android app carries its own copy of the pages, so its calls must go to the live site.
const apiUrl = (path) => (isNativeApp() ? `${SITE_URL}${path}` : path)

export class ApiError extends Error {
  constructor(message, code, status) {
    super(message)
    this.code = code
    this.status = status
  }
}

export async function call(path, token, { method = 'GET', body } = {}) {
  let response
  try {
    response = await fetch(apiUrl(path), {
      method,
      headers: { ...(token ? { Authorization: `Bearer ${token}` } : {}), ...(body ? { 'Content-Type': 'application/json' } : {}) },
      body: body ? JSON.stringify(body) : undefined,
    })
  } catch {
    throw new ApiError('Could not reach the server. Check your connection and try again.', 'network', 0)
  }
  const data = await response.json().catch(() => null)
  if (!response.ok) {
    throw new ApiError(data?.error?.message || 'Something went wrong. Please try again.', data?.error?.code || 'error', response.status)
  }
  return data
}

