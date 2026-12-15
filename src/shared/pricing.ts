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
 *   Only the biggest single discount applies.
 * - Floor: after the discount the average price per day never drops below the
 *   car's floor; if it would, the discount shrinks to meet it. A discount never
 *   goes below zero and the floor never raises a price.
 * - Add-ons are per trip and added after the discount.
 * - The deposit is a separate line and is never added into the total.
 * - Whole cents throughout; the discount is the one rounding.
 */
import { addOnPriceCents, getAddOn, getCar } from '../data/fleet'
import { fill, siteConfig } from '../site.config'
import { fitsGap } from './availability'
import { addDays, diffDays } from './dates'
import { DISCOUNT_NAMES } from './rules'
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

/** The owner's price for that date, else the base price. Cents. */
export function dayPrice(
  date: ISODate,
  settings: CarSettings,
  prices: Readonly<Record<ISODate, number>>,
): number {
  const custom = prices[date]
  return typeof custom === 'number' && Number.isFinite(custom) ? custom : settings.basePrice
}

/** The reason line for a length tier, derived from the rule. */
export function tierReason(minDays: number, pct: number): string {
  return `${pct}% off trips of ${minDays} days or more.`
}

/** The candidate discounts for a trip, before the floor. Biggest first. */
export function candidateDiscounts(args: {
  days: number
  start: ISODate
  end: ISODate
  taken: ReadonlySet<ISODate>
  rules: DiscountRules
}): Omit<QuoteDiscount, 'amount' | 'floored'>[] {
  const { days, start, end, taken, rules } = args
  type Candidate = Omit<QuoteDiscount, 'amount' | 'floored'> & { order: number }
  const out: Candidate[] = []
  for (const t of rules.tiers) {
    if (days < t.minDays || t.pct <= 0) continue
    out.push({
      kind: t.id,
      name: DISCOUNT_NAMES[t.id],
      reason: tierReason(t.minDays, t.pct),
      pct: t.pct,
      // Longer tiers first on a tie, then the gap deal.
      order: -t.minDays,
    })
  }
  if (rules.gap.pct > 0 && fitsGap(taken, start, end, rules.gap.maxDays)) {
    out.push({
      kind: 'gap',
      name: DISCOUNT_NAMES.gap,
      reason: siteConfig.copy.gapReason,
      pct: rules.gap.pct,
      order: 1,
    })
  }
  // Only the biggest single discount applies.
  return out
    .sort((a, b) => b.pct - a.pct || a.order - b.order)
    .map(({ order: _order, ...rest }) => rest)
}

/** Build the full quote. Every line the screen needs. */
export function quote(input: QuoteInput): Quote {
  const { carId, start, end, settings, prices, taken, rules } = input
  const car = getCar(carId)
  const days = tripLength(start, end)

  const dayLines: QuoteDayLine[] = pricedDates(start, end).map((date) => {
    const price = dayPrice(date, settings, prices)
    return { date, price, custom: typeof prices[date] === 'number' }
  })
  const subtotal = dayLines.reduce((sum, line) => sum + line.price, 0)

  let discount: QuoteDiscount | null = null
  const best = candidateDiscounts({ days, start, end, taken, rules })[0]
  if (best) {
    const raw = Math.round((subtotal * best.pct) / 100)
    const room = Math.max(0, subtotal - settings.floor * days)
    const amount = Math.min(raw, room)
    if (amount > 0) discount = { ...best, amount, floored: amount < raw }
  }
  const afterDiscount = subtotal - (discount ? discount.amount : 0)

  const addOns: QuoteAddOnLine[] = []
  if (car) {
    const seen = new Set<AddOnId>()
    for (const id of input.addOns) {
      if (seen.has(id)) continue
      seen.add(id)
      const price = addOnPriceCents(car, id)
      const addOn = getAddOn(id)
      if (price !== null && addOn) addOns.push({ id, name: addOn.name, price })
    }
  }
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

/** The approved deposit sentence for an amount in whole dollars. */
export function depositLine(amountDollars: number): string {
  return fill(siteConfig.copy.deposit, { amount: amountDollars })
}
