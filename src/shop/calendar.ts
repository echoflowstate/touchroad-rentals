/**
 * Calendar math for the range pickers (the hero's dates and the car page's price
 * calendar). Pure: ISO date strings in, ISO date strings out, so a compare is a
 * string compare and no Date object is ever held in state.
 * Owner: SHOP.
 */
import { rangeProblem, type RangeProblem } from '../shared/availability'
import { addDays, diffDays, isISODate, toUTCms, weekday } from '../shared/dates'
import { money } from '../shared/format'
import { MAX_TRIP_DAYS } from '../shared/rules'
import type { ISODate } from '../shared/types'

/** 'YYYY-MM'. */
export type MonthKey = string

export const WEEKDAYS = [
  { short: 'Su', long: 'Sunday' },
  { short: 'Mo', long: 'Monday' },
  { short: 'Tu', long: 'Tuesday' },
  { short: 'We', long: 'Wednesday' },
  { short: 'Th', long: 'Thursday' },
  { short: 'Fr', long: 'Friday' },
  { short: 'Sa', long: 'Saturday' },
] as const

const MONTHS = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
]

/** How far ahead a trip can start: live state carries a year of days. */
export const BOOKING_WINDOW_DAYS = 365

export function monthOf(date: ISODate): MonthKey {
  return date.slice(0, 7)
}

export function addMonths(key: MonthKey, n: number): MonthKey {
  const y = Number(key.slice(0, 4))
  const m = Number(key.slice(5, 7)) - 1 + n
  const year = y + Math.floor(m / 12)
  const month = ((m % 12) + 12) % 12
  return `${year}-${String(month + 1).padStart(2, '0')}`
}

/** Every month from `from` through `to`, both included. */
export function monthsBetween(from: MonthKey, to: MonthKey): MonthKey[] {
  const out: MonthKey[] = []
  for (let key = from; key <= to; key = addMonths(key, 1)) out.push(key)
  return out
}

export function daysInMonth(key: MonthKey): number {
  const next = `${addMonths(key, 1)}-01`
  return diffDays(`${key}-01`, next)
}

/** 'December 2026'. */
export function monthName(key: MonthKey): string {
  return `${MONTHS[Number(key.slice(5, 7)) - 1]} ${key.slice(0, 4)}`
}

/** The month as weeks of seven, Sunday first; null pads the days outside the month. */
export function monthWeeks(key: MonthKey): (ISODate | null)[][] {
  const first = `${key}-01`
  const lead = weekday(first)
  const count = daysInMonth(key)
  const cells: (ISODate | null)[] = []
  for (let i = 0; i < lead; i++) cells.push(null)
  for (let d = 0; d < count; d++) cells.push(addDays(first, d))
  while (cells.length % 7 !== 0) cells.push(null)
  const weeks: (ISODate | null)[][] = []
  for (let i = 0; i < cells.length; i += 7) weeks.push(cells.slice(i, i + 7))
  return weeks
}

/** The same day of the month n months away, clamped to that month's last day. */
export function shiftMonth(date: ISODate, n: number): ISODate {
  const key = addMonths(monthOf(date), n)
  const day = Math.min(Number(date.slice(8, 10)), daysInMonth(key))
  return `${key}-${String(day).padStart(2, '0')}`
}

export function clampDate(date: ISODate, min: ISODate, max: ISODate): ISODate {
  if (date < min) return min
  if (date > max) return max
  return date
}

/** Where focus goes for a grid key, or null when the key is not a move. */
export function moveFocus(key: string, date: ISODate): ISODate | null {
  switch (key) {
    case 'ArrowLeft':
      return addDays(date, -1)
    case 'ArrowRight':
      return addDays(date, 1)
    case 'ArrowUp':
      return addDays(date, -7)
    case 'ArrowDown':
      return addDays(date, 7)
    case 'Home':
      return addDays(date, -weekday(date))
    case 'End':
      return addDays(date, 6 - weekday(date))
    case 'PageUp':
      return shiftMonth(date, -1)
    case 'PageDown':
      return shiftMonth(date, 1)
    default:
      return null
  }
}

/** What a day says to a screen reader: 'Saturday, December 20, $54, deal'. */
export function dayLabel(
  date: ISODate,
  info: { price?: number; taken?: boolean; deal?: boolean; past?: boolean; role?: 'pick-up' | 'return' | null },
): string {
  const d = new Date(toUTCms(date))
  const parts = [`${WEEKDAYS[d.getUTCDay()].long}, ${MONTHS[d.getUTCMonth()]} ${d.getUTCDate()}`]
  if (typeof info.price === 'number') parts.push(money(info.price))
  if (info.taken) parts.push('taken')
  else if (info.past) parts.push('past')
  else if (info.deal) parts.push('deal')
  if (info.role) parts.push(info.role)
  return parts.join(', ')
}

/** What one pick does to a range being chosen. */
export type PickResult =
  | { kind: 'start'; start: ISODate }
  | { kind: 'range'; start: ISODate; end: ISODate }
  | { kind: 'refused'; start: ISODate; problem: RangeProblem }
  | { kind: 'none' }

/**
 * One pick. Without an anchor (or on a day on or before it) the day starts a new
 * range; after the anchor it closes the range, unless the range is refused (a
 * taken day inside it, or longer than a trip may run), which keeps the start.
 * Past, taken and out-of-window days are never picked.
 */
export function pickDay(args: {
  anchor: ISODate | null
  day: ISODate
  today: ISODate
  maxDate: ISODate
  taken: ReadonlySet<ISODate>
}): PickResult {
  const { anchor, day, today, maxDate, taken } = args
  if (!isISODate(day) || day < today || day > maxDate || taken.has(day)) return { kind: 'none' }
  if (!anchor || day <= anchor) return { kind: 'start', start: day }
  const problem = rangeProblem({ start: anchor, end: day, today, taken, paused: false })
  if (problem) return { kind: 'refused', start: anchor, problem }
  return { kind: 'range', start: anchor, end: day }
}

/** The last day a return can fall on for a start: MAX_TRIP_DAYS later, inside the window. */
export function lastReturn(start: ISODate, maxDate: ISODate): ISODate {
  const cap = addDays(start, MAX_TRIP_DAYS)
  return cap < maxDate ? cap : maxDate
}

/** '3 days' / '1 day'. */
export function daysWord(n: number): string {
  return `${n} ${n === 1 ? 'day' : 'days'}`
}
