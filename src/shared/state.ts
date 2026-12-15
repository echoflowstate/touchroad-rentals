/**
 * Public state helpers. The bundle paints from defaultState(); live state from
 * GET /api/state lands on top. The server builds the same PublicState from the
 * stores and quotes through the same functions.
 * Owner: ENGINE-RULES.
 */
import { defaultCarSettings, FLEET, getCar } from '../data/fleet'
import { rangeProblem, type RangeProblem } from './availability'
import { quote } from './pricing'
import { copyRules, DEFAULT_RULES, MAX_TRIP_DAYS } from './rules'
import type { AddOnId, CarId, ISODate, PublicCarState, PublicState, Quote } from './types'

/** The state the bundle ships: base prices, nothing taken, nothing hidden. Every call is a fresh copy. */
export function defaultState(today: ISODate): PublicState {
  const cars = {} as Record<CarId, PublicCarState>
  for (const car of FLEET) cars[car.id] = { ...defaultCarSettings(car), prices: {}, taken: [] }
  return { today, rules: copyRules(DEFAULT_RULES), hiddenReviews: [], cars }
}

export interface CarView {
  carId: CarId
  state: PublicCarState
  taken: Set<ISODate>
}

/**
 * One car's state and its taken set. A fleet car the state does not carry
 * shows its bundle defaults and is not offered (paused). Throws on an id that
 * is not in the fleet.
 */
export function carView(state: PublicState, carId: CarId): CarView {
  const car = (state.cars as Partial<Record<CarId, PublicCarState>>)[carId] ?? missingCar(carId)
  return { carId, state: car, taken: new Set(car.taken) }
}

function missingCar(carId: CarId): PublicCarState {
  const car = getCar(carId)
  if (!car) throw new Error(`Unknown car: ${carId}`)
  return { ...defaultCarSettings(car), paused: true, prices: {}, taken: [] }
}

export interface TripCheck {
  quote: Quote
  /** Null when the dates can be requested. */
  problem: RangeProblem | null
}

/**
 * Quote a trip on a car against a state, and say whether it can be requested.
 * Never throws on unset or bad dates: they give an empty quote (days 0) and BAD_DATES.
 */
export function quoteTrip(
  state: PublicState,
  carId: CarId,
  start: ISODate,
  end: ISODate,
  addOns: readonly AddOnId[] = [],
): TripCheck {
  const view = carView(state, carId)
  const q = quote({
    carId,
    start,
    end,
    settings: view.state,
    prices: view.state.prices,
    taken: view.taken,
    rules: state.rules,
    addOns,
  })
  const problem = rangeProblem({ start, end, today: state.today, taken: view.taken, paused: view.state.paused })
  return { quote: q, problem }
}

/** Plain words for a range problem, for the screen. */
export const RANGE_PROBLEM_TEXT: Record<RangeProblem, string> = {
  BAD_DATES: 'Choose your dates.',
  END_BEFORE_START: 'The return date is before the pick-up date.',
  START_IN_PAST: 'Pick-up can be today or later.',
  TOO_LONG: `A trip can be up to ${MAX_TRIP_DAYS} days.`,
  DATES_TAKEN: 'This car is taken on some of these dates.',
  CAR_PAUSED: 'This car is not taking requests right now.',
}
