/**
 * Owner sign-in. Fails closed: with no OWNER_PASSCODE there is no sign-in at
 * all, and every owner route answers 503.
 * - The passcode is compared in constant time (SHA-256 both, timingSafeEqual).
 * - 5 tries per 15 minutes per address (./rate.ts); the 6th is refused even
 *   with the right passcode. A success clears the address's count.
 * - A success sets tr_owner = base64url({ iat, exp }) + '.' + HMAC-SHA256,
 *   HttpOnly, Secure, SameSite=Strict, 30 days. The signing key mixes the
 *   secret kept in the private blob 'cookie-secret' (32 random bytes, made on
 *   first use) with the passcode, so changing the passcode signs every phone out.
 * - Every owner route needs that cookie (signature and expiry) and a
 *   same-origin request: see sameOrigin.
 * Owner: ENGINE-API.
 */
import { ENV, OWNER_COOKIE, type OwnerSessionResponse } from '../shared/api'
import { hmacSha256, randomSecret, sameText } from './crypto'
import type { Deps } from './deps'
import { ApiFailure, asRecord, json, readJSON } from './http'
import { clearTries, LOGIN_TRIES, takeTry } from './rate'
import { KEYS } from './storage'

/** 30 days. */
export const SESSION_SECONDS = 30 * 24 * 60 * 60

const CLOSED = 'Owner sign-in is not set up yet.'
const OTHER_SITE = 'This request did not come from this site.'

/** The passcode, or null when sign-in is closed (missing or blank). */
export function ownerPasscode(deps: Deps): string | null {
  const value = deps.env(ENV.passcode)?.trim()
  return value ? value : null
}

/**
 * Owner requests must come from this site's own pages:
 * - Sec-Fetch-Site, when sent, is same-origin or none;
 * - non-GET requests carry an Origin equal to the request's own origin;
 * - a GET that carries an Origin must match it too.
 */
export function sameOrigin(req: Request): boolean {
  const site = req.headers.get('sec-fetch-site')
  if (site !== null && site !== 'same-origin' && site !== 'none') return false
  const origin = req.headers.get('origin')
  const own = new URL(req.url).origin
  const method = req.method.toUpperCase()
  if (method === 'GET' || method === 'HEAD') return origin === null || origin === own
  return origin === own
}

function cookieHeader(value: string, maxAge: number): string {
  return `${OWNER_COOKIE}=${value}; HttpOnly; Secure; SameSite=Strict; Path=/; Max-Age=${maxAge}`
}

/** Set-Cookie that removes the owner cookie. */
export const CLEAR_COOKIE = cookieHeader('', 0)

function ownerCookies(header: string | null): string[] {
  if (!header) return []
  const values: string[] = []
  for (const part of header.split(';')) {
    const eq = part.indexOf('=')
    if (eq !== -1 && part.slice(0, eq).trim() === OWNER_COOKIE) values.push(part.slice(eq + 1).trim())
  }
  return values
}

async function storedSecret(deps: Deps): Promise<string | null> {
  const stored = await deps.stores.private.getJSON<{ secret?: unknown }>(KEYS.cookieSecret)
  return stored && typeof stored.secret === 'string' && stored.secret.length >= 43 ? stored.secret : null
}

async function secretForSigning(deps: Deps): Promise<string> {
  const existing = await storedSecret(deps)
  if (existing) return existing
  const secret = randomSecret()
  await deps.stores.private.setJSON(KEYS.cookieSecret, { secret })
  return secret
}

function signingKey(secret: string, passcode: string): Buffer {
  return hmacSha256(Buffer.from(secret, 'base64url'), `owner-session:${passcode}`)
}

function signature(key: Buffer, body: string): string {
  return hmacSha256(key, body).toString('base64url')
}

const B64URL_RE = /^[A-Za-z0-9_-]+$/

function cookieValid(value: string, key: Buffer, nowSeconds: number): boolean {
  const parts = value.split('.')
  if (parts.length !== 2) return false
  const [body, sig] = parts
  if (body.length > 256 || !B64URL_RE.test(body) || !B64URL_RE.test(sig)) return false
  if (!sameText(sig, signature(key, body))) return false
  let claims: Record<string, unknown> | null
  try {
    claims = asRecord(JSON.parse(Buffer.from(body, 'base64url').toString('utf8')))
  } catch {
    return false
  }
  const iat = claims?.iat
  const exp = claims?.exp
  if (!Number.isSafeInteger(iat) || !Number.isSafeInteger(exp)) return false
  const issued = iat as number
  const expires = exp as number
  return issued <= nowSeconds + 60 && nowSeconds < expires && expires - issued <= SESSION_SECONDS
}

