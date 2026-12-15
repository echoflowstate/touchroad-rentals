/**
 * The API table. Every path, body, response and error code the browser and the
 * functions share. JSON in, JSON out. Errors are always
 *   { error: { code: ApiErrorCode, message: string, field?: string } }
 * with the HTTP status listed beside the code.
 *
 * Served by one Netlify Function (netlify/functions/api.mts) at /api/*.
 */
import type {
  BookingRequest,
  CarId,
  CarSettings,
  DiscountRules,
  ISODate,
  PublicRequestStatus,
  PublicState,
  PushSubscriptionJSONShape,
  RequestInput,
} from './types'

export const API = {
  /* public */
  state: '/api/state', //                                   GET   -> PublicState
  requests: '/api/requests', //                             POST  RequestInput -> CreateRequestResponse
  request: (id: string) => `/api/requests/${encodeURIComponent(id)}`, // GET -> PublicRequestStatus

  /* owner (session cookie + same Origin) */
  ownerSession: '/api/owner/session', //                    GET   -> OwnerSessionResponse
  ownerLogin: '/api/owner/login', //                        POST  { passcode } -> OwnerSessionResponse
  ownerLogout: '/api/owner/logout', //                      POST  -> { ok: true }
  ownerRequests: '/api/owner/requests', //                  GET   -> { requests: BookingRequest[] }
  ownerConfirm: (id: string) => `/api/owner/requests/${encodeURIComponent(id)}/confirm`, // POST -> { request }
  ownerDecline: (id: string) => `/api/owner/requests/${encodeURIComponent(id)}/decline`, // POST -> { request }
  ownerPaid: (id: string) => `/api/owner/requests/${encodeURIComponent(id)}/paid`, //       POST -> { request }
  ownerRequest: (id: string) => `/api/owner/requests/${encodeURIComponent(id)}`, //         DELETE -> { ok: true }
  ownerCar: (carId: CarId) => `/api/owner/cars/${carId}`, // PATCH CarPatch -> { car: CarSettings }
  ownerDays: '/api/owner/days', //                          POST  DaysBody -> { carId, taken, prices }
  ownerRules: '/api/owner/rules', //                        PUT   DiscountRules -> { rules }
  ownerReview: (reviewId: string) => `/api/owner/reviews/${encodeURIComponent(reviewId)}`, // PUT { hidden } -> { hiddenReviews }
  ownerPushKey: '/api/owner/push/key', //                   GET   -> { publicKey }
  ownerPushSubscribe: '/api/owner/push/subscribe', //       POST  { subscription } -> { ok: true }
  ownerPushUnsubscribe: '/api/owner/push/unsubscribe', //   POST  { endpoint } -> { ok: true }
  ownerPushTest: '/api/owner/push/test', //                 POST  -> { sent: number }

  /* Stripe */
  stripeWebhook: '/api/stripe/webhook', //                  POST  (raw Stripe event) -> { received: true }
} as const

/** Error codes and their HTTP statuses. */
export const API_ERRORS = {
  BAD_JSON: 400,
  INVALID: 400, //              a field failed validation; `field` names it
  BAD_DATES: 400,
  END_BEFORE_START: 400,
  START_IN_PAST: 400,
  TOO_LONG: 400,
  TOTAL_MISMATCH: 409, //       the shown total does not match the server's quote
  DATES_TAKEN: 409, //          request or confirm clashes with taken days
  CAR_PAUSED: 409,
  WRONG_STATE: 409, //          e.g. confirming a declined request
  UNKNOWN_CAR: 404,
  NOT_FOUND: 404,
  METHOD_NOT_ALLOWED: 405,
  RATE_LIMITED: 429,
  SPAM: 400, //                 honeypot filled
  UNAUTHORIZED: 401, //         no or bad owner cookie
  WRONG_PASSCODE: 401,
  TOO_MANY_TRIES: 429, //       5 tries per 15 minutes per address
  BAD_ORIGIN: 403,
  OWNER_SIGNIN_CLOSED: 503, //  OWNER_PASSCODE is not set
  WEBHOOK_NOT_CONFIGURED: 503, // STRIPE_WEBHOOK_SECRET is not set
  BAD_SIGNATURE: 400,
  PUSH_NOT_AVAILABLE: 503,
  SERVER: 500,
} as const

export type ApiErrorCode = keyof typeof API_ERRORS

export interface ApiErrorBody {
  error: { code: ApiErrorCode; message: string; field?: string }
}

/* ------------------------------------------------------------------ */
/* Bodies and responses                                                 */
/* ------------------------------------------------------------------ */

export type CreateRequestBody = RequestInput

export interface CreateRequestResponse {
  /** The full id (the customer's key) and the short reference. */
  id: string
  ref: string
  status: 'requested'
  /** The server's quote, frozen into the request. */
  quote: BookingRequest['quote']
}

export type RequestStatusResponse = PublicRequestStatus
export type StateResponse = PublicState

export interface OwnerSessionResponse {
  signedIn: boolean
  /** False when OWNER_PASSCODE is missing: sign-in is closed. */
  configured: boolean
}

export interface OwnerLoginBody {
  passcode: string
}

export interface OwnerRequestsResponse {
  requests: BookingRequest[]
}

export interface OwnerRequestResponse {
  request: BookingRequest
}

/** PATCH /api/owner/cars/:carId. Any subset. */
export type CarPatch = Partial<CarSettings>

export type DaysAction = 'taken' | 'free' | 'price' | 'base'

/**
 * POST /api/owner/days.
 * - taken: mark the dates taken.
 * - free: clear the owner's taken mark (request days stay taken until the
 *   request is declined or deleted).
 * - price: set the owner's day price (cents) on the dates.
 * - base: clear the owner's day price so the dates use the base price.
 * At most 400 dates per call.
 */
export interface DaysBody {
  carId: CarId
  dates: ISODate[]
  action: DaysAction
  /** Cents. Required for 'price'. */
  price?: number
}

export interface DaysResponse {
  carId: CarId
  /** The owner's marks after the change (not including request days). */
  taken: ISODate[]
  prices: Record<ISODate, number>
}

export type RulesBody = DiscountRules

export interface ReviewBody {
  hidden: boolean
}

export interface PushSubscribeBody {
  subscription: PushSubscriptionJSONShape
}

export interface PushUnsubscribeBody {
  endpoint: string
}

/** Netlify Functions owner route cookie name. */
export const OWNER_COOKIE = 'tr_owner'

/** Netlify environment variables. The only two this project reads. */
export const ENV = {
  passcode: 'OWNER_PASSCODE',
  stripeSecret: 'STRIPE_WEBHOOK_SECRET',
} as const
