/**
 * Availability. Pure functions shared by the screen and the server.
 * Owner: ENGINE-RULES.
 *
 * Taken days of a car = days the owner marked taken, plus the days of every
 * confirmed or paid request, start through end, both included.
 * Sending a request does not take the days. Confirming does.
 */
import { addDays, diffDays, eachDay, isISODate } from './dates'
import { MAX_TRIP_DAYS } from './rules'
import type { BookingRequest, CarId, ISODate } from './types'

/** Requests whose days are taken: confirmed and paid. */
export function holdsDays(status: BookingRequest['status']): boolean {
  return status === 'confirmed' || status === 'paid'
}

/**
 * The taken set of one car: owner marks plus confirmed and paid requests,
 * start through end inclusive. Requested and declined requests take nothing.
 * `exceptId` leaves one request out (used when re-checking that request
 * itself at confirm).
 */
export function takenDays(
  carId: CarId,
  ownerTaken: readonly ISODate[],
  requests: readonly Pick<BookingRequest, 'id' | 'carId' | 'start' | 'end' | 'status'>[],
  exceptId?: string,
): Set<ISODate> {
  const out = new Set<ISODate>(ownerTaken)
  for (const r of requests) {
    if (r.carId !== carId || !holdsDays(r.status) || r.id === exceptId) continue
    for (const day of tripDays(r.start, r.end)) out.add(day)
  }
  return out
}

/** Days a trip occupies: start through end, both included (start alone when end is not after start). */
export function tripDays(start: ISODate, end: ISODate): ISODate[] {
  return eachDay(start, end <= start ? start : end)
}

/** The first taken day the trip would use, or null when every day is free. */
export function firstClash(taken: ReadonlySet<ISODate>, start: ISODate, end: ISODate): ISODate | null {
  for (const day of tripDays(start, end)) if (taken.has(day)) return day
  return null
}

export type RangeProblem =
  | 'BAD_DATES'
  | 'END_BEFORE_START'
  | 'START_IN_PAST'
  | 'TOO_LONG'
  | 'DATES_TAKEN'
  | 'CAR_PAUSED'

/**
 * Why a range cannot be requested, or null when it can.
 * Needs: real dates, end on or after start, a start of today or later,
 * at most MAX_TRIP_DAYS days, every day free, and a car that is not paused.
 */
export function rangeProblem(args: {
  start: ISODate
  end: ISODate
  today: ISODate
  taken: ReadonlySet<ISODate>
  paused: boolean
}): RangeProblem | null {
  const { start, end, today, taken, paused } = args
  if (!isISODate(start) || !isISODate(end)) return 'BAD_DATES'
  if (end < start) return 'END_BEFORE_START'
  if (start < today) return 'START_IN_PAST'
  if (diffDays(start, end) > MAX_TRIP_DAYS) return 'TOO_LONG'
  if (paused) return 'CAR_PAUSED'
  if (firstClash(taken, start, end) !== null) return 'DATES_TAKEN'
  return null
}

/**
 * Gap test. True when every day from start through end lies inside a run of
 * at most `maxDays` free days that has a taken day directly before it and a
 * taken day directly after it.
 *
 * The run is the maximal run of free days holding the trip. It is found by
 * walking out from the trip; the walk stops after maxDays steps, so the test
 * only ever looks at days near the trip.
 */
export function fitsGap(
  taken: ReadonlySet<ISODate>,
  start: ISODate,
  end: ISODate,
  maxDays: number,
): boolean {
  if (maxDays < 1) return false
  const days = tripDays(start, end)
  if (days.some((day) => taken.has(day))) return false
  let length = days.length
  if (length > maxDays) return false
  let before = addDays(days[0], -1)
  while (!taken.has(before)) {
    length += 1
    if (length > maxDays) return false
    before = addDays(before, -1)
  }
  let after = addDays(days[days.length - 1], 1)
  while (!taken.has(after)) {
    length += 1
    if (length > maxDays) return false
    after = addDays(after, 1)
  }
  return true
}
