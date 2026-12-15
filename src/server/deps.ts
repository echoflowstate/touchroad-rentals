/**
 * What every route gets from the outside world. The Netlify entry builds the
 * real one; tests build one with in-memory stores, a fixed clock and a fake
 * push sender.
 * Owner: ENGINE-API.
 */
import type { PushSender } from './push'
import type { Stores } from './storage'

export interface Deps {
  stores: Stores
  /** An environment variable, or undefined when it is not set. */
  env: (name: string) => string | undefined
  /** The caller's address. Only its SHA-256 is ever stored (rate limits). */
  ip: string
  now: () => Date
  push: PushSender
}
