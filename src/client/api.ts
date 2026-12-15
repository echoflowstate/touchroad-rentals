/**
 * The public API client: live state, sending a request, and a request's
 * status. Built on apiFetch, so every failure is an ApiError with a code.
 * Also the email alert post to Netlify Forms, sent after the API accepts a
 * request. Never logs bodies: they hold customer details.
 * Owner: BOOKING.
 */
import { alertFormFields, encodeForm } from '../shared/alert'
import {
  API,
  type CreateRequestBody,
  type CreateRequestResponse,
  type RequestStatusResponse,
  type StateResponse,
} from '../shared/api'
import type { BookingRequest } from '../shared/types'
import { ApiError, apiFetch } from './http'

export function getState(signal?: AbortSignal): Promise<StateResponse> {
  return apiFetch<StateResponse>(API.state, { signal })
}

function isCreated(value: unknown): value is CreateRequestResponse {
  const v = value as Partial<CreateRequestResponse> | null
  return (
    !!v &&
    typeof v.id === 'string' &&
    v.id.length > 0 &&
    typeof v.ref === 'string' &&
    v.ref.length > 0 &&
    !!v.quote &&
    typeof v.quote.total === 'number' &&
    typeof v.quote.deposit === 'number'
  )
}

/**
 * POST /api/requests. Resolves only when the server stored the request and
 * answered with its id, reference and quote; anything else is an ApiError.
 */
export async function createRequest(body: CreateRequestBody): Promise<CreateRequestResponse> {
  const data = await apiFetch<unknown>(API.requests, { method: 'POST', body })
  if (!isCreated(data)) throw new ApiError('SERVER', 'The server did not confirm the request.', 200)
  return data
}

export function getRequestStatus(id: string, signal?: AbortSignal): Promise<RequestStatusResponse> {
  return apiFetch<RequestStatusResponse>(API.request(id), { signal })
}

export type AlertSource = Pick<
  BookingRequest,
  'ref' | 'carId' | 'start' | 'end' | 'spot' | 'addOns' | 'quote' | 'payRest' | 'name' | 'mobile' | 'email' | 'note'
>

/**
 * Posts the email alert to Netlify Forms. Resolves true when the post was
 * accepted, false otherwise. Never rejects: the request is already stored,
 * so a failed alert must not change what the customer sees.
 */
export async function postAlert(request: AlertSource): Promise<boolean> {
  try {
    const response = await fetch('/', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: encodeForm(alertFormFields(request)),
      keepalive: true,
    })
    return response.ok
  } catch {
    return false
  }
}
