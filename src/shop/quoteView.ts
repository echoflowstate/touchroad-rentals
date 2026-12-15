/**
 * How a quote reads on screen. Pure. The numbers are the quote's own; this only
 * groups and words them.
 * Owner: SHOP.
 */
import { shortDate } from '../shared/dates'
import { money } from '../shared/format'
import type { ISODate, Quote, QuoteDayLine } from '../shared/types'
import { daysWord } from './calendar'

export interface DayGroup {
  first: ISODate
  last: ISODate
  days: number
  /** Cents per day. */
  price: number
  /** An owner day price, not the base price. */
  custom: boolean
  /** days x price, cents. */
  amount: number
}

/** Consecutive days with the same price (and the same kind of price) become one line. */
export function groupDayLines(lines: readonly QuoteDayLine[]): DayGroup[] {
  const out: DayGroup[] = []
  for (const line of lines) {
    const last = out[out.length - 1]
    if (last && last.price === line.price && last.custom === line.custom) {
      last.last = line.date
      last.days += 1
      last.amount += line.price
    } else {
      out.push({ first: line.date, last: line.date, days: 1, price: line.price, custom: line.custom })
    }
  }
  return out.map((g) => ({ ...g, amount: g.price * g.days }))
}

/** '4 days × $54'. */
export function groupRate(group: DayGroup): string {
  return `${daysWord(group.days)} × ${money(group.price)}`
}

/** 'Dec 24' or 'Dec 24 - Dec 26'. */
export function groupDates(group: DayGroup): string {
  return group.first === group.last ? shortDate(group.first) : `${shortDate(group.first)} - ${shortDate(group.last)}`
}

/** The discount line's amount: '-$22'. */
export function minus(cents: number): string {
  return `-${money(cents)}`
}

/** The foot of a total plate: '3 days', or '3 days + add-ons'. */
export function totalFoot(q: Quote): string {
  return q.addOns.length > 0 ? `${daysWord(q.days)} + add-ons` : daysWord(q.days)
}
