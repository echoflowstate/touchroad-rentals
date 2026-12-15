/**
 * Public state helpers. The bundle paints from defaultState(); live state from
 * GET /api/state lands on top. The server builds the same PublicState from the
 * stores and quotes through the same functions.
 * Owner: ENGINE-RULES.
 */
import { defaultCarSettings, FLEET } from '../data/fleet'
import { rangeProblem, type RangeProblem } from './availability'
import { quote } from './pricing'
import { DEFAULT_RULES } from './rules'
import type { AddOnId, CarId, ISODate, PublicCarState, PublicState, Quote } from './types'

/** The state the bundle ships: base prices, nothing taken, nothing hidden. */
export function defaultState(today: ISODate): PublicState {
  const cars = {} as Record<CarId, PublicCarState>
  for (const car of FLEET) cars[car.id] = { ...defaultCarSettings(car), prices: {}, taken: [] }
  return { today, rules: DEFAULT_RULES, hiddenReviews: [], cars }
}

export interface CarView {
  carId: CarId
  state: PublicCarState
  taken: Set<ISODate>
}

export function carView(state: PublicState, carId: CarId): CarView {
  const car = state.cars[carId]
  return { carId, state: car, taken: new Set(car.taken) }
}

export interface TripCheck {
  quote: Quote
  /** Null when the dates can be requested. */
  problem: RangeProblem | null
}

/** Quote a trip on a car against a state, and say whether it can be requested. */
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
  TOO_LONG: 'A trip can be up to 90 days.',
  DATES_TAKEN: 'This car is taken on some of these dates.',
  CAR_PAUSED: 'This car is not taking requests right now.',
}
