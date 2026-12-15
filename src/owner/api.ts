/**
 * The owner API client. Every owner route from the API table in
 * src/shared/api.ts, on the one fetch wrapper (apiFetch). Signed-in state lives
 * only on the server (the cookie is HttpOnly): when a call answers 401, or the
 * server says sign-in is closed, the app is told and goes back to sign in.
 * Never logs bodies: they hold customer details.
 * Owner: OWNER.
 */
import { ApiError, apiFetch } from '../client/http'
import {
  API,
  type CarPatch,
  type DaysBody,
  type DaysResponse,
  type OwnerRequestResponse,
  type OwnerRequestsResponse,
  type OwnerSessionResponse,
} from '../shared/api'
import type { CarId, CarSettings, DiscountRules, PublicState, PushSubscriptionJSONShape } from '../shared/types'

export type SignedOutReason = 'expired' | 'closed'

type Listener = (reason: SignedOutReason) => void
let signedOutListener: Listener | null = null

/** OwnerApp registers here; any later 401 or closed sign-in sends it back to the sign-in screen. */
export function onSignedOut(listener: Listener | null): void {
  signedOutListener = listener
}

type Init = Parameters<typeof apiFetch>[1]

async function call<T>(path: string, init?: Init): Promise<T> {
  try {
    return await apiFetch<T>(path, init)
  } catch (error) {
    if (error instanceof ApiError) {
      if (error.code === 'OWNER_SIGNIN_CLOSED') signedOutListener?.('closed')
      else if (error.status === 401) signedOutListener?.('expired')
    }
    throw error
  }
}

export const ownerApi = {
  session: () => apiFetch<OwnerSessionResponse>(API.ownerSession),
  /** Not wrapped: a wrong passcode is a 401 that belongs to the sign-in form. */
  login: (passcode: string) => apiFetch<OwnerSessionResponse>(API.ownerLogin, { method: 'POST', body: { passcode } }),
  logout: () => apiFetch<{ ok: true }>(API.ownerLogout, { method: 'POST' }),

  state: () => call<PublicState>(API.state),
  requests: () => call<OwnerRequestsResponse>(API.ownerRequests),
  confirm: (id: string) => call<OwnerRequestResponse>(API.ownerConfirm(id), { method: 'POST' }),
  decline: (id: string) => call<OwnerRequestResponse>(API.ownerDecline(id), { method: 'POST' }),
  markPaid: (id: string) => call<OwnerRequestResponse>(API.ownerPaid(id), { method: 'POST' }),
  remove: (id: string) => call<{ ok: true }>(API.ownerRequest(id), { method: 'DELETE' }),

  saveCar: (carId: CarId, patch: CarPatch) =>
    call<{ car: CarSettings }>(API.ownerCar(carId), { method: 'PATCH', body: patch }),
  setDays: (body: DaysBody) => call<DaysResponse>(API.ownerDays, { method: 'POST', body }),
  saveRules: (rules: DiscountRules) => call<{ rules: DiscountRules }>(API.ownerRules, { method: 'PUT', body: rules }),
  setReviewHidden: (reviewId: string, hidden: boolean) =>
    call<{ hiddenReviews: string[] }>(API.ownerReview(reviewId), { method: 'PUT', body: { hidden } }),

  pushKey: () => call<{ publicKey: string }>(API.ownerPushKey),
  pushSubscribe: (subscription: PushSubscriptionJSONShape) =>
    call<{ ok: true }>(API.ownerPushSubscribe, { method: 'POST', body: { subscription } }),
  pushUnsubscribe: (endpoint: string) =>
    call<{ ok: true }>(API.ownerPushUnsubscribe, { method: 'POST', body: { endpoint } }),
  pushTest: () => call<{ sent: number }>(API.ownerPushTest, { method: 'POST' }),
}

/** Plain words for a failed call. The server's own messages are already plain. */
export function problemText(error: unknown): string {
  if (error instanceof ApiError) {
    if (error.code === 'NETWORK') return 'We could not reach the server. Check the connection and try again.'
    if (error.code === 'PUSH_NOT_AVAILABLE') return 'Alerts are not set up on the server yet.'
    if (error.message) return error.message
  }
  return 'Something went wrong. Try again.'
}
