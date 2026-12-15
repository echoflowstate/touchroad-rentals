/**
 * The price engine. One pure function, shared by the screen and the server,
 * so the two can never disagree about a price.
 * Owner: ENGINE-RULES.
 *
 * Rules (defaults in ./rules.ts; the owner can change every number):
 * - Trip days = end minus start, at least 1. The trip uses the day prices of
 *   start through the day before end (start alone when end equals start).
 * - Day price = the owner's price for that car and date, else the base price.
 * - Length discount by tier; gap deal when the trip fits a gap (./availability).
 *   Every qualifying tier and the gap deal are candidates. The biggest percent
 *   wins; on a tie the longer tier, then the gap deal. Only that one applies.
 * - Floor: after the discount the average price per day never drops below the
 *   car's floor; if it would, the discount shrinks to meet it. A discount never
 *   goes below zero and the floor never raises a price above the subtotal.
 * - Add-ons are per trip and added after the discount. Add-ons the car does not
 *   offer, unknown ids and repeats are dropped; lines follow the car's order.
 * - The deposit is a separate line and is never added into the total.
 * - Booking fee is 0. Nothing is ever added at the end.
 * - Whole cents throughout; the discount is the one rounding (half a cent up).
 * - A range that cannot be a trip (not real dates, end before start, longer
 *   than MAX_TRIP_DAYS) prices nothing: an empty quote with days 0.
 */
import { addOnPriceCents, getAddOn, getCar } from '../data/fleet'
import { fill, siteConfig } from '../site.config'
import { fitsGap } from './availability'
import { addDays, diffDays, isISODate } from './dates'
import { DISCOUNT_NAMES, MAX_TRIP_DAYS } from './rules'
import type {
  AddOnId,
  CarId,
  CarSettings,
  DiscountRules,
  ISODate,
  Quote,
  QuoteAddOnLine,
  QuoteDayLine,
  QuoteDiscount,
} from './types'

export interface QuoteInput {
  carId: CarId
  start: ISODate
  end: ISODate
  settings: CarSettings
  /** Owner day prices for this car, cents, by date. */
  prices: Readonly<Record<ISODate, number>>
  /** Taken set for this car (for the gap deal). */
  taken: ReadonlySet<ISODate>
  rules: DiscountRules
  addOns: readonly AddOnId[]
}

/** A discount before the floor: what the rule offers, not yet what it takes off. */
export type DiscountCandidate = Omit<QuoteDiscount, 'amount' | 'floored'>

/** end minus start, at least 1. */
export function tripLength(start: ISODate, end: ISODate): number {
  return Math.max(1, diffDays(start, end))
}

/** The dates that are priced: start through the day before end. */
export function pricedDates(start: ISODate, end: ISODate): ISODate[] {
  const n = tripLength(start, end)
  const out: ISODate[] = []
  for (let i = 0; i < n; i++) out.push(addDays(start, i))
  return out
}

/** True when start..end is a trip that can be priced: real dates, end on or after start, at most MAX_TRIP_DAYS. */
export function isPriceableRange(start: ISODate, end: ISODate): boolean {
  return isISODate(start) && isISODate(end) && end >= start && diffDays(start, end) <= MAX_TRIP_DAYS
}

/**
 * The owner's day price for that date, or null when the date uses the base
 * price. Only whole cents (0 or more) count as a price; anything else is ignored.
 */
export function ownerPrice(date: ISODate, prices: Readonly<Record<ISODate, number>>): number | null {
  const custom = prices[date]
  return typeof custom === 'number' && Number.isSafeInteger(custom) && custom >= 0 ? custom : null
}

/** The owner's price for that date, else the base price. Cents. */
export function dayPrice(
  date: ISODate,
  settings: CarSettings,
  prices: Readonly<Record<ISODate, number>>,
): number {
  return ownerPrice(date, prices) ?? settings.basePrice
}

/** The reason line for a length tier, derived from the rule. */
export function tierReason(minDays: number, pct: number): string {
  return `${pct}% off trips of ${minDays} ${minDays === 1 ? 'day' : 'days'} or more.`
}

