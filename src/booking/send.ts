/**
 * Sending one request, in order:
 * 1. refresh live state and quote again; if the dates were taken or the total
 *    moved, stop and show the new total (never send a total they did not see);
 * 2. POST /api/requests with the total they saw;
 * 3. on 201: keep the trip on this device, then post the email alert. The
 *    alert is fire-and-forget: a failed post never changes the outcome.
 * Only a 201 with an id and a reference is "sent".
 * Owner: BOOKING.
 */
import { createRequest, postAlert } from '../client/api'
import type { CreateRequestResponse } from '../shared/api'
import type { RangeProblem } from '../shared/availability'
import { quoteTrip } from '../shared/state'
import type { PublicState, RequestInput } from '../shared/types'
import { addTrip } from './device'
import { failureOf, type Failure } from './failure'

export type SendOutcome =
  | { kind: 'sent'; response: CreateRequestResponse }
  | { kind: 'changed'; from: number; to: number }
  | { kind: 'problem'; problem: RangeProblem }
  | { kind: 'failed'; failure: Failure }

export async function sendRequest(input: RequestInput, refresh: () => Promise<PublicState>): Promise<SendOutcome> {
  const fresh = await refresh()
  const now = quoteTrip(fresh, input.carId, input.start, input.end, input.addOns)
  if (now.problem) return { kind: 'problem', problem: now.problem }
  if (now.quote.total !== input.shownTotal) return { kind: 'changed', from: input.shownTotal, to: now.quote.total }

  let response: CreateRequestResponse
  try {
    response = await createRequest(input)
  } catch (error) {
    return { kind: 'failed', failure: failureOf(error) }
  }

  addTrip({
    id: response.id,
    ref: response.ref,
    carId: input.carId,
    start: input.start,
    end: input.end,
    spot: input.spot,
    total: response.quote.total,
    deposit: response.quote.deposit,
    email: input.email,
    createdAt: new Date().toISOString(),
  })
  void postAlert({
    ref: response.ref,
    carId: input.carId,
    start: input.start,
    end: input.end,
    spot: input.spot,
    addOns: input.addOns,
    quote: response.quote,
    payRest: input.payRest,
    name: input.name,
    mobile: input.mobile,
    email: input.email,
    note: input.note,
  })
  return { kind: 'sent', response }
}
