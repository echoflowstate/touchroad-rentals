/**
 * Calendar dates as 'YYYY-MM-DD' strings. All arithmetic runs in UTC on the
 * date alone, so daylight saving never moves a day. "Today" is always the date
 * in America/Chicago.
 *
 * Pure: no DOM, no Node. Imported by the browser and the functions.
 * Owner: ENGINE-RULES.
 */
import { TIME_ZONE } from '../site.config'
import type { ISODate } from './types'

const ISO_RE = /^(\d{4})-(\d{2})-(\d{2})$/
const DAY_MS = 86_400_000

/** True for a real calendar date in 'YYYY-MM-DD' form. */
export function isISODate(value: unknown): value is ISODate {
  if (typeof value !== 'string') return false
  const match = ISO_RE.exec(value)
  if (!match) return false
  const y = Number(match[1])
  const m = Number(match[2])
  const d = Number(match[3])
  if (m < 1 || m > 12 || d < 1) return false
  const ms = Date.UTC(y, m - 1, d)
  const back = new Date(ms)
  return back.getUTCFullYear() === y && back.getUTCMonth() === m - 1 && back.getUTCDate() === d
}

/** Midnight UTC of the date, in ms. Throws on a malformed date. */
export function toUTCms(date: ISODate): number {
  const match = ISO_RE.exec(date)
  if (!match) throw new Error(`Bad date: ${date}`)
  return Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3]))
}

export function fromUTCms(ms: number): ISODate {
  const d = new Date(ms)
  const y = d.getUTCFullYear()
  const m = String(d.getUTCMonth() + 1).padStart(2, '0')
  const day = String(d.getUTCDate()).padStart(2, '0')
  return `${y}-${m}-${day}`
}

export function addDays(date: ISODate, amount: number): ISODate {
  return fromUTCms(toUTCms(date) + amount * DAY_MS)
}

/** b minus a, in whole days (may be negative). */
export function diffDays(a: ISODate, b: ISODate): number {
  return Math.round((toUTCms(b) - toUTCms(a)) / DAY_MS)
}

/** Every date from start through end, both included. Empty when end < start. */
export function eachDay(start: ISODate, end: ISODate): ISODate[] {
  const out: ISODate[] = []
  const n = diffDays(start, end)
  for (let i = 0; i <= n; i++) out.push(addDays(start, i))
  return out
}

let chicagoFormat: Intl.DateTimeFormat | null = null

/**
 * Today's date in America/Chicago (daylight saving included). `now` is
 * injectable: rules never read the clock themselves.
 */
export function todayInChicago(now: Date = new Date()): ISODate {
  chicagoFormat ??= new Intl.DateTimeFormat('en-CA', {
    timeZone: TIME_ZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  })
  const parts = chicagoFormat.formatToParts(now)
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? ''
  return `${get('year')}-${get('month')}-${get('day')}`
}

/** 0 = Sunday ... 6 = Saturday. */
export function weekday(date: ISODate): number {
  return new Date(toUTCms(date)).getUTCDay()
}

const MONTHS_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const MONTHS_LONG = [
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
const WEEKDAYS_SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']

/** 'Dec 20' */
export function shortDate(date: ISODate): string {
  const ms = toUTCms(date)
  const d = new Date(ms)
  return `${MONTHS_SHORT[d.getUTCMonth()]} ${d.getUTCDate()}`
}

/** 'Sat, Dec 20' */
export function dayLabel(date: ISODate): string {
  const d = new Date(toUTCms(date))
  return `${WEEKDAYS_SHORT[d.getUTCDay()]}, ${MONTHS_SHORT[d.getUTCMonth()]} ${d.getUTCDate()}`
}

/** 'December 20, 2026' */
export function longDate(date: ISODate): string {
  const d = new Date(toUTCms(date))
  return `${MONTHS_LONG[d.getUTCMonth()]} ${d.getUTCDate()}, ${d.getUTCFullYear()}`
}

/** 'December 2026' for the first of a month. */
export function monthLabel(date: ISODate): string {
  const d = new Date(toUTCms(date))
  return `${MONTHS_LONG[d.getUTCMonth()]} ${d.getUTCFullYear()}`
}

/** 'Dec 20 - Dec 23' (plain hyphen). */
export function rangeLabel(start: ISODate, end: ISODate): string {
  return `${shortDate(start)} - ${shortDate(end)}`
}

export { WEEKDAYS_SHORT, MONTHS_SHORT, MONTHS_LONG }
