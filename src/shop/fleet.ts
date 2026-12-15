/**
 * The fleet as the customer sees it: which cars are offered, what each costs for
 * the chosen dates, which is a real deal, and the order they stand in.
 * Pure, so the hero row, the fleet and the tests agree. Every price comes from
 * quoteTrip.
 * Owner: SHOP.
 */
import { FLEET, type Car } from '../data/fleet'
import { hasUpcomingDeal, isDealQuote } from '../shared/deals'
import { quoteTrip, type TripCheck } from '../shared/state'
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
  /** What the card shows big, cents: the trip total with dates, else the base day price. */
  amount: number
}

export interface FleetFilters {
  classes: readonly CarClass[]
  seats6: boolean
  deals: boolean
}

export const NO_FILTERS: FleetFilters = { classes: [], seats6: false, deals: false }

/** Paused cars are not offered. */
export function offeredCars(state: PublicState): Car[] {
  return FLEET.filter((car) => !state.cars[car.id].paused)
}

/**
 * The offered cars, each priced. With dates: cars that can be requested first,
 * by total; cars taken on those dates after them, by total. Without dates: by
 * day price. Ties keep fleet order.
 */
export function fleetRows(state: PublicState, dates: TripDates | null): FleetRow[] {
  const rows = offeredCars(state).map((car, order) => {
    const settings = state.cars[car.id]
    if (!dates) {
      return {
        row: { car, settings, check: null, available: true, deal: hasUpcomingDeal(state, car.id), amount: settings.basePrice },
        order,
      }
    }
    const check = quoteTrip(state, car.id, dates.start, dates.end, dates.addOns)
    const available = check.problem === null
    return {
      row: {
        car,
        settings,
        check,
        available,
        deal: available && isDealQuote(check.quote, settings),
        amount: check.quote.total,
      },
      order,
    }
  })
  rows.sort(
    (a, b) =>
      Number(b.row.available) - Number(a.row.available) || a.row.amount - b.row.amount || a.order - b.order,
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
