/**
 * The trip's dates, picked once and carried everywhere: a bottom sheet on
 * phones, a popover under the field on desktop. Today or later; a trip runs at
 * most 90 days. A finished range goes straight into the trip.
 * Owner: SHOP.
 */
import { useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type ReactNode, type RefObject } from 'react'
import { createPortal } from 'react-dom'
import { addDays, dayLabel as shortDay, diffDays, shortDate } from '../shared/dates'
import { RANGE_PROBLEM_TEXT } from '../shared/state'
import type { ISODate } from '../shared/types'
import { useLive } from '../state/live'
import { useTrip } from '../state/trip'
import { Button } from '../system/Button'
import { Icon } from '../system/icons'
import { useMediaQuery } from '../system/motion'
import { Sheet } from '../system/Sheet'
import { addMonths, BOOKING_WINDOW_DAYS, daysWord, monthOf, monthsBetween, type MonthKey } from './calendar'
import { RangeGrid } from './RangeGrid'
import { useRangePick, type RangePick } from './useRangePick'

const DESKTOP = '(min-width: 768px)'
const NONE: ReadonlySet<ISODate> = new Set()

/** 'Sat, Dec 20 - Tue, Dec 23 (3 days)', compact 'Dec 20 - Dec 23 (3 days)', or null without both dates. */
export function rangeSummary(start: ISODate | null, end: ISODate | null, compact = false): string | null {
  if (!start || !end) return null
  const day = compact ? shortDate : shortDay
  return `${day(start)} - ${day(end)} (${daysWord(Math.max(1, diffDays(start, end)))})`
}

/** The one line that tells the customer what to tap next, or why a range was refused. */
export function pickPrompt(pick: Pick<RangePick, 'anchor' | 'problem'>, hasRange: boolean): string {
  if (pick.problem) return RANGE_PROBLEM_TEXT[pick.problem]
  if (pick.anchor) return `Pick-up ${shortDay(pick.anchor)}. Now tap your return day.`
  return hasRange ? 'Tap a new pick-up day to change your dates.' : 'Tap your pick-up day, then your return day.'
}

export interface DatesPickerProps {
  open: boolean
  onClose: () => void
  /** The field that opened it: the popover hangs under it and focus returns to it. */
  anchorRef: RefObject<HTMLElement | null>
  /** After a full range is chosen and the picker closes. */
  onDone?: () => void
}

export function DatesPicker({ open, onClose, anchorRef, onDone }: DatesPickerProps) {
  const desktop = useMediaQuery(DESKTOP)
  if (!open) return null
  return desktop ? (
    <Popover anchorRef={anchorRef} onClose={onClose} onDone={onDone} />
  ) : (
    <PhoneSheet onClose={onClose} onDone={onDone} />
  )
}

function usePicker(onRange?: () => void) {
  const { state } = useLive()
  const trip = useTrip()
  const today = state.today
  const maxDate = addDays(today, BOOKING_WINDOW_DAYS)
  const setDates = trip.setDates
  const pick = useRangePick({
    today,
    maxDate,
    taken: NONE,
    start: trip.start,
    end: trip.end,
    setDates,
    onRange,
  })
  return { trip, today, maxDate, pick }
}

