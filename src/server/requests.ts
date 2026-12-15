/**
 * The request lifecycle: requested -> confirmed -> paid, or declined.
 * - Sending a request takes no days; confirming takes them (start through end).
 * - The server never trusts a total from the browser: it quotes again from
 *   the stores through src/shared (the same PublicState and quoteTrip the
 *   screen uses) and refuses a total that does not match to the cent.
 * - The availability check uses every stored mark and request, not only the
 *   public window.
 * Owner: ENGINE-API.
 */
import type { CreateRequestResponse, OwnerRequestResponse, OwnerRequestsResponse } from '../shared/api'
import { firstClash, holdsDays, rangeProblem, takenDays, tripDays } from '../shared/availability'
import { dayLabel, todayInChicago } from '../shared/dates'
import { pushForNewRequest } from '../shared/messages'
import { totalMatches } from '../shared/pricing'
import { quoteTrip, RANGE_PROBLEM_TEXT } from '../shared/state'
import type { BookingRequest, ISODate } from '../shared/types'
import { validateRequestInput } from '../shared/validate'
import { isRequestId, newRef, newRequestId } from './crypto'
import {
  carTaken,
  loadDayMarks,
  loadRequest,
  loadRequests,
  loadSnapshot,
  newestFirst,
  publicState,
  publicStatus,
  removeRequest,
  saveRequest,
} from './data'
import type { Deps } from './deps'
import { ApiFailure, asRecord, json, readJSON } from './http'
import { alertOwners } from './push'
import { PUBLIC_WRITES, takeTry } from './rate'

const NOT_FOUND = 'We could not find that request.'

/** The hidden website field. A person never fills it in. */
function honeypotFilled(body: unknown): boolean {
  const website = asRecord(body)?.website
  if (website === undefined || website === null) return false
  return typeof website !== 'string' || website.trim() !== ''
}

/** POST /api/requests */
export async function createRequest(req: Request, deps: Deps): Promise<Response> {
  if (req.headers.get('sec-fetch-site') === 'cross-site') {
    throw new ApiFailure('BAD_ORIGIN', 'Please send your request from this site.')
  }
  const now = deps.now()
  const allowed = await takeTry(deps.stores.private, PUBLIC_WRITES, deps.ip, now.getTime())
  if (!allowed.ok) {
    throw new ApiFailure(
      'RATE_LIMITED',
      'Too many requests from this connection. Please wait a few minutes and try again.',
      undefined,
      { 'Retry-After': String(allowed.retryAfterSeconds) },
    )
  }

  const body = await readJSON(req)
  if (honeypotFilled(body)) throw new ApiFailure('SPAM', 'This request could not be sent.')
  const checked = validateRequestInput(body)
  if (!checked.ok) {
    const [first] = checked.errors
    throw new ApiFailure('INVALID', first.message, first.field)
  }
  const input = checked.value

  const today = todayInChicago(now)
  const snapshot = await loadSnapshot(deps.stores, today)
  const problem = rangeProblem({
    start: input.start,
    end: input.end,
    today,
    taken: carTaken(snapshot, input.carId),
    paused: snapshot.cars[input.carId].settings.paused,
  })
  if (problem) throw new ApiFailure(problem, RANGE_PROBLEM_TEXT[problem])

  const { quote } = quoteTrip(publicState(snapshot), input.carId, input.start, input.end, input.addOns)
  if (!totalMatches(input.shownTotal, quote)) {
    throw new ApiFailure('TOTAL_MISMATCH', 'The price changed while you were booking. Please look at the new total and send again.')
  }

  const stamp = now.toISOString()
  const request: BookingRequest = {
    id: newRequestId(),
    ref: newRef(new Set(snapshot.requests.map((r) => r.ref))),
    carId: input.carId,
    start: input.start,
    end: input.end,
    spot: input.spot,
    addOns: input.addOns,
    quote,
    payRest: input.payRest,
    name: input.name,
    mobile: input.mobile,
    email: input.email,
    note: input.note,
    status: 'requested',
    createdAt: stamp,
    updatedAt: stamp,
  }
  await saveRequest(deps.stores, request)
  await alertOwners(deps, pushForNewRequest(request))

  const answer: CreateRequestResponse = { id: request.id, ref: request.ref, status: 'requested', quote }
  return json(answer, 201)
}

