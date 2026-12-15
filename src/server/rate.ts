/**
 * Fixed-window counters per address in the private store, under
 * rate/<bucket>/<sha256(ip)>. The address itself is never stored.
 * Owner: ENGINE-API.
 */
import { sha256Hex } from './crypto'
import { KEYS, type KV } from './storage'

export interface RateRule {
  bucket: string
  limit: number
  windowMs: number
}

/** Owner sign-in: 5 tries per 15 minutes per address. */
export const LOGIN_TRIES: RateRule = { bucket: 'login', limit: 5, windowMs: 15 * 60_000 }

/** Public writes (new requests): 6 per 10 minutes per address. */
export const PUBLIC_WRITES: RateRule = { bucket: 'write', limit: 6, windowMs: 10 * 60_000 }

interface RateRecord {
  count: number
  /** Epoch ms when the window ends. */
  resetAt: number
}

export type RateAnswer = { ok: true } | { ok: false; retryAfterSeconds: number }

function rateKey(rule: RateRule, ip: string): string {
  return KEYS.rate(rule.bucket, sha256Hex(ip))
}

/**
 * Counts one try for this address. Refused (and not counted) once the address
 * has used all its tries in the current window.
 */
export async function takeTry(kv: KV, rule: RateRule, ip: string, nowMs: number): Promise<RateAnswer> {
  const key = rateKey(rule, ip)
  const stored = await kv.getJSON<Partial<RateRecord>>(key)
  const live =
    stored &&
    typeof stored.count === 'number' &&
    typeof stored.resetAt === 'number' &&
    stored.resetAt > nowMs &&
    stored.resetAt <= nowMs + rule.windowMs
      ? { count: stored.count, resetAt: stored.resetAt }
      : null
  if (live && live.count >= rule.limit) {
    return { ok: false, retryAfterSeconds: Math.max(1, Math.ceil((live.resetAt - nowMs) / 1000)) }
  }
  const next: RateRecord = live
    ? { count: live.count + 1, resetAt: live.resetAt }
    : { count: 1, resetAt: nowMs + rule.windowMs }
  await kv.setJSON(key, next)
  return { ok: true }
}

export async function clearTries(kv: KV, rule: RateRule, ip: string): Promise<void> {
  await kv.delete(rateKey(rule, ip))
}
