/**
 * The fleet as the customer sees it: which cars are offered, what each costs for
 * the chosen dates, which is a real deal, and the order they stand in.
 * Pure, so the hero row, the fleet and the tests agree. Every price comes from
 * quoteTrip.
 * Owner: SHOP.
 */
import { FLEET, type Car } from '../data/fleet'
import { hasUpcomingDeal, isDealQuote } from '../shared/deals'
import { carView, quoteTrip, type TripCheck } from '../shared/state'
import type { AddOnId, CarClass, ISODate, PublicCarState, PublicState } from '../shared/types'

export interface TripDates {
  start: ISODate
  end: ISODate
  addOns: readonly AddOnId[]
}

export interface FleetRow {
  car: Car
  settings: PublicCarState
  /** The quote for the chosen dates, or null without dates. */
  check: TripCheck | null
  /** True when the dates can be requested (always true without dates). */
  available: boolean
  /** A real deal: a gap deal or a lowered day price on these dates; without dates, deal days ahead. */
  deal: boolean
  /** What the card shows big, cents: the trip total when the dates can be requested, else the base day price. */
  amount: number
  /** What the order goes by, cents: the trip total when there is one, else the base day price. */
  sortKey: number
}

export interface FleetFilters {
  classes: readonly CarClass[]
  seats6: boolean
  deals: boolean
}

export const NO_FILTERS: FleetFilters = { classes: [], seats6: false, deals: false }

/** A car's live settings; a car the state does not carry comes back paused at its defaults. */
export function carState(state: PublicState, car: Car): PublicCarState {
  return carView(state, car.id).state
}

/** Paused cars are not offered. */
export function offeredCars(state: PublicState): Car[] {
  return FLEET.filter((car) => !carState(state, car).paused)
}

/** A quote with priced days (an empty quote, days 0, is never shown as a price). */
export function isPriced(check: TripCheck | null): check is TripCheck {
  return !!check && check.quote.days > 0
}

/**
 * The offered cars, each priced. With dates: cars that can be requested first,
 * by total; cars taken on those dates after them, by total. Without dates: by
 * day price. Ties keep fleet order.
 */
export function fleetRows(state: PublicState, dates: TripDates | null): FleetRow[] {
  const rows = offeredCars(state).map((car, order) => {
    const settings = carState(state, car)
    if (!dates) {
      const row: FleetRow = {
        car,
        settings,
        check: null,
        available: true,
        deal: hasUpcomingDeal(state, car.id),
        amount: settings.basePrice,
        sortKey: settings.basePrice,
      }
      return { row, order }
    }
    const check = quoteTrip(state, car.id, dates.start, dates.end, dates.addOns)
    const available = check.problem === null && isPriced(check)
    const row: FleetRow = {
      car,
      settings,
      check,
      available,
      deal: available && isDealQuote(check.quote, settings),
      amount: available ? check.quote.total : settings.basePrice,
      sortKey: isPriced(check) ? check.quote.total : settings.basePrice,
    }
    return { row, order }
  })
  rows.sort(
    (a, b) =>
      Number(b.row.available) - Number(a.row.available) || a.row.sortKey - b.row.sortKey || a.order - b.order,
  )
  return rows.map((r) => r.row)
}

/** Chips: any chosen class (none chosen = every class), seats 6 or more, real deals. */
export function filterRows(rows: readonly FleetRow[], filters: FleetFilters): FleetRow[] {
  return rows.filter(
    (row) =>
      (filters.classes.length === 0 || filters.classes.indexOf(row.car.carClass) !== -1) &&
      (!filters.seats6 || row.car.seats >= 6) &&
      (!filters.deals || row.deal),
  )
}

export function hasFilters(filters: FleetFilters): boolean {
  return filters.classes.length > 0 || filters.seats6 || filters.deals
}