async function mustLoad(deps: Deps, id: string): Promise<BookingRequest> {
  const request = isRequestId(id) ? await loadRequest(deps.stores, id) : null
  if (!request) throw new ApiFailure('NOT_FOUND', NOT_FOUND)
  return request
}

/** GET /api/requests/:id. Ids that are not 43-character base64url never reach storage. */
export async function requestStatus(id: string, deps: Deps): Promise<Response> {
  return json(publicStatus(await mustLoad(deps, id)))
}

/* ------------------------------------------------------------------ */
/* Owner                                                                */
/* ------------------------------------------------------------------ */

function oneRequest(request: BookingRequest): Response {
  const answer: OwnerRequestResponse = { request }
  return json(answer)
}

export async function ownerList(deps: Deps): Promise<Response> {
  const answer: OwnerRequestsResponse = { requests: newestFirst(await loadRequests(deps.stores)) }
  return json(answer)
}

function clashMessage(day: ISODate, request: BookingRequest, requests: readonly BookingRequest[]): string {
  const other = requests.find(
    (r) =>
      r.id !== request.id &&
      r.carId === request.carId &&
      holdsDays(r.status) &&
      tripDays(r.start, r.end).indexOf(day) !== -1,
  )
  return other
    ? `${dayLabel(day)} is already taken by ${other.ref}.`
    : `${dayLabel(day)} is marked taken for this car.`
}

/** Only from requested (again on a confirmed one changes nothing). The days are checked again first. */
export async function ownerConfirm(id: string, deps: Deps): Promise<Response> {
  const request = await mustLoad(deps, id)
  if (request.status === 'confirmed') return oneRequest(request)
  if (request.status !== 'requested') {
    throw new ApiFailure('WRONG_STATE', `This request is ${request.status}, so it cannot be confirmed.`)
  }
  const [requests, marks] = await Promise.all([loadRequests(deps.stores), loadDayMarks(deps.stores, request.carId)])
  const taken = takenDays(request.carId, marks.taken, requests, request.id)
  const clash = firstClash(taken, request.start, request.end)
  if (clash) throw new ApiFailure('DATES_TAKEN', clashMessage(clash, request, requests))

  const stamp = deps.now().toISOString()
  const confirmed: BookingRequest = { ...request, status: 'confirmed', confirmedAt: stamp, updatedAt: stamp }
  await saveRequest(deps.stores, confirmed)
  return oneRequest(confirmed)
}

/** From requested or confirmed; frees the days. A paid request cannot be declined. */
export async function ownerDecline(id: string, deps: Deps): Promise<Response> {
  const request = await mustLoad(deps, id)
  if (request.status === 'declined') return oneRequest(request)
  if (request.status === 'paid') throw new ApiFailure('WRONG_STATE', 'A paid request cannot be declined.')
  const stamp = deps.now().toISOString()
  const declined: BookingRequest = { ...request, status: 'declined', declinedAt: stamp, updatedAt: stamp }
  await saveRequest(deps.stores, declined)
  return oneRequest(declined)
}

/** From confirmed (again on a paid one changes nothing). */
export async function ownerMarkPaid(id: string, deps: Deps): Promise<Response> {
  const request = await mustLoad(deps, id)
  if (request.status === 'paid') return oneRequest(request)
  if (request.status !== 'confirmed') {
    throw new ApiFailure('WRONG_STATE', 'Only a confirmed request can be marked paid.')
  }
  const stamp = deps.now().toISOString()
  const paid: BookingRequest = { ...request, status: 'paid', paidBy: 'owner', paidAt: stamp, updatedAt: stamp }
  await saveRequest(deps.stores, paid)
  return oneRequest(paid)
}

/** Removes the request in any state, freeing its days. Deleting one that is already gone is fine. */
export async function ownerDelete(id: string, deps: Deps): Promise<Response> {
  if (!isRequestId(id)) throw new ApiFailure('NOT_FOUND', NOT_FOUND)
  await removeRequest(deps.stores, id)
  return json({ ok: true })
}
