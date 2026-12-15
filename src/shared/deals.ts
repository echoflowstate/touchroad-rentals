/**
 * Deals: the days and quotes that earn the yellow DEAL diamond.
 * Owner: ENGINE-RULES.
 *
 * Only real deals get one: the gap deal, or an owner day price below the base
 * price. Length tiers are standard pricing (shown with their name and the
 * crossed-out subtotal), never a DEAL.
 *
 * A day is a deal day exactly when a one-day trip on it would be a deal quote,
 * so the calendar and the quote can never disagree. That means a deal day is
 * free, today or later, on a car that is not paused, and either
 * - sits in a gap (a free run of at most rules.gap.maxDays between two taken
 *   days, with rules.gap.pct > 0) where the gap deal really applies (it beats
 *   any tier and the floor leaves room for it): reason 'gap'; or
 * - has an owner price below the base price: reason 'price'.
 * A day that is both is a 'gap' day.
 */
import { addDays, eachDay, isISODate } from './dates'
import { quote } from './pricing'
import type { CarId, CarSettings, ISODate, PublicCarState, PublicState, Quote } from './types'

export type DealReason = 'gap' | 'price'

/** True when this quote is a deal: it carries a discount of kind 'gap', or any day line is below the base price. */
export function isDealQuote(q: Quote, settings: CarSettings): boolean {
  return q.discount?.kind === 'gap' || q.dayLines.some((line) => line.price < settings.basePrice)
}

function dealOn(
  state: PublicState,
  carId: CarId,
  car: PublicCarState,
  taken: ReadonlySet<ISODate>,
  date: ISODate,
): DealReason | null {
  if (taken.has(date)) return null
  const q = quote({ carId, start: date, end: date, settings: car, prices: car.prices, taken, rules: state.rules, addOns: [] })
  if (q.discount?.kind === 'gap') return 'gap'
  return isDealQuote(q, car) ? 'price' : null
}

/**
 * Deal days for a car between from and to (inclusive): free days that sit in a gap
 * (a free run of at most rules.gap.maxDays between two taken days, with rules.gap.pct > 0),
 * or days whose owner price is below the base price. Taken days are never deal days,
 * and neither are days before state.today or any day of a paused car.
 */
export function dealDays(state: PublicState, carId: CarId, from: ISODate, to: ISODate): Map<ISODate, DealReason> {
  const out = new Map<ISODate, DealReason>()
  const car = (state.cars as Partial<Record<CarId, PublicCarState>>)[carId]
  if (!car || car.paused || !isISODate(from) || !isISODate(to)) return out
  const first = from < state.today ? state.today : from
  if (to < first) return out
  const taken = new Set(car.taken)
  for (const date of eachDay(first, to)) {
    const reason = dealOn(state, carId, car, taken, date)
    if (reason) out.set(date, reason)
  }
  return out
}

/** True when the car has any deal day in the next `days` days from state.today (default 60), today counted as the first. */
export function hasUpcomingDeal(state: PublicState, carId: CarId, days = 60): boolean {
  if (!(days >= 1) || !isISODate(state.today)) return false
  return dealDays(state, carId, state.today, addDays(state.today, Math.floor(days) - 1)).size > 0
}
