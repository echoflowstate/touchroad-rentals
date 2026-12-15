/**
 * The business facts and approved copy for Touch Road Rentals.
 *
 * Every phone number, email, place, payment link and approved sentence on the
 * site is read from this file. Nothing here is typed inline anywhere else.
 * Car facts live in src/data/fleet.ts and reviews in src/data/reviews.ts.
 */

export const AREAS = [
  'Niceville',
  'Crestview',
  'Mary Esther',
  'Fort Walton',
  'Shalimar',
  'Valparaiso',
  'Destin',
  'Freeport',
  'Sandestin',
  'Santa Rosa',
] as const

export type Area = (typeof AREAS)[number]

export const SPOTS = [
  {
    id: 'vps',
    name: 'Destin-Fort Walton Beach Airport (VPS)',
    short: 'Airport (VPS)',
    note: null,
  },
  {
    id: 'palm',
    name: 'Palm Street, Destin',
    short: 'Palm Street',
    note: 'We send the exact address when we confirm your trip.',
  },
] as const

export type SpotId = (typeof SPOTS)[number]['id']

/** In this order everywhere: first is the main line. */
export const PHONES = [
  { display: '(850) 368-8854', e164: '+18503688854' },
  { display: '(347) 639-8695', e164: '+13476398695' },
] as const

export const EMAIL = 'touchroadrentals@gmail.com'

/** How the rest is paid at pick-up. Names in type only, no brand marks. */
export const PAY_REST_METHODS = [
  { id: 'paypal', name: 'PayPal' },
  { id: 'venmo', name: 'Venmo' },
  { id: 'zelle', name: 'Zelle' },
  { id: 'applepay', name: 'Apple Pay' },
] as const

export type PayRestId = (typeof PAY_REST_METHODS)[number]['id']

/**
 * Public payment links for the deposit, by amount in whole dollars. The
 * Trips page adds client_reference_id (the request id) and prefilled_email.
 * Going live: replace these with the owners' own links if they change.
 */
export const DEPOSIT_LINKS = {
  100: 'https://buy.stripe.com/14A28q4Qy5aw74w53BcQU0n',
  150: 'https://buy.stripe.com/eVq14m4Qy5awfB253BcQU0o',
} as const

export type DepositAmount = keyof typeof DEPOSIT_LINKS

export const TIME_ZONE = 'America/Chicago'

export const siteConfig = {
  /**
   * The preview switch. While true: the ribbon shows, the sent screen says it
   * was a test request, the alert subject starts with [Preview], and
   * netlify.toml sends X-Robots-Tag "noindex, nofollow" on every path.
   * A test fails if this and netlify.toml disagree.
   */
  preview: true,

  name: 'Touch Road Rentals',
  shortName: 'Touch Road',
  ownerAppName: 'Touch Road Owner',
  city: 'Destin',
  state: 'Florida',
  region: 'Emerald Coast',
  timeZone: TIME_ZONE,

  phones: PHONES,
  email: EMAIL,
  spots: SPOTS,
  areas: AREAS,
  payRest: PAY_REST_METHODS,
  depositLinks: DEPOSIT_LINKS,

  meta: {
    title: 'Touch Road Rentals - rent for less on the Emerald Coast',
    description:
      'Car rental with our own cars, based in Destin, Florida. Pick your dates, see the whole price, and send a request. We confirm every trip with you personally.',
  },

  /** Approved copy. Tighten if you must; add no new claim. {count} is derived. */
  copy: {
    headline: 'Rent for less on the Emerald Coast.',
    pricePromise: 'The price you see is the price you drive.',
    directLine: 'Rent direct from a local fleet, not a counter.',
    hero: '{count} cars based in Destin. Pick your dates, see the whole price, and send a request. We confirm every trip with you personally.',
    feePlate: 'BOOKING FEE $0',
    whyTitle: 'No counter, no lot, no fee stack.',
    whyBody:
      'Touch Road Rentals is a small local fleet. There is no rental counter and no line to stand in. Nothing is added at the end.',
    gapReason: 'These dates fill a gap between two trips, so they cost less.',
    deposit: 'Deposit ${amount}. Paid online after we confirm your dates.',
    paying:
      'Pay the deposit online by card or Apple Pay. Pay the rest at pick-up by PayPal, Venmo, Zelle or Apple Pay.',
    steps: [
      { n: 1, title: 'Pick it', body: 'Choose your dates and a car. The total you see is the whole price.' },
      { n: 2, title: 'Request it', body: 'Send your request. We confirm your dates by text or email.' },
      { n: 3, title: 'Pay the deposit', body: 'Online, after we confirm.' },
      { n: 4, title: 'Drive it', body: 'Meet us at the airport or on Palm Street and take the keys.' },
    ],
    reviewsHeading: 'What renters say',
    sent: 'Request sent. We confirm your dates by text or email.',
    sentPreviewNote: '(preview site - this is a test request)',
    underForm: 'We use your details only to handle this request.',
    ribbon: 'Preview site - bookings open soon.',
    addOnsNote: 'We confirm add-ons with your dates.',
    booking: 'Touch Road Rentals confirms it personally by text or email.',
    /** Owner's ready-made text to a customer. */
    ownerText:
      'Hi {firstName}, this is Touch Road Rentals. Your {car} is confirmed for {start} to {end}. Pick-up: {spot}. Please pay your ${deposit} deposit here: {link}',
    /** Customer's ready-made text to the owners. */
    customerText: 'Hi, I just sent a request on your site: {car}, {start} to {end}. Ref {ref}.',
    noteHint: 'Flight number or arrival time',
    tripsDepositReturn: 'Thanks - we are checking your payment',
  },

  /** Alert form for email notifications (Netlify Forms). */
  alertForm: {
    name: 'booking-request',
    honeypot: 'bot-field',
    subjectPrefixPreview: '[Preview] ',
  },

  /** Keys for this device's own storage. */
  storageKeys: {
    trips: 'tr.trips.v1',
    details: 'tr.details.v1',
    trip: 'tr.trip.v1',
  },
} as const

export type SiteConfig = typeof siteConfig

/** Fill {name} slots in an approved template. Unknown slots are left as is. */
export function fill(template: string, values: Record<string, string | number>): string {
  return template.replace(/\{(\w+)\}/g, (whole, key: string) =>
    key in values ? String(values[key]) : whole,
  )
}
