/**
 * Ready-made messages and links: the texts between owner and customer, the
 * deposit link, the alert subject, and push payloads.
 * Owner: ENGINE-RULES.
 */
import { getCar } from '../data/fleet'
import { DEPOSIT_LINKS, fill, siteConfig, SPOTS, type DepositAmount, type SpotId } from '../site.config'
import { shortDate } from './dates'
import type { BookingRequest, CarId, ISODate, PushPayload } from './types'

export function carTitle(carId: CarId): string {
  return getCar(carId)?.title ?? carId
}

export function spotName(spot: SpotId): string {
  return SPOTS.find((s) => s.id === spot)?.name ?? spot
}

export function firstName(name: string): string {
  return name.trim().split(/\s+/)[0] ?? ''
}

/**
 * The deposit payment link for a request: the public link for the amount,
 * with client_reference_id set to the request id and prefilled_email set.
 */
export function depositLink(amountDollars: DepositAmount, requestId: string, email?: string): string {
  const url = new URL(DEPOSIT_LINKS[amountDollars])
  url.searchParams.set('client_reference_id', requestId)
  if (email) url.searchParams.set('prefilled_email', email)
  return url.toString()
}

/** The deposit amounts in whole dollars, ascending: one per payment link in site.config. */
export const DEPOSIT_AMOUNTS: readonly DepositAmount[] = Object.keys(DEPOSIT_LINKS).map(Number) as DepositAmount[]

/** True for a deposit amount (whole dollars) that has a payment link. */
export function isDepositAmount(value: unknown): value is DepositAmount {
  return typeof value === 'number' && (DEPOSIT_AMOUNTS as readonly number[]).indexOf(value) !== -1
}

/** Deposit cents to the DepositAmount key, or null for an amount with no link. */
export function depositAmountOf(cents: number): DepositAmount | null {
  const dollars = cents / 100
  return isDepositAmount(dollars) ? dollars : null
}

/** Owner's ready-made text to a confirmed customer (approved template). */
export function ownerTextToCustomer(r: Pick<BookingRequest, 'id' | 'name' | 'email' | 'carId' | 'start' | 'end' | 'spot' | 'quote'>): string {
  const amount = depositAmountOf(r.quote.deposit)
  return fill(siteConfig.copy.ownerText, {
    firstName: firstName(r.name),
    car: carTitle(r.carId),
    start: shortDate(r.start),
    end: shortDate(r.end),
    spot: spotName(r.spot),
    deposit: r.quote.deposit / 100,
    link: amount ? depositLink(amount, r.id, r.email) : '',
  })
}

/** Customer's ready-made text to the owners (approved template). */
export function customerTextToOwner(args: { carId: CarId; start: ISODate; end: ISODate; ref: string }): string {
  return fill(siteConfig.copy.customerText, {
    car: carTitle(args.carId),
    start: shortDate(args.start),
    end: shortDate(args.end),
    ref: args.ref,
  })
}

/** sms: link with a body. Works on iOS and Android ('?&body=' is the cross-platform form). */
export function smsHref(e164: string, body?: string): string {
  return body ? `sms:${e164}?&body=${encodeURIComponent(body)}` : `sms:${e164}`
}

export function telHref(e164: string): string {
  return `tel:${e164}`
}

export function mailtoHref(to: string, subject?: string, body?: string): string {
  const params: string[] = []
  if (subject) params.push(`subject=${encodeURIComponent(subject)}`)
  if (body) params.push(`body=${encodeURIComponent(body)}`)
  return `mailto:${to}${params.length ? `?${params.join('&')}` : ''}`
}

/** Subject of the email alert. [Preview] first while the preview switch is on. */
export function alertSubject(r: { ref: string; carId: CarId; start: ISODate; end: ISODate }): string {
  const prefix = siteConfig.preview ? siteConfig.alertForm.subjectPrefixPreview : ''
  return `${prefix}New request ${r.ref}: ${carTitle(r.carId)}, ${shortDate(r.start)} to ${shortDate(r.end)}`
}

/** Push for a new request. Car, dates and reference only. Never customer details. */
export function pushForNewRequest(r: Pick<BookingRequest, 'ref' | 'carId' | 'start' | 'end'>): PushPayload {
  return {
    title: 'New request',
    body: `${carTitle(r.carId)}, ${shortDate(r.start)} to ${shortDate(r.end)}. Ref ${r.ref}.`,
    url: '/owner',
    tag: `req-${r.ref}`,
  }
}

/** Push for a paid deposit. Car, dates and reference only. */
export function pushForPaid(r: Pick<BookingRequest, 'ref' | 'carId' | 'start' | 'end'>): PushPayload {
  return {
    title: 'Deposit paid',
    body: `${carTitle(r.carId)}, ${shortDate(r.start)} to ${shortDate(r.end)}. Ref ${r.ref}.`,
    url: '/owner',
    tag: `paid-${r.ref}`,
  }
}

export function pushTest(): PushPayload {
  return { title: siteConfig.ownerAppName, body: 'Alerts are on for this phone.', url: '/owner', tag: 'test' }
}
