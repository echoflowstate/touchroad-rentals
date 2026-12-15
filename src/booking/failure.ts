/**
 * Why a request was not sent, in plain words, and where "Try again" leads.
 * Owner: BOOKING.
 */
import { ApiError } from '../client/http'
import { RANGE_PROBLEM_TEXT } from '../shared/state'

export type StepId = 'trip' | 'you' | 'send'

export interface Failure {
  code: ApiError['code']
  /** The reason, in plain words. */
  reason: string
  /** The step "Try again" returns to. */
  step: StepId
  /** For INVALID: the field the server named. */
  field?: string
  /** True when the fix is new dates. */
  needsDates: boolean
}

/** The customer's own fields, on step 2. */
export const YOU_FIELDS = ['name', 'mobile', 'email', 'payRest', 'note'] as const
export type YouField = (typeof YOU_FIELDS)[number]

export function isYouField(field: string | undefined): field is YouField {
  return !!field && (YOU_FIELDS as readonly string[]).indexOf(field) !== -1
}

const TRIP_FIELDS = ['carId', 'start', 'end', 'spot', 'addOns']

const FIELD_LABELS: Record<string, string> = {
  name: 'your name',
  mobile: 'your mobile number',
  email: 'your email',
  payRest: 'how you will pay the rest',
  note: 'your note',
  spot: 'the pick-up spot',
  addOns: 'the add-ons',
  start: 'the pick-up date',
  end: 'the return date',
  carId: 'the car',
  shownTotal: 'the total',
}

const TRY_LATER = 'Try again in a moment, or call or text us.'

export function failureOf(error: unknown): Failure {
  const e = error instanceof ApiError ? error : new ApiError('SERVER', '', 0)
  const plain = (reason: string, step: StepId = 'send', needsDates = false): Failure => ({
    code: e.code,
    reason,
    step,
    needsDates,
  })
  switch (e.code) {
    case 'NETWORK':
      return plain('We could not reach our server. Check your connection and try again.')
    case 'DATES_TAKEN':
      return plain('This car was just taken on some of these dates. Pick other dates and send again.', 'trip', true)
    case 'TOTAL_MISMATCH':
      return plain('The price changed while you were sending. Check the new total and send again.')
    case 'START_IN_PAST':
      return plain(`${RANGE_PROBLEM_TEXT.START_IN_PAST} Pick new dates and send again.`, 'trip', true)
    case 'TOO_LONG':
    case 'END_BEFORE_START':
    case 'BAD_DATES':
      return plain(RANGE_PROBLEM_TEXT[e.code], 'trip', true)
    case 'CAR_PAUSED':
      return plain(`${RANGE_PROBLEM_TEXT.CAR_PAUSED} Call or text us.`, 'trip')
    case 'RATE_LIMITED':
      return plain('Too many requests came from this connection. Wait a few minutes and try again, or call or text us.')
    case 'UNKNOWN_CAR':
      return plain('We could not find this car. Call or text us.', 'trip')
    case 'INVALID': {
      const field = e.field
      const label = field ? FIELD_LABELS[field] : undefined
      const reason = label ? `Check ${label}. ${e.message}`.trim() : `Something in the form needs a fix. ${e.message}`.trim()
      const step: StepId = isYouField(field) ? 'you' : field && TRIP_FIELDS.indexOf(field) !== -1 ? 'trip' : 'send'
      return { code: e.code, reason, step, field, needsDates: field === 'start' || field === 'end' }
    }
    case 'SPAM':
      return plain('This form could not send your request. Call or text us instead.')
    default:
      return plain(`Something went wrong on our side. ${TRY_LATER}`)
  }
}
