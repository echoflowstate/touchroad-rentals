/**
 * Picking a range: the half-picked pick-up day, the day under the pointer, the
 * focused day, and the plain reason a range was refused. Shared by the hero's
 * dates and the car page's price calendar. Committed ranges go to the trip
 * (useTrip().setDates), so dates carry across the site.
 * Owner: SHOP.
 */
import { useCallback, useState } from 'react'
import type { RangeProblem } from '../shared/availability'
import type { ISODate } from '../shared/types'
import { clampDate, pickDay } from './calendar'

export interface RangePick {
  /** The half-picked pick-up day, waiting for a return. */
  anchor: ISODate | null
  hover: ISODate | null
  setHover: (date: ISODate | null) => void
  focusDate: ISODate
  setFocusDate: (date: ISODate) => void
  /** Why the last pick was refused, or null. */
  problem: RangeProblem | null
  pick: (date: ISODate, fresh?: boolean) => void
  /** Drop the half-picked range. */
  escape: () => void
  /** What to draw: the anchor alone while awaiting, else the committed range. */
  shownStart: ISODate | null
  shownEnd: ISODate | null
}

export function useRangePick(args: {
  today: ISODate
  maxDate: ISODate
  taken: ReadonlySet<ISODate>
  start: ISODate | null
  end: ISODate | null
  setDates: (start: ISODate, end: ISODate) => void
  /** Called after a range is committed. */
  onRange?: (start: ISODate, end: ISODate) => void
}): RangePick {
  const { today, maxDate, taken, start, end, setDates, onRange } = args
  const [anchor, setAnchor] = useState<ISODate | null>(null)
  const [hover, setHover] = useState<ISODate | null>(null)
  const [problem, setProblem] = useState<RangeProblem | null>(null)
  const [focus, setFocus] = useState<ISODate>(() => clampDate(start ?? today, today, maxDate))

  const pick = useCallback(
    (date: ISODate, fresh = false) => {
      const result = pickDay({ anchor: fresh ? null : anchor, day: date, today, maxDate, taken })
      if (result.kind === 'none') return
      setFocus(date)
      if (result.kind === 'start') {
        setAnchor(result.start)
        setProblem(null)
        return
      }
      if (result.kind === 'refused') {
        setProblem(result.problem)
        setHover(null)
        return
      }
      setAnchor(null)
      setHover(null)
      setProblem(null)
      setDates(result.start, result.end)
      onRange?.(result.start, result.end)
    },
    [anchor, today, maxDate, taken, setDates, onRange],
  )

  const escape = useCallback(() => {
    setAnchor(null)
    setHover(null)
    setProblem(null)
  }, [])

  return {
    anchor,
    hover,
    setHover,
    focusDate: clampDate(focus, today, maxDate),
    setFocusDate: setFocus,
    problem,
    pick,
    escape,
    shownStart: anchor ?? start,
    shownEnd: anchor ? null : end,
  }
}
