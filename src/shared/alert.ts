/**
 * The email alert. After the API accepts a request, the browser posts the
 * request to Netlify Forms (urlencoded, to "/"). index.html carries a hidden
 * static form named booking-request with exactly these fields; a test checks
 * the two agree.
 * Owner: ENGINE-RULES. Posted by BOOKING (src/client/api.ts); the static form in
 * index.html is the lead's.
 */
import { PAY_REST_METHODS, siteConfig } from '../site.config'
import { longDate } from './dates'
import { money } from './format'
import { alertSubject, carTitle, spotName } from './messages'
import type { BookingRequest } from './types'

/** Every field the alert form sends, in order. 'email' carries the customer's address. */
export const ALERT_FIELDS = [
  'form-name',
  'bot-field',
  'subject',
  'ref',
  'car',
  'dates',
  'days',
  'spot',
  'add-ons',
  'total',
  'deposit',
  'pay-rest',
  'name',
  'mobile',
  'email',
  'note',
] as const

export type AlertField = (typeof ALERT_FIELDS)[number]

/** The urlencoded body fields for one accepted request. */
export function alertFormFields(
  r: Pick<BookingRequest, 'ref' | 'carId' | 'start' | 'end' | 'spot' | 'addOns' | 'quote' | 'payRest' | 'name' | 'mobile' | 'email' | 'note'>,
): Record<AlertField, string> {
  const addOnNames = r.quote.addOns.length
    ? r.quote.addOns.map((a) => `${a.name} (${money(a.price)})`).join(', ')
    : 'None'
  return {
    'form-name': siteConfig.alertForm.name,
    'bot-field': '',
    subject: alertSubject(r),
    ref: r.ref,
    car: carTitle(r.carId),
    dates: `${longDate(r.start)} to ${longDate(r.end)}`,
    days: String(r.quote.days),
    spot: spotName(r.spot),
    'add-ons': addOnNames,
    total: money(r.quote.total),
    deposit: money(r.quote.deposit),
    'pay-rest': PAY_REST_METHODS.find((m) => m.id === r.payRest)?.name ?? r.payRest,
    name: r.name,
    mobile: r.mobile,
    email: r.email,
    note: r.note,
  }
}

export function encodeForm(fields: Record<string, string>): string {
  return Object.entries(fields)
    .map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(v)}`)
    .join('&')
}
