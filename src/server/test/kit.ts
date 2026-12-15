/**
 * Test kit for the API: in-memory stores, a fixed clock, a fake push sender,
 * and helpers that call the router the way the browser and Stripe do.
 * Every name, number and address in here is made up.
 * Owner: ENGINE-API.
 */
import { createHmac } from 'node:crypto'
import { API, type ApiErrorBody, type CreateRequestResponse } from '../../shared/api'
import { quoteTrip } from '../../shared/state'
import type { BookingRequest, PublicState, PushPayload, RequestInput } from '../../shared/types'
import type { Deps } from '../deps'
import { memoryStores } from '../memory'
import type { PushSender, VapidDetails } from '../push'
import { handle } from '../router'
import { KEYS } from '../storage'

export const ORIGIN = 'https://touchroad.test'
export const PASSCODE = 'gulf-breeze-7314'
export const WEBHOOK_SECRET = 'whsec_kit_0123456789abcdef'
/** Noon in Destin on 15 Dec 2026: today is 2026-12-15 in America/Chicago. */
export const NOON = new Date('2026-12-15T18:00:00.000Z')
export const TODAY = '2026-12-15'
export const HOME_IP = '203.0.113.7'

/** A made-up customer. */
export const CUSTOMER = {
  name: 'Robin Quayle',
  mobile: '(850) 555-0147',
  email: 'robin.quayle@example.com',
  note: 'Landing on flight 2287 around 4pm',
} as const

export interface SentPush {
  endpoint: string
  payload: PushPayload
  vapid: VapidDetails
}

/** A push sender that records what it was given. Status per endpoint, 201 by default. */
export function fakePush() {
  const sent: SentPush[] = []
  const status = new Map<string, number>()
  let unreachable = false
  const sender: PushSender = {
    async send(subscription, payload, vapid) {
      if (unreachable) throw new Error('push service unreachable')
      sent.push({ endpoint: subscription.endpoint, payload, vapid })
      return { statusCode: status.get(subscription.endpoint) ?? 201 }
    },
  }
  return {
    sender,
    sent,
    status,
    setUnreachable(value: boolean) {
      unreachable = value
    },
  }
}

export interface CallOptions {
  body?: unknown
  /** Raw body text, sent as is. */
  raw?: string
  cookie?: string
  /** The Origin header. Defaults to this site for every method but GET; null sends none. */
  origin?: string | null
  headers?: Record<string, string>
}

export async function errorOf(res: Response): Promise<{ status: number; code: string; message: string; field?: string }> {
  const body = (await res.json()) as ApiErrorBody
  return { status: res.status, ...body.error }
}

export function stripeSignature(body: string, secret: string, t: number): string {
  return `t=${t},v1=${createHmac('sha256', secret).update(`${t}.${body}`, 'utf8').digest('hex')}`
}

export function checkoutEvent(args: {
  id: string
  amount: number
  currency?: string
  paymentStatus?: string
  type?: string
}): Record<string, unknown> {
  return {
    id: 'evt_kit_0001',
    object: 'event',
    type: args.type ?? 'checkout.session.completed',
    data: {
      object: {
        id: 'cs_test_kit_0001',
        object: 'checkout.session',
        client_reference_id: args.id,
        amount_total: args.amount,
        currency: args.currency ?? 'usd',
        payment_status: args.paymentStatus ?? 'paid',
      },
    },
  }
}

export type Kit = ReturnType<typeof kit>

