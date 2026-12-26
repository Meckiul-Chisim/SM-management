// Protects the logins we store for connected platforms.
//
//  - encrypt / decrypt: AES-256-GCM. A refresh token is useless to anyone who reads the
//    database without the key, and any tampering is detected when decrypting.
//  - signState / verifyState: the "state" value sent to a platform and returned to us after
//    sign-in. It is signed and expires, so nobody can forge a connection for another person.
//
// The key lives only in the server environment (CONNECTIONS_ENCRYPTION_KEY).

import { createCipheriv, createDecipheriv, createHmac, randomBytes, timingSafeEqual } from 'node:crypto'

const b64url = (buffer) => Buffer.from(buffer).toString('base64url')

// Reads the key: 32 random bytes written as base64 (generate with: openssl rand -base64 32).
export function parseKey(value) {
  const key = Buffer.from(String(value || '').trim(), 'base64')
  return key.length === 32 ? key : null
}

export function encrypt(plain, key) {
  const iv = randomBytes(12)
  const cipher = createCipheriv('aes-256-gcm', key, iv)
  const body = Buffer.concat([cipher.update(String(plain), 'utf8'), cipher.final()])
  return ['v1', b64url(iv), b64url(cipher.getAuthTag()), b64url(body)].join('.')
}

export function decrypt(payload, key) {
  const [version, iv, tag, body] = String(payload || '').split('.')
  if (version !== 'v1' || !iv || !tag || !body) throw new Error('Unreadable stored login.')
  const decipher = createDecipheriv('aes-256-gcm', key, Buffer.from(iv, 'base64url'))
  decipher.setAuthTag(Buffer.from(tag, 'base64url'))
  return Buffer.concat([decipher.update(Buffer.from(body, 'base64url')), decipher.final()]).toString('utf8')
}

const sign = (data, key) => b64url(createHmac('sha256', key).update(`state:${data}`).digest())

export function signState(payload, key) {
  const data = b64url(JSON.stringify(payload))
  return `${data}.${sign(data, key)}`
}

// Returns the payload, or null when the value is forged, damaged or expired.
export function verifyState(value, key, now = Date.now()) {
  const [data, signature] = String(value || '').split('.')
  if (!data || !signature) return null
  const expected = Buffer.from(sign(data, key))
  const given = Buffer.from(signature)
  if (expected.length !== given.length || !timingSafeEqual(expected, given)) return null
  try {
    const payload = JSON.parse(Buffer.from(data, 'base64url').toString('utf8'))
    return payload && typeof payload.exp === 'number' && payload.exp > now ? payload : null
  } catch {
    return null
  }
}