/** The candidate discounts for a trip, before the floor. The winner first. */
export function candidateDiscounts(args: {
  days: number
  start: ISODate
  end: ISODate
  taken: ReadonlySet<ISODate>
  rules: DiscountRules
}): DiscountCandidate[] {
  const { days, start, end, taken, rules } = args
  const ranked: { candidate: DiscountCandidate; gap: boolean; minDays: number }[] = []
  for (const tier of rules.tiers) {
    if (tier.pct <= 0 || days < tier.minDays) continue
    ranked.push({
      candidate: {
        kind: tier.id,
        name: DISCOUNT_NAMES[tier.id],
        reason: tierReason(tier.minDays, tier.pct),
        pct: tier.pct,
      },
      gap: false,
      minDays: tier.minDays,
    })
  }
  if (rules.gap.pct > 0 && fitsGap(taken, start, end, rules.gap.maxDays)) {
    ranked.push({
      candidate: { kind: 'gap', name: DISCOUNT_NAMES.gap, reason: siteConfig.copy.gapReason, pct: rules.gap.pct },
      gap: true,
      minDays: 0,
    })
  }
  // Biggest percent first; on a tie every tier before the gap deal, the longer tier first.
  ranked.sort(
    (a, b) => b.candidate.pct - a.candidate.pct || Number(a.gap) - Number(b.gap) || b.minDays - a.minDays,
  )
  return ranked.map((r) => r.candidate)
}

/**
 * Take one candidate off a subtotal, held at the floor. The amount is the
 * rule's percent of the subtotal (rounded once, half a cent up), shrunk so the
 * average day price stays at or above the floor. Null when nothing is left.
 */
function applyDiscount(
  candidate: DiscountCandidate,
  subtotal: number,
  days: number,
  floor: number,
): QuoteDiscount | null {
  const raw = Math.round((subtotal * Math.min(100, candidate.pct)) / 100)
  const room = subtotal - Math.ceil(Math.max(0, floor) * days)
  const amount = Math.min(raw, room)
  return amount > 0 ? { ...candidate, amount, floored: amount < raw } : null
}

/** The add-on lines a car offers from what was asked, in the car's order, each once. */
function addOnLines(carId: CarId, wanted: readonly AddOnId[]): QuoteAddOnLine[] {
  const car = getCar(carId)
  if (!car) return []
  const lines: QuoteAddOnLine[] = []
  for (const id of car.addOns) {
    if (wanted.indexOf(id) === -1) continue
    const price = addOnPriceCents(car, id)
    const addOn = getAddOn(id)
    if (price !== null && addOn) lines.push({ id, name: addOn.name, price })
  }
  return lines
}

/** The quote of a range that is not a trip: nothing priced, nothing added, the deposit still shown. */
export function emptyQuote(carId: CarId, start: ISODate, end: ISODate, settings: CarSettings): Quote {
  return {
    carId,
    start,
    end,
    days: 0,
    dayLines: [],
    subtotal: 0,
    discount: null,
    afterDiscount: 0,
    addOns: [],
    addOnsTotal: 0,
    total: 0,
    bookingFee: 0,
    deposit: settings.deposit * 100,
  }
}

/** Build the full quote. Every line the screen needs. */
export function quote(input: QuoteInput): Quote {
  const { carId, start, end, settings, prices, taken, rules } = input
  if (!isPriceableRange(start, end)) return emptyQuote(carId, start, end, settings)
  const days = tripLength(start, end)

  const dayLines: QuoteDayLine[] = pricedDates(start, end).map((date) => {
    const custom = ownerPrice(date, prices)
    return { date, price: custom ?? settings.basePrice, custom: custom !== null }
  })
  const subtotal = dayLines.reduce((sum, line) => sum + line.price, 0)

  const best = candidateDiscounts({ days, start, end, taken, rules })[0]
  const discount = best ? applyDiscount(best, subtotal, days, settings.floor) : null
  const afterDiscount = subtotal - (discount ? discount.amount : 0)

  const addOns = addOnLines(carId, input.addOns)
  const addOnsTotal = addOns.reduce((sum, line) => sum + line.price, 0)

  return {
    carId,
    start,
    end,
    days,
    dayLines,
    subtotal,
    discount,
    afterDiscount,
    addOns,
    addOnsTotal,
    total: afterDiscount + addOnsTotal,
    bookingFee: 0,
    deposit: settings.deposit * 100,
  }
}

/**
 * The server's mismatch rule: the total the screen showed must equal the
 * server's quote to the cent. A quote that prices nothing never matches.
 */
export function totalMatches(shown: number, q: Quote): boolean {
  return q.days > 0 && Number.isSafeInteger(shown) && shown === q.total
}

/** The approved deposit sentence for an amount in whole dollars. */
export function depositLine(amountDollars: number): string {
  return fill(siteConfig.copy.deposit, { amount: amountDollars })
}