export function kit(options: { env?: Record<string, string | undefined> } = {}) {
  const stores = memoryStores()
  const push = fakePush()
  const env: Record<string, string | undefined> = {
    OWNER_PASSCODE: PASSCODE,
    STRIPE_WEBHOOK_SECRET: WEBHOOK_SECRET,
    ...options.env,
  }
  let now = NOON
  const deps: Deps = { stores, env: (name) => env[name], ip: HOME_IP, now: () => now, push: push.sender }

  /** Every key read from the requests store, in order. */
  const requestReads: string[] = []
  const readRequest = stores.requests.getJSON.bind(stores.requests)
  stores.requests.getJSON = <T>(key: string): Promise<T | null> => {
    requestReads.push(key)
    return readRequest<T>(key)
  }

  let ownerCookie: string | null = null

  async function call(method: string, path: string, opts: CallOptions = {}): Promise<Response> {
    const headers: Record<string, string> = { ...opts.headers }
    const origin = opts.origin === undefined ? (method === 'GET' ? null : ORIGIN) : opts.origin
    if (origin !== null) headers.origin = origin
    if (opts.cookie) headers.cookie = opts.cookie
    let body: string | undefined
    if (opts.raw !== undefined) body = opts.raw
    else if (opts.body !== undefined) {
      body = JSON.stringify(opts.body)
      headers['content-type'] = 'application/json'
    }
    return handle(new Request(ORIGIN + path, { method, headers, body }), deps)
  }

  async function state(): Promise<PublicState> {
    const res = await call('GET', API.state)
    if (res.status !== 200) throw new Error(`state answered ${res.status}`)
    return (await res.json()) as PublicState
  }

  /** A complete request body whose shownTotal is what the screen would show from live state. */
  async function input(overrides: Partial<RequestInput> = {}): Promise<RequestInput> {
    const base: RequestInput = {
      carId: 'mirage-2023',
      start: '2026-12-20',
      end: '2026-12-23',
      spot: 'vps',
      addOns: [],
      payRest: 'venmo',
      ...CUSTOMER,
      shownTotal: 0,
      website: '',
      ...overrides,
    }
    if (overrides.shownTotal !== undefined) return base
    const { quote } = quoteTrip(await state(), base.carId, base.start, base.end, base.addOns)
    return { ...base, shownTotal: quote.total }
  }

  async function send(overrides: Partial<RequestInput> = {}): Promise<Response> {
    return call('POST', API.requests, { body: await input(overrides) })
  }

  async function create(overrides: Partial<RequestInput> = {}): Promise<CreateRequestResponse> {
    const res = await send(overrides)
    if (res.status !== 201) throw new Error(`create answered ${res.status}: ${await res.text()}`)
    return (await res.json()) as CreateRequestResponse
  }

  async function signIn(): Promise<string> {
    const res = await call('POST', API.ownerLogin, { body: { passcode: PASSCODE } })
    const setCookie = res.headers.get('set-cookie')
    if (res.status !== 200 || !setCookie) throw new Error(`sign-in answered ${res.status}`)
    return setCookie.split(';')[0]
  }

  /** A call with the owner's cookie (signed in on first use). */
  async function owner(method: string, path: string, opts: CallOptions = {}): Promise<Response> {
    ownerCookie ??= await signIn()
    return call(method, path, { ...opts, cookie: opts.cookie ?? ownerCookie })
  }

  async function stored(id: string): Promise<BookingRequest | null> {
    return stores.requests.getJSON<BookingRequest>(KEYS.request(id))
  }

  async function webhook(event: unknown, opts: { secret?: string; t?: number; raw?: string } = {}): Promise<Response> {
    const raw = opts.raw ?? JSON.stringify(event)
    const t = opts.t ?? Math.floor(now.getTime() / 1000)
    return call('POST', API.stripeWebhook, {
      raw,
      origin: null,
      headers: { 'content-type': 'application/json', 'stripe-signature': stripeSignature(raw, opts.secret ?? WEBHOOK_SECRET, t) },
    })
  }

  return {
    deps,
    stores,
    push,
    env,
    requestReads,
    call,
    state,
    input,
    send,
    create,
    signIn,
    owner,
    stored,
    webhook,
    now: () => now,
    setNow(date: Date) {
      now = date
    },
    advance(ms: number) {
      now = new Date(now.getTime() + ms)
    },
    setIp(ip: string) {
      deps.ip = ip
    },
  }
}
