/**
 * Owner settings: a car's prices, deposit and pause; the owner's day marks;
 * the discount rules; hidden reviews. Every change goes through
 * src/shared/validate.ts first.
 * Owner: ENGINE-API.
 */
import { isCarId } from '../data/fleet'
import type { DaysAction, DaysResponse } from '../shared/api'
import { todayInChicago } from '../shared/dates'
import type { DayMarks, ISODate } from '../shared/types'
import { validateCarPatch, validateDaysBody, validateRules, type FieldError } from '../shared/validate'
import {
  isReviewId,
  loadCarSettings,
  loadDayMarks,
  loadHiddenReviews,
  saveCarSettings,
  saveDayMarks,
  saveHiddenReviews,
  saveRules,
} from './data'
import type { Deps } from './deps'
import { ApiFailure, asRecord, json, readJSON } from './http'

function invalid(errors: readonly FieldError[]): ApiFailure {
  const [first] = errors
  return new ApiFailure('INVALID', first.message, first.field)
}

/** PATCH /api/owner/cars/:carId. Any subset of base price, floor, deposit and paused. */
export async function patchCar(carId: string, req: Request, deps: Deps): Promise<Response> {
  if (!isCarId(carId)) throw new ApiFailure('UNKNOWN_CAR', 'We do not know that car.')
  const checked = validateCarPatch(await readJSON(req))
  if (!checked.ok) throw invalid(checked.errors)
  const car = { ...(await loadCarSettings(deps.stores, carId)), ...checked.value }
  await saveCarSettings(deps.stores, carId, car)
  return json({ car })
}

function applyDays(marks: DayMarks, dates: readonly ISODate[], action: DaysAction, price: number | undefined): DayMarks {
  const taken = new Set(marks.taken)
  const prices = { ...marks.prices }
  for (const date of dates) {
    if (action === 'taken') taken.add(date)
    else if (action === 'free') taken.delete(date)
    else if (action === 'price' && price !== undefined) prices[date] = price
    else if (action === 'base') delete prices[date]
  }
  return { taken: [...taken], prices }
}

/** POST /api/owner/days. Answers the owner's marks after the change (request days not included). */
export async function setDays(req: Request, deps: Deps): Promise<Response> {
  const checked = validateDaysBody(await readJSON(req))
  if (!checked.ok) throw invalid(checked.errors)
  const { carId, dates, action, price } = checked.value
  const marks = await loadDayMarks(deps.stores, carId)
  const saved = await saveDayMarks(deps.stores, carId, applyDays(marks, dates, action, price), todayInChicago(deps.now()))
  const answer: DaysResponse = { carId, taken: saved.taken, prices: saved.prices }
  return json(answer)
}

/** PUT /api/owner/rules. */
export async function putRules(req: Request, deps: Deps): Promise<Response> {
  const checked = validateRules(await readJSON(req))
  if (!checked.ok) throw invalid(checked.errors)
  await saveRules(deps.stores, checked.value)
  return json({ rules: checked.value })
}

/** PUT /api/owner/reviews/:reviewId { hidden }. Only ids from src/data/reviews.ts. */
export async function putReview(reviewId: string, req: Request, deps: Deps): Promise<Response> {
  if (!isReviewId(reviewId)) throw new ApiFailure('NOT_FOUND', 'We could not find that review.')
  const hidden = asRecord(await readJSON(req))?.hidden
  if (typeof hidden !== 'boolean') throw new ApiFailure('INVALID', 'Hidden is on or off.', 'hidden')
  const current = await loadHiddenReviews(deps.stores)
  const next = hidden ? [...current, reviewId] : current.filter((id) => id !== reviewId)
  const hiddenReviews = await saveHiddenReviews(deps.stores, next)
  return json({ hiddenReviews })
}
