/**
 * Web push to the owners' phones. A message carries car, dates and reference
 * only: never a customer's name, mobile, email or note (the payloads come
 * from src/shared/messages.ts).
 * - VAPID keys are made on first use with web-push's generateVAPIDKeys() and
 *   kept in the private blob 'vapid'. Subject: mailto: + siteConfig.email.
 * - One subscription per device, under push/<sha256(endpoint)>.
 * - A device the push service reports gone (404 or 410) is removed.
 * Owner: ENGINE-API.
 */
import { generateVAPIDKeys, sendNotification, WebPushError } from 'web-push'
import { pushTest } from '../shared/messages'
import type { PushPayload, PushSubscriptionJSONShape } from '../shared/types'
import { siteConfig } from '../site.config'
import { sha256Hex } from './crypto'
import type { Deps } from './deps'
import { ApiFailure, asRecord, json, readJSON } from './http'
import { KEYS, type Stores } from './storage'

export interface VapidDetails {
  subject: string
  publicKey: string
  privateKey: string
}

export interface PushResult {
  /** The push service's HTTP status. */
  statusCode: number
}

/** Sends one message to one device. Rejects only when the push service could not be reached. */
export interface PushSender {
  send(subscription: PushSubscriptionJSONShape, payload: PushPayload, vapid: VapidDetails): Promise<PushResult>
}

/** The real sender: web-push's sendNotification. */
export const webPushSender: PushSender = {
  async send(subscription, payload, vapid) {
    try {
      const result = await sendNotification(subscription, JSON.stringify(payload), {
        vapidDetails: vapid,
        TTL: 24 * 60 * 60,
        urgency: 'high',
        timeout: 5000,
      })
      return { statusCode: result.statusCode }
    } catch (error) {
      if (error instanceof WebPushError) return { statusCode: error.statusCode }
      throw error
    }
  },
}

interface VapidKeys {
  publicKey: string
  privateKey: string
}

export function vapidSubject(): string {
  return `mailto:${siteConfig.email}`
}

/** The VAPID keys, made and stored on first use. */
export async function vapidKeys(stores: Stores): Promise<VapidKeys> {
  const stored = await stores.private.getJSON<Partial<VapidKeys>>(KEYS.vapid)
  if (stored && typeof stored.publicKey === 'string' && stored.publicKey && typeof stored.privateKey === 'string' && stored.privateKey) {
    return { publicKey: stored.publicKey, privateKey: stored.privateKey }
  }
  let made: VapidKeys
  try {
    const keys = generateVAPIDKeys()
    made = { publicKey: keys.publicKey, privateKey: keys.privateKey }
  } catch {
    throw new ApiFailure('PUSH_NOT_AVAILABLE', 'Alerts are not available right now.')
  }
  await stores.private.setJSON(KEYS.vapid, made)
  return made
}

const MAX_ENDPOINT_CHARS = 2048
const KEY_RE = /^[A-Za-z0-9_-]+={0,2}$/

function isKey(value: unknown, maxChars: number): value is string {
  return typeof value === 'string' && value.length <= maxChars && KEY_RE.test(value)
}

function isPushEndpoint(value: unknown): value is string {
  if (typeof value !== 'string' || value.length > MAX_ENDPOINT_CHARS) return false
  try {
    return new URL(value).protocol === 'https:'
  } catch {
    return false
  }
}

/** A browser PushSubscription as JSON (https endpoint, both keys), or null when it is not one. */
export function parseSubscription(value: unknown): PushSubscriptionJSONShape | null {
  const s = asRecord(value)
  const keys = asRecord(s?.keys)
  const endpoint = s?.endpoint
  const p256dh = keys?.p256dh
  const auth = keys?.auth
  const expirationTime = s?.expirationTime
  if (!isPushEndpoint(endpoint) || !isKey(p256dh, 200) || !isKey(auth, 100)) return null
  if (expirationTime !== undefined && expirationTime !== null) {
    if (typeof expirationTime !== 'number' || !Number.isFinite(expirationTime)) return null
  }
  return { endpoint, expirationTime: typeof expirationTime === 'number' ? expirationTime : null, keys: { p256dh, auth } }
}

function subscriptionKey(endpoint: string): string {
  return KEYS.push(sha256Hex(endpoint))
}

async function loadDevices(stores: Stores): Promise<{ key: string; subscription: PushSubscriptionJSONShape }[]> {
  const keys = await stores.private.list(KEYS.pushPrefix)
  const values = await Promise.all(keys.map((key) => stores.private.getJSON<unknown>(key)))
  const devices: { key: string; subscription: PushSubscriptionJSONShape }[] = []
  keys.forEach((key, i) => {
    const subscription = parseSubscription(values[i])
    if (subscription) devices.push({ key, subscription })
  })
  return devices
}

/** Sends one message to every device. Answers how many took it, and removes the devices that are gone. */
export async function pushToAll(deps: Deps, payload: PushPayload): Promise<number> {
  const devices = await loadDevices(deps.stores)
  if (devices.length === 0) return 0
  const vapid: VapidDetails = { subject: vapidSubject(), ...(await vapidKeys(deps.stores)) }
  const results = await Promise.allSettled(devices.map((device) => deps.push.send(device.subscription, payload, vapid)))
  let sent = 0
  const gone: string[] = []
  results.forEach((result, i) => {
    if (result.status !== 'fulfilled') return
    const { statusCode } = result.value
    if (statusCode >= 200 && statusCode < 300) sent += 1
    else if (statusCode === 404 || statusCode === 410) gone.push(devices[i].key)
  })
  await Promise.all(gone.map((key) => deps.stores.private.delete(key)))
  return sent
}

/** An alert after a request or a payment. A push problem never fails the route that sends it. */
export async function alertOwners(deps: Deps, payload: PushPayload): Promise<void> {
  try {
    await pushToAll(deps, payload)
  } catch {
    // The request or payment is already stored; the owner app lists it either way.
  }
}

/* ------------------------------------------------------------------ */
/* Owner routes                                                         */
/* ------------------------------------------------------------------ */

export async function pushKeyRoute(deps: Deps): Promise<Response> {
  const { publicKey } = await vapidKeys(deps.stores)
  return json({ publicKey })
}

export async function pushSubscribeRoute(req: Request, deps: Deps): Promise<Response> {
  const subscription = parseSubscription(asRecord(await readJSON(req))?.subscription)
  if (!subscription) throw new ApiFailure('INVALID', 'This phone did not send a usable alert subscription.', 'subscription')
  await deps.stores.private.setJSON(subscriptionKey(subscription.endpoint), {
    ...subscription,
    createdAt: deps.now().toISOString(),
  })
  return json({ ok: true })
}

export async function pushUnsubscribeRoute(req: Request, deps: Deps): Promise<Response> {
  const endpoint = asRecord(await readJSON(req))?.endpoint
  if (typeof endpoint !== 'string' || endpoint.length === 0 || endpoint.length > MAX_ENDPOINT_CHARS) {
    throw new ApiFailure('INVALID', 'This phone did not send its alert address.', 'endpoint')
  }
  await deps.stores.private.delete(subscriptionKey(endpoint))
  return json({ ok: true })
}

export async function pushTestRoute(deps: Deps): Promise<Response> {
  const sent = await pushToAll(deps, pushTest())
  return json({ sent })
}