function Popover({ anchorRef, onClose, onDone }: { anchorRef: RefObject<HTMLElement | null>; onClose: () => void; onDone?: () => void }) {
  const panel = useRef<HTMLDivElement>(null)
  const titleId = useId()
  const close = useCallback(
    (done: boolean) => {
      onClose()
      anchorRef.current?.focus()
      if (done) onDone?.()
    },
    [onClose, onDone, anchorRef],
  )
  const finish = useCallback(() => close(true), [close])
  const { trip, today, maxDate, pick } = usePicker(finish)
  const [view, setView] = useState<MonthKey>(() => monthOf(pick.focusDate))
  const first = monthOf(today)
  const last = monthOf(maxDate)

  const place = useCallback(() => {
    const trigger = anchorRef.current
    const el = panel.current
    if (!trigger || !el) return
    const r = trigger.getBoundingClientRect()
    const vw = window.innerWidth
    const vh = window.innerHeight
    const left = Math.max(12, Math.min(r.left, vw - el.offsetWidth - 12))
    let top = r.bottom + 10
    if (top + el.offsetHeight > vh - 12) {
      const above = r.top - el.offsetHeight - 10
      top = above >= 12 ? above : Math.max(12, vh - el.offsetHeight - 12)
    }
    el.style.left = `${left}px`
    el.style.top = `${top}px`
  }, [anchorRef])

  useLayoutEffect(() => {
    place()
    window.addEventListener('resize', place)
    window.addEventListener('scroll', place, { passive: true })
    return () => {
      window.removeEventListener('resize', place)
      window.removeEventListener('scroll', place)
    }
  }, [place])

  useEffect(() => {
    panel.current?.querySelector<HTMLElement>('[tabindex="0"][data-day]')?.focus({ preventScroll: true })
    const onDown = (e: PointerEvent) => {
      const target = e.target as Node
      if (panel.current?.contains(target) || anchorRef.current?.contains(target)) return
      onClose()
    }
    document.addEventListener('pointerdown', onDown)
    return () => document.removeEventListener('pointerdown', onDown)
  }, [onClose, anchorRef])

  const onFocusDate = (date: ISODate) => {
    pick.setFocusDate(date)
    const m = monthOf(date)
    if (m < view) setView(m)
    else if (m > addMonths(view, 1)) setView(addMonths(m, -1))
  }

  return createPortal(
    <div
      ref={panel}
      role="dialog"
      aria-labelledby={titleId}
      className="tone-light fixed z-50 w-[min(44rem,calc(100vw-24px))] animate-panel-in rounded-[1.1rem] bg-sand p-5 text-asphalt shadow-[0_30px_80px_-20px_rgba(0,0,0,0.7)] ring-1 ring-black/10"
      onKeyDown={(e) => {
        if (e.key === 'Escape') {
          e.stopPropagation()
          close(false)
        }
      }}
      onBlur={(e) => {
        const next = e.relatedTarget as Node | null
        if (next && !panel.current?.contains(next) && !anchorRef.current?.contains(next)) onClose()
      }}
    >
      <div className="mb-3 flex items-center justify-between gap-3">
        <h2 id={titleId} className="font-display text-lg font-extrabold">
          Pick your dates
        </h2>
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
      </div>
      <Prompt pick={pick} hasRange={trip.hasDates} />
      <RangeGrid
        idBase={`${titleId}-m`}
        months={[view, addMonths(view, 1)]}
        layout="pair"
        today={today}
        maxDate={maxDate}
        start={pick.shownStart}
        end={pick.shownEnd}
        awaiting={!!pick.anchor}
        hover={pick.hover}
        focusDate={pick.focusDate}
        onPick={pick.pick}
        onHover={pick.setHover}
        onFocusDate={onFocusDate}
        onEscape={pick.escape}
        className="mt-3"
      />
      <div className="mt-4 flex items-center justify-between gap-3 border-t border-sand-300 pt-3">
        <Summary start={pick.shownStart} end={pick.shownEnd} />
        {trip.hasDates || pick.anchor ? (
          <Button
            variant="ghost"
            size="sm"
            onClick={() => {
              pick.escape()
              trip.clearDates()
            }}
          >
            Clear dates
          </Button>
        ) : null}
      </div>
    </div>,
    document.body,
  )
}

function PhoneSheet({ onClose, onDone }: { onClose: () => void; onDone?: () => void }) {
  const { trip, today, maxDate, pick } = usePicker()
  const idBase = useId()
  const listRef = useRef<HTMLDivElement>(null)
  const months = useMemo(() => monthsBetween(monthOf(today), monthOf(maxDate)), [today, maxDate])

  useEffect(() => {
    const cell = listRef.current?.querySelector<HTMLElement>('[tabindex="0"][data-day]')
    if (cell && typeof cell.scrollIntoView === 'function') cell.scrollIntoView({ block: 'center' })
  }, [])

  const done = () => {
    onClose()
    onDone?.()
  }

  return (
    <Sheet
      open
      onClose={onClose}
      title="Pick your dates"
      description={<Prompt pick={pick} hasRange={trip.hasDates} plain />}
      footer={
        <div className="flex items-center gap-3">
          <div className="min-w-0 flex-1">
            <Summary start={pick.shownStart} end={pick.shownEnd} />
          </div>
          {trip.hasDates || pick.anchor ? (
            <Button
              variant="ghost"
              size="md"
              onClick={() => {
                pick.escape()
                trip.clearDates()
              }}
            >
              Clear
            </Button>
          ) : null}
          <Button variant="primary" size="md" onClick={done} disabled={!trip.hasDates || !!pick.anchor}>
            Done
          </Button>
        </div>
      }
    >
      <div ref={listRef}>
        <RangeGrid
          idBase={idBase}
          months={months}
          layout="list"
          today={today}
          maxDate={maxDate}
          start={pick.shownStart}
          end={pick.shownEnd}
          awaiting={!!pick.anchor}
          hover={pick.hover}
          focusDate={pick.focusDate}
          onPick={pick.pick}
          onHover={pick.setHover}
          onFocusDate={pick.setFocusDate}
          onEscape={pick.escape}
        />
      </div>
    </Sheet>
  )
}

function Prompt({ pick, hasRange, plain = false }: { pick: RangePick; hasRange: boolean; plain?: boolean }): ReactNode {
  const text = pickPrompt(pick, hasRange)
  return (
    <span role="status" className={`block text-sm ${pick.problem ? 'font-semibold text-sunset-ink' : plain ? '' : 'text-sand-ink'}`}>
      {text}
    </span>
  )
}

function Summary({ start, end }: { start: ISODate | null; end: ISODate | null }) {
  const text = rangeSummary(start, end, true)
  return (
    <p className="font-display text-[0.95rem] font-bold leading-tight tabular-nums text-asphalt">
      {text ?? <span className="font-sans font-normal text-sand-ink">No dates yet</span>}
    </p>
  )
}
