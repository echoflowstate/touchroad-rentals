/**
 * The router of the one function: /api/* by path and method (the table is
 * API in src/shared/api.ts).
 * - Unknown path: 404 NOT_FOUND. Known path, wrong method: 405 with Allow.
 * - Owner routes pass the owner gate first (./auth.ts). The session and login
 *   routes apply the sign-in rules themselves.
 * - Any thrown error that is not an API refusal answers 500 SERVER with a
 *   plain message. No stack is sent, and the log line holds only the route
 *   template and the error's class, never a body.
 * Owner: ENGINE-API.
 */
import { todayInChicago } from '../shared/dates'
import { ownerLogin, ownerLogout, ownerSession, requireOwner } from './auth'
import { loadSnapshot, publicState } from './data'
import type { Deps } from './deps'
import { ApiFailure, errorResponse, json } from './http'
import { patchCar, putReview, putRules, setDays } from './owner'
import { pushKeyRoute, pushSubscribeRoute, pushTestRoute, pushUnsubscribeRoute } from './push'
import { createRequest, ownerConfirm, ownerDecline, ownerDelete, ownerList, ownerMarkPaid, requestStatus } from './requests'
import { stripeWebhook } from './stripe'

export type { Deps } from './deps'

type Method = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE'
type Run = (req: Request, deps: Deps, params: string[]) => Promise<Response>

interface Route {
  method: Method
  /** '/api/requests/:id' */
  template: string
  pattern: RegExp
  owner: boolean
  run: Run
}

function route(method: Method, template: string, owner: boolean, run: Run): Route {
  return { method, template, pattern: new RegExp(`^${template.replace(/:[A-Za-z]+/g, '([^/]+)')}$`), owner, run }
}

/** GET /api/state */
async function stateRoute(deps: Deps): Promise<Response> {
  const snapshot = await loadSnapshot(deps.stores, todayInChicago(deps.now()))
  return json(publicState(snapshot))
}

const PUBLIC = false
const OWNER = true

const ROUTES: readonly Route[] = [
  route('GET', '/api/state', PUBLIC, (_req, deps) => stateRoute(deps)),
  route('POST', '/api/requests', PUBLIC, createRequest),
  route('GET', '/api/requests/:id', PUBLIC, (_req, deps, [id]) => requestStatus(id, deps)),

  route('GET', '/api/owner/session', PUBLIC, ownerSession),
  route('POST', '/api/owner/login', PUBLIC, ownerLogin),
  route('POST', '/api/owner/logout', OWNER, () => ownerLogout()),
  route('GET', '/api/owner/requests', OWNER, (_req, deps) => ownerList(deps)),
  route('POST', '/api/owner/requests/:id/confirm', OWNER, (_req, deps, [id]) => ownerConfirm(id, deps)),
  route('POST', '/api/owner/requests/:id/decline', OWNER, (_req, deps, [id]) => ownerDecline(id, deps)),
  route('POST', '/api/owner/requests/:id/paid', OWNER, (_req, deps, [id]) => ownerMarkPaid(id, deps)),
  route('DELETE', '/api/owner/requests/:id', OWNER, (_req, deps, [id]) => ownerDelete(id, deps)),
  route('PATCH', '/api/owner/cars/:carId', OWNER, (req, deps, [carId]) => patchCar(carId, req, deps)),
  route('POST', '/api/owner/days', OWNER, setDays),
  route('PUT', '/api/owner/rules', OWNER, putRules),
  route('PUT', '/api/owner/reviews/:reviewId', OWNER, (req, deps, [reviewId]) => putReview(reviewId, req, deps)),
  route('GET', '/api/owner/push/key', OWNER, (_req, deps) => pushKeyRoute(deps)),
  route('POST', '/api/owner/push/subscribe', OWNER, pushSubscribeRoute),
  route('POST', '/api/owner/push/unsubscribe', OWNER, pushUnsubscribeRoute),
  route('POST', '/api/owner/push/test', OWNER, (_req, deps) => pushTestRoute(deps)),

  route('POST', '/api/stripe/webhook', PUBLIC, stripeWebhook),
]

const NOT_FOUND = 'Not found.'

function decodeSegment(segment: string): string {
  try {
    return decodeURIComponent(segment)
  } catch {
    throw new ApiFailure('NOT_FOUND', NOT_FOUND)
  }
}

export async function handle(req: Request, deps: Deps): Promise<Response> {
  let label = 'unrouted'
  try {
    const pathname = new URL(req.url).pathname.replace(/\/+$/, '')
    const matching = ROUTES.filter((r) => r.pattern.test(pathname))
    if (matching.length === 0) return errorResponse('NOT_FOUND', NOT_FOUND)
    const method = req.method.toUpperCase()
    const hit = matching.find((r) => r.method === method)
    if (!hit) {
      return errorResponse('METHOD_NOT_ALLOWED', 'That method is not allowed here.', undefined, {
        Allow: matching.map((r) => r.method).join(', '),
      })
    }
    label = `${hit.method} ${hit.template}`
    const params = (hit.pattern.exec(pathname) ?? []).slice(1).map(decodeSegment)
    if (hit.owner) await requireOwner(req, deps)
    return await hit.run(req, deps, params)
  } catch (error) {
    if (error instanceof ApiFailure) return errorResponse(error.code, error.message, error.field, error.headers)
    console.error(`[api] SERVER ${label} ${error instanceof Error ? error.name : typeof error}`)
    return errorResponse('SERVER', 'Something went wrong on our side. Please try again.')
  }
}
