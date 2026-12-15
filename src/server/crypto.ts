/**
 * Hashes, signatures, random ids and constant-time comparison (node:crypto).
 * Owner: ENGINE-API.
 */
import { createHash, createHmac, randomBytes, randomInt, timingSafeEqual } from 'node:crypto'

export function sha256(text: string): Buffer {
  return createHash('sha256').update(text, 'utf8').digest()
}

export function sha256Hex(text: string): string {
  return sha256(text).toString('hex')
}

export function hmacSha256(key: string | Buffer, data: string): Buffer {
  return createHmac('sha256', key).update(data, 'utf8').digest()
}

/**
 * Constant-time string equality. Both sides are hashed to 32 bytes first, so
 * neither the content nor the length of a secret leaks through timing.
 */
export function sameText(a: string, b: string): boolean {
  return timingSafeEqual(sha256(a), sha256(b))
}

/** A fresh secret: 32 random bytes, base64url. */
export function randomSecret(): string {
  return randomBytes(32).toString('base64url')
}

/** The customer's key for a request: 32 random bytes as base64url (43 characters). */
export function newRequestId(): string {
  return randomBytes(32).toString('base64url')
}

const REQUEST_ID_RE = /^[A-Za-z0-9_-]{43}$/

export function isRequestId(value: unknown): value is string {
  return typeof value === 'string' && REQUEST_ID_RE.test(value)
}

/** Letters of the short reference: no 0, 1, I, L, O or U, so it reads aloud cleanly. */
export const REF_ALPHABET = '23456789ABCDEFGHJKMNPQRSTVWXYZ'
export const REF_LENGTH = 5

export function randomRef(): string {
  let out = 'TR-'
  for (let i = 0; i < REF_LENGTH; i++) out += REF_ALPHABET[randomInt(REF_ALPHABET.length)]
  return out
}

/** A reference no stored request uses. */
export function newRef(inUse: ReadonlySet<string>): string {
  for (let i = 0; i < 100; i++) {
    const ref = randomRef()
    if (!inUse.has(ref)) return ref
  }
  throw new Error('No free reference')
}