type SessionState = 'none' | 'valid' | 'invalid'

async function sessionState(req: Request, deps: Deps, passcode: string): Promise<SessionState> {
  const values = ownerCookies(req.headers.get('cookie'))
  if (values.length === 0) return 'none'
  const secret = await storedSecret(deps)
  if (!secret) return 'invalid'
  const key = signingKey(secret, passcode)
  const nowSeconds = Math.floor(deps.now().getTime() / 1000)
  return values.some((value) => cookieValid(value, key, nowSeconds)) ? 'valid' : 'invalid'
}

/** The gate in front of every owner route: 503 closed, 403 other site, 401 not signed in. */
export async function requireOwner(req: Request, deps: Deps): Promise<void> {
  const passcode = ownerPasscode(deps)
  if (!passcode) throw new ApiFailure('OWNER_SIGNIN_CLOSED', CLOSED)
  if (!sameOrigin(req)) throw new ApiFailure('BAD_ORIGIN', OTHER_SITE)
  const state = await sessionState(req, deps, passcode)
  if (state === 'valid') return
  throw new ApiFailure('UNAUTHORIZED', 'Please sign in.', undefined, state === 'invalid' ? { 'Set-Cookie': CLEAR_COOKIE } : {})
}

/** GET /api/owner/session. Never 401: it says whether this phone is signed in and whether sign-in is open. */
export async function ownerSession(req: Request, deps: Deps): Promise<Response> {
  const passcode = ownerPasscode(deps)
  if (!passcode) return json({ signedIn: false, configured: false } satisfies OwnerSessionResponse)
  if (!sameOrigin(req)) throw new ApiFailure('BAD_ORIGIN', OTHER_SITE)
  const signedIn = (await sessionState(req, deps, passcode)) === 'valid'
  return json({ signedIn, configured: true } satisfies OwnerSessionResponse)
}

/** POST /api/owner/login { passcode }. */
export async function ownerLogin(req: Request, deps: Deps): Promise<Response> {
  const passcode = ownerPasscode(deps)
  if (!passcode) throw new ApiFailure('OWNER_SIGNIN_CLOSED', CLOSED)
  if (!sameOrigin(req)) throw new ApiFailure('BAD_ORIGIN', OTHER_SITE)
  const typed = asRecord(await readJSON(req))?.passcode
  if (typeof typed !== 'string') throw new ApiFailure('INVALID', 'Enter the passcode.', 'passcode')

  const nowMs = deps.now().getTime()
  const tries = await takeTry(deps.stores.private, LOGIN_TRIES, deps.ip, nowMs)
  if (!tries.ok) {
    const minutes = Math.ceil(tries.retryAfterSeconds / 60)
    throw new ApiFailure(
      'TOO_MANY_TRIES',
      `Too many tries. Try again in ${minutes} ${minutes === 1 ? 'minute' : 'minutes'}.`,
      undefined,
      { 'Retry-After': String(tries.retryAfterSeconds) },
    )
  }
  if (!sameText(typed.trim(), passcode)) throw new ApiFailure('WRONG_PASSCODE', 'That passcode is not right.', 'passcode')
  await clearTries(deps.stores.private, LOGIN_TRIES, deps.ip)

  const key = signingKey(await secretForSigning(deps), passcode)
  const issued = Math.floor(nowMs / 1000)
  const body = Buffer.from(JSON.stringify({ iat: issued, exp: issued + SESSION_SECONDS }), 'utf8').toString('base64url')
  const cookie = cookieHeader(`${body}.${signature(key, body)}`, SESSION_SECONDS)
  return json({ signedIn: true, configured: true } satisfies OwnerSessionResponse, 200, { 'Set-Cookie': cookie })
}

/** POST /api/owner/logout. Behind the owner gate; clears the cookie. */
export async function ownerLogout(): Promise<Response> {
  return json({ ok: true }, 200, { 'Set-Cookie': CLEAR_COOKIE })
}
