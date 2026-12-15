/**
 * Shared types. Imported by the browser and by the functions, so the screen
 * and the server always speak about the same shapes.
 *
 * Money is always whole cents (integers) unless a name says Dollars.
 * Dates are always ISO calendar dates, 'YYYY-MM-DD', in America/Chicago.
 */
import type { DepositAmount, PayRestId, SpotId } from '../site.config'

export type { DepositAmount, PayRestId, SpotId }

/** 'YYYY-MM-DD'. A calendar day in America/Chicago. */
export type ISODate = string

export type CarId =
  | 'explorer-2024'
  | 'explorer-2025'
  | 'mustang-2021'
  | 'mirage-2023'
  | 'gladiator-2023'

export type CarClass = 'SUV' | 'Car' | 'Truck'

export type AddOnId = 'cooler-38' | 'cooler-12' | 'booster-black' | 'booster-pink' | 'refuel'

/* ------------------------------------------------------------------ */
/* Owner-editable settings                                              */
/* ------------------------------------------------------------------ */

/** One car's live settings. The bundle ships the defaults from src/data/fleet.ts. */
export interface CarSettings {
  /** Base day price, cents. */
  basePrice: number
  /** The lowest average day price a discount may reach, cents. */
  floor: number
  /** Deposit in whole dollars: 100 or 150. */
  deposit: DepositAmount
  /** A paused car is not offered. */
  paused: boolean
}

export type LengthTierId = 'd3' | 'd7' | 'd14' | 'd21' | 'd30'

export interface LengthTier {
  id: LengthTierId
  /** Trips of at least this many days get the tier. */
  minDays: number
  /** Whole percent, 0..90. */
  pct: number
}

export interface DiscountRules {
  /** Sorted by minDays ascending. */
  tiers: LengthTier[]
  gap: {
    /** Whole percent, 0..90. */
    pct: number
    /** The free run that holds the trip is at most this many days. */
    maxDays: number
  }
}

/** The owner's marks for one car. Keys are ISO dates. */
export interface DayMarks {
  /** Days the owner marked taken (rented elsewhere, maintenance, anything). */
  taken: ISODate[]
  /** Owner's day prices, cents, by date. A date not here uses the base price. */
  prices: Record<ISODate, number>
}

/* ------------------------------------------------------------------ */
/* Quotes                                                               */
/* ------------------------------------------------------------------ */

export interface QuoteDayLine {
  date: ISODate
  /** Cents. */
  price: number
  /** True when this day uses an owner day price rather than the base price. */
  custom: boolean
}

export type DiscountKind = LengthTierId | 'gap'

export interface QuoteDiscount {
  kind: DiscountKind
  /** Approved name, e.g. 'Weekly discount' or 'Gap deal'. */
  name: string
  /** Approved or derived reason line, shown under the name. */
  reason: string
  /** The rule's percent before the floor. */
  pct: number
  /** Cents taken off the subtotal, after the floor. Always > 0 when present. */
  amount: number
  /** True when the floor shrank the discount. */
  floored: boolean
}

export interface QuoteAddOnLine {
  id: AddOnId
  name: string
  /** Cents, per trip. */
  price: number
}

export interface Quote {
  carId: CarId
  start: ISODate
  end: ISODate
  /** end minus start, at least 1. 0 only in an empty quote (dates that are not a trip). */
  days: number
  /** One line per priced day: start through the day before end. */
  dayLines: QuoteDayLine[]
  /** Sum of day lines, cents. */
  subtotal: number
  /** The single biggest discount, or null. */
  discount: QuoteDiscount | null
  /** subtotal - discount, cents. */
  afterDiscount: number
  addOns: QuoteAddOnLine[]
  /** Sum of add-ons, cents. */
  addOnsTotal: number
  /** afterDiscount + addOnsTotal, cents. Nothing else is ever added. */
  total: number
  /** Always 0. Shown as BOOKING FEE $0. */
  bookingFee: 0
  /** Deposit in cents. A separate line, never part of total. */
  deposit: number
}

/* ------------------------------------------------------------------ */
/* Requests                                                             */
/* ------------------------------------------------------------------ */

export type RequestStatus = 'requested' | 'confirmed' | 'paid' | 'declined'

/** What the customer types into the request sheet. */
export interface RequestInput {
  carId: CarId
  start: ISODate
  end: ISODate
  spot: SpotId
  addOns: AddOnId[]
  payRest: PayRestId
  name: string
  mobile: string
  email: string
  note: string
  /** The total the screen showed, cents. The server recomputes and must agree. */
  shownTotal: number
  /** Honeypot. Must be empty. */
  website?: string
}

/** A stored request. Customer details live only here, in the requests store (and in the owners' alert email). */
export interface BookingRequest {
  /** Long random URL-safe id. The customer's key, and the payment reference. */
  id: string
  /** Short display reference, e.g. 'TR-7K3Q9'. */
  ref: string
  carId: CarId
  start: ISODate
  end: ISODate
  spot: SpotId
  addOns: AddOnId[]
  /** Frozen at request time. Later price changes never change it. */
  quote: Quote
  payRest: PayRestId
  name: string
  mobile: string
  email: string
  note: string
  status: RequestStatus
  /** ISO timestamps. */
  createdAt: string
  updatedAt: string
  confirmedAt?: string
  declinedAt?: string
  paidAt?: string
  /** How the deposit was marked paid. */
  paidBy?: 'stripe' | 'owner'
}

/** What GET /api/requests/:id returns. Status and what the customer needs, nothing more. */
export interface PublicRequestStatus {
  id: string
  ref: string
  status: RequestStatus
  carId: CarId
  start: ISODate
  end: ISODate
  spot: SpotId
  total: number
  /** Deposit, cents. */
  deposit: number
}

/* ------------------------------------------------------------------ */
/* Public state                                                         */
/* ------------------------------------------------------------------ */

export interface PublicCarState extends CarSettings {
  /** Owner day prices from 31 days ago through 366 days ahead, cents. */
  prices: Record<ISODate, number>
  /**
   * Taken days (owner marks plus confirmed and paid requests, start through
   * end inclusive) from 31 days ago through 366 days ahead, sorted.
   */
  taken: ISODate[]
}

export interface PublicState {
  /** Today in America/Chicago, as the server sees it. */
  today: ISODate
  rules: DiscountRules
  /** Review ids the owner has hidden. */
  hiddenReviews: string[]
  cars: Record<CarId, PublicCarState>
}

/* ------------------------------------------------------------------ */
/* Push                                                                 */
/* ------------------------------------------------------------------ */

/** A browser PushSubscription as JSON. */
export interface PushSubscriptionJSONShape {
  endpoint: string
  expirationTime?: number | null
  keys: { p256dh: string; auth: string }
}

/** A push message. Car, dates and reference only. Never customer details. */
export interface PushPayload {
  title: string
  body: string
  /** Where tapping the notification goes. Always under /owner. */
  url: string
  tag?: string
}
