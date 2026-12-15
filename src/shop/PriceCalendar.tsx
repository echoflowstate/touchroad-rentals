/**
 * The price calendar (on sand): every day priced, taken days struck through,
 * deal days with a small yellow diamond, cheaper days on a green wash, the
 * chosen range drawn as a lane. Two months side by side from md up, one
 * scrolling month list on phones. Tap, drag or keyboard; a range across a taken
 * day is refused in plain words and keeps the start.
 * Owner: SHOP.
 */
import { useMemo, useState } from 'react'
import type { Car } from '../data/fleet'
import { dealDays } from '../shared/deals'
import { dayPrice } from '../shared/pricing'
import { carView } from '../shared/state'
import type { ISODate, PublicState } from '../shared/types'
import { useTrip } from '../state/trip'
import { Button } from '../system/Button'
import { Icon } from '../system/icons'
import { useMediaQuery } from '../system/motion'
import { addMonths, monthOf, monthsBetween, type MonthKey } from './calendar'
import { pickPrompt } from './DatesPicker'
import { RangeGrid, type DayInfo } from './RangeGrid'
import type { RangePick } from './useRangePick'

/** What each day of a car says: its price, the base price, taken, deal. */
export function useDayInfo(state: PublicState, car: Car, today: ISODate, maxDate: ISODate) {
  return useMemo(() => {
    const settings = carView(state, car.id).state
    const taken = new Set(settings.taken)
    const deals = dealDays(state, car.id, today, maxDate)
    const info = (date: ISODate): DayInfo => ({
      price: dayPrice(date, settings, settings.prices),
      base: settings.basePrice,
      taken: taken.has(date),
      deal: deals.has(date),
    })
    return { taken, info, deals }
  }, [state, car.id, today, maxDate])
}

export interface PriceCalendarProps {
  id: string
  today: ISODate
  maxDate: ISODate
  pick: RangePick
  info: (date: ISODate) => DayInfo
  /** Any deal day in the window: the legend shows the diamond only then. */
  hasDeals: boolean
}

export function PriceCalendar({ id, today, maxDate, pick, info, hasDeals }: PriceCalendarProps) {
  const trip = useTrip()
  const wide = useMediaQuery('(min-width: 768px)')
  const first = monthOf(today)
  const last = monthOf(maxDate)
  const [view, setView] = useState<MonthKey>(() => monthOf(pick.focusDate))
  const allMonths = useMemo(() => monthsBetween(first, last), [first, last])

  const onFocusDate = (date: ISODate) => {
    pick.setFocusDate(date)
    const m = monthOf(date)
    if (m < view) setView(m)
    else if (m > addMonths(view, 1)) setView(addMonths(m, -1))
  }

  const prompt = pickPrompt(pick, trip.hasDates)

  return (
    <section id={id} aria-labelledby={`${id}-title`} className="scroll-mt-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <h2 id={`${id}-title`} className="t-h2">
          Pick your dates
        </h2>
        {wide ? (
          <div className="flex items-center gap-1">
            <Button variant="ghost" size="sm" onClick={() => setView((v) => addMonths(v, -1))} disabled={view <= first} aria-label="Previous month">
              <Icon name="chevron-left" />
            </Button>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => setView((v) => addMonths(v, 1))}
              disabled={addMonths(view, 1) >= last}
              aria-label="Next month"
            >
              <Icon name="chevron-right" />
            </Button>
          </div>
        ) : null}
      </div>

      <ul className="mt-4 flex flex-wrap gap-x-5 gap-y-2 text-[0.8125rem] text-sand-ink" aria-label="Key">
        <li className="flex items-center gap-2">
          <span aria-hidden="true" className="inline-block h-4 w-6 rounded-[0.3rem] bg-[rgba(0,107,84,0.2)]" />
          Lower price
        </li>
        {hasDeals ? (
          <li className="flex items-center gap-2">
            <span aria-hidden="true" className="deal-dot" />
            Deal day
          </li>
        ) : null}
        <li className="flex items-center gap-2">
          <span aria-hidden="true" className="day-taken inline-flex h-4 w-6 items-center justify-center rounded-[0.3rem] text-[0.7rem] font-bold line-through">
            9
          </span>
          Taken
        </li>
      </ul>

      <p
        role="status"
        className={`mt-4 min-h-[1.5rem] text-[0.9375rem] ${pick.problem ? 'font-semibold text-sunset-ink' : 'text-asphalt'}`}
      >
        {prompt}
      </p>

      <div
        className={`mt-3 rounded-[1.1rem] bg-sand-50 ring-1 ring-sand-300 ${
          wide ? 'p-5 lg:p-6' : 'max-h-[27rem] overflow-y-auto overscroll-contain px-3 pb-3'
        }`}
      >
        <RangeGrid
          idBase={`${id}-m`}
          months={wide ? [view, addMonths(view, 1)] : allMonths}
          layout={wide ? 'pair' : 'list'}
          today={today}
          maxDate={maxDate}
          start={pick.shownStart}
          end={pick.shownEnd}
          awaiting={!!pick.anchor}
          hover={pick.hover}
          focusDate={pick.focusDate}
          info={info}
          onPick={pick.pick}
          onHover={pick.setHover}
          onFocusDate={wide ? onFocusDate : pick.setFocusDate}
          onEscape={pick.escape}
          priced
        />
      </div>

      {trip.hasDates || pick.anchor ? (
        <Button
          variant="ghost"
          size="sm"
          className="mt-2"
          onClick={() => {
            pick.escape()
            trip.clearDates()
          }}
        >
          Clear dates
        </Button>
      ) : null}
    </section>
  )
}
