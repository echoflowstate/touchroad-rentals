/**
 * Deposits: POST /api/stripe/webhook. This project holds only the webhook
 * signing secret (STRIPE_WEBHOOK_SECRET): no Stripe package, no API key. The
 * signature is checked here with node:crypto, as Stripe documents it:
 *   Stripe-Signature: t=<unix seconds>,v1=<hex>[,v1=<hex>...]
 *   signed payload  = `${t}.${raw body}`, expected = HMAC-SHA256(secret) as hex.
 * A completed, paid checkout for a confirmed request, in usd, for exactly the
 * request's deposit, marks it paid. Anything else changes nothing and still
 * answers 200, so Stripe does not retry forever.
 * Owner: ENGINE-API.
 */
import { ENV } from '../shared/api'
import { pushForPaid } from '../shared/messages'
import type { BookingRequest } from '../shared/types'
import { hmacSha256, isRequestId, sameText } from './crypto'
import { loadRequest, saveRequest } from './data'
import type { Deps } from './deps'
import { ApiFailure, asRecord, json } from './http'
import { alertOwners } from './push'

/** A signature more than this many seconds from now (either way) is refused. */
export const SIGNATURE_TOLERANCE_SECONDS = 300

/** True when one v1 signature in the header matches the raw body and the timestamp is fresh. */
export function stripeSignatureMatches(
  rawBody: string,
  header: string | null,
  secret: string,
  nowSeconds: number,
): boolean {
  if (!header || !secret) return false
  const stamps: string[] = []
  const signatures: string[] = []
  for (const item of header.split(',')) {
    const eq = item.indexOf('=')
    if (eq === -1) continue
    const key = item.slice(0, eq).trim()
    const value = item.slice(eq + 1).trim()
    if (key === 't') stamps.push(value)
    else if (key === 'v1') signatures.push(value)
  }
  if (stamps.length !== 1 || !/^\d{1,12}$/.test(stamps[0]) || signatures.length === 0) return false
  const t = stamps[0]
  if (Math.abs(nowSeconds - Number(t)) > SIGNATURE_TOLERANCE_SECONDS) return false
  const expected = hmacSha256(secret, `${t}.${rawBody}`).toString('hex')
  let matched = false
  for (const signature of signatures) if (sameText(signature, expected)) matched = true
  return matched
}

const UNREADABLE_EVENT = 'The event could not be read.'

export async function stripeWebhook(req: Request, deps: Deps): Promise<Response> {
  const secret = deps.env(ENV.stripeSecret)?.trim()
  if (!secret) throw new ApiFailure('WEBHOOK_NOT_CONFIGURED', 'The payment webhook is not set up.')
  const raw = await req.text()
  const nowSeconds = Math.floor(deps.now().getTime() / 1000)
  if (!stripeSignatureMatches(raw, req.headers.get('stripe-signature'), secret, nowSeconds)) {
    throw new ApiFailure('BAD_SIGNATURE', 'The signature does not match.')
  }
  let event: unknown
  try {
    event = JSON.parse(raw)
  } catch {
    throw new ApiFailure('BAD_JSON', UNREADABLE_EVENT)
  }
  const record = asRecord(event)
  if (!record) throw new ApiFailure('BAD_JSON', UNREADABLE_EVENT)
  await applyEvent(record, deps)
  return json({ received: true })
}

async function applyEvent(event: Record<string, unknown>, deps: Deps): Promise<void> {
  if (event.type !== 'checkout.session.completed') return
  const session = asRecord(asRecord(event.data)?.object)
  if (!session || session.payment_status !== 'paid' || session.currency !== 'usd') return
  const id = session.client_reference_id
  if (!isRequestId(id)) return
  const request = await loadRequest(deps.stores, id)
  if (!request || request.status !== 'confirmed' || session.amount_total !== request.quote.deposit) return
  const stamp = deps.now().toISOString()
  const paid: BookingRequest = { ...request, status: 'paid', paidBy: 'stripe', paidAt: stamp, updatedAt: stamp }
  await saveRequest(deps.stores, paid)
  await alertOwners(deps, pushForPaid(paid))
}
