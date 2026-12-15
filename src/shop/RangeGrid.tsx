/**
 * The range grid behind both date pickers: months of days you pick a pick-up
 * and a return on, by tap, by drag, or by keyboard.
 * Owner: SHOP.
 *
 * - One grid per month (role="grid", labelled by its month), one roving tab
 *   stop across all of them: arrows move a day or a week, Home/End go to the
 *   week's ends, PageUp/PageDown move a month, Enter/Space pick, Escape drops a
 *   half-picked range.
 * - Tap a pick-up, then a return; or press on a day and drag to another.
 *   On touch a sideways drag picks and an up-down drag scrolls.
 * - The chosen range is drawn as a lane: asphalt with a worn centre dash, the
 *   pick-up and return days on blue. Days under the base price sit on a green
 *   wash that deepens the cheaper they are; deal days carry a small yellow
 *   diamond; taken days are struck through and cannot be picked.
 * The caller owns every state; this only draws and reports.
 */
import { memo, useEffect, useRef, type KeyboardEvent, type PointerEvent } from 'react'
import { money } from '../shared/format'
import type { ISODate } from '../shared/types'
import { clampDate, dayLabel, monthName, monthWeeks, moveFocus, WEEKDAYS, type MonthKey } from './calendar'

export interface DayInfo {
  /** Day price, cents. */
  price?: number
  /** Base day price, cents, to show how much cheaper a day is. */
  base?: number
  taken?: boolean
  deal?: boolean
}

export interface RangeGridProps {
  idBase: string
  months: readonly MonthKey[]
  /** 'pair': months side by side under the caller's own nav. 'list': a scrolling list with month heads. */
  layout: 'pair' | 'list'
  today: ISODate
  maxDate: ISODate
  /** The range drawn: the pick-up, and the return once chosen. */
  start: ISODate | null
  end: ISODate | null
  /** The start is half-picked: the next pick closes the range. */
  awaiting: boolean
  /** The day under the pointer while awaiting (draws the proposed lane). */
  hover: ISODate | null
  focusDate: ISODate
  info?: (date: ISODate) => DayInfo
  /** `fresh` starts a new range on this day (the start of a drag). */
  onPick: (date: ISODate, fresh?: boolean) => void
  onHover: (date: ISODate | null) => void
  onFocusDate: (date: ISODate) => void
  /** Escape while awaiting. */
  onEscape: () => void
  /** Taller cells with prices. */
  priced?: boolean
  className?: string
}

function dayAt(x: number, y: number): ISODate | null {
  const el = typeof document.elementFromPoint === 'function' ? document.elementFromPoint(x, y) : null
  const cell = el instanceof Element ? el.closest<HTMLElement>('[data-day]') : null
  return cell && cell.dataset.pickable === 'true' ? (cell.dataset.day ?? null) : null
}

export function RangeGrid(props: RangeGridProps) {
  const { idBase, months, layout, today, maxDate, start, end, awaiting, hover, focusDate, info, priced = false } = props
  const { onPick, onHover, onFocusDate, onEscape, className = '' } = props
  const host = useRef<HTMLDivElement>(null)
  const wantFocus = useRef(false)
  const drag = useRef<{ from: ISODate; moved: boolean } | null>(null)

  useEffect(() => {
    if (!wantFocus.current) return
    wantFocus.current = false
    const cell = host.current?.querySelector<HTMLElement>(`[data-day="${focusDate}"]`)
    if (!cell) return
    cell.focus({ preventScroll: layout === 'pair' })
    if (layout === 'list' && typeof cell.scrollIntoView === 'function') cell.scrollIntoView({ block: 'nearest' })
  }, [focusDate, layout, months])

  const pickable = (date: ISODate) => date >= today && date <= maxDate && !info?.(date).taken

  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (!(e.target instanceof HTMLElement) || !e.target.dataset.day) return
    const next = moveFocus(e.key, focusDate)
    if (next) {
      e.preventDefault()
      wantFocus.current = true
      onFocusDate(clampDate(next, today, maxDate))
      return
    }
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault()
      if (pickable(focusDate)) onPick(focusDate)
      return
    }
    if (e.key === 'Escape' && awaiting) {
      e.preventDefault()
      e.stopPropagation()
      onEscape()
    }
  }

  const onPointerDown = (e: PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0) return
    const cell = e.target instanceof Element ? e.target.closest<HTMLElement>('[data-day]') : null
    const day = cell?.dataset.pickable === 'true' ? cell.dataset.day : undefined
    drag.current = day ? { from: day, moved: false } : null
  }

  const onPointerMove = (e: PointerEvent<HTMLDivElement>) => {
    const d = drag.current
    if (!d) return
    const day = dayAt(e.clientX, e.clientY)
    if (!day) return
    if (!d.moved && day !== d.from) {
      d.moved = true
      onPick(d.from, true)
    }
    if (d.moved) onHover(day)
  }

  const onPointerUp = (e: PointerEvent<HTMLDivElement>) => {
    const d = drag.current
    drag.current = null
    if (!d || !d.moved) return
    const day = dayAt(e.clientX, e.clientY)
    if (day && day !== d.from) onPick(day)
  }

  const onClick = (e: React.MouseEvent<HTMLDivElement>) => {
    const cell = e.target instanceof Element ? e.target.closest<HTMLElement>('[data-day]') : null
    const day = cell?.dataset.day
    if (day && cell?.dataset.pickable === 'true') onPick(day)
  }

  const onPointerOver = (e: PointerEvent<HTMLDivElement>) => {
    if (!awaiting || e.pointerType !== 'mouse') return
    const cell = e.target instanceof Element ? e.target.closest<HTMLElement>('[data-day]') : null
    onHover(cell?.dataset.pickable === 'true' ? (cell.dataset.day ?? null) : null)
  }

  // The lane: committed range, or the proposed one while awaiting.
  const laneStart = start
  const laneEnd = end ?? (awaiting && start && hover && hover > start ? hover : null)
  const proposed = !end && laneEnd !== null

  return (
    <div
      ref={host}
      className={`select-none ${layout === 'pair' ? 'grid gap-x-8 gap-y-6 md:grid-cols-2' : 'flex flex-col gap-6'} ${className}`}
      onKeyDown={onKeyDown}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={() => {
        drag.current = null
      }}
      onPointerOver={onPointerOver}
      onPointerLeave={() => {
        if (awaiting) onHover(null)
      }}
      onClick={onClick}
    >
      {months.map((month) => (
        <MonthGrid
          key={month}
          idBase={idBase}
          month={month}
          sticky={layout === 'list'}
          today={today}
          maxDate={maxDate}
          laneStart={laneStart}
          laneEnd={laneEnd}
          proposed={proposed}
          awaiting={awaiting}
          focusDate={focusDate}
          info={info}
          priced={priced}
        />
      ))}
    </div>
  )
}

interface MonthGridProps {
  idBase: string
  month: MonthKey
  sticky: boolean
  today: ISODate
  maxDate: ISODate
  laneStart: ISODate | null
  laneEnd: ISODate | null
  proposed: boolean
  awaiting: boolean
  focusDate: ISODate
  info?: (date: ISODate) => DayInfo
  priced: boolean
}

const MonthGrid = memo(function MonthGrid({
  idBase,
  month,
  sticky,
  today,
  maxDate,
  laneStart,
  laneEnd,
  proposed,
  awaiting,
  focusDate,
  info,
  priced,
}: MonthGridProps) {
  const labelId = `${idBase}-${month}`
  return (
    <section aria-labelledby={labelId} className="min-w-0">
      <h3
        id={labelId}
        className={`t-label pb-2 text-[0.8125rem] text-asphalt ${sticky ? 'sticky top-0 z-[2] bg-sand pt-1' : ''}`}
      >
        {monthName(month)}
      </h3>
      <table role="grid" aria-labelledby={labelId} className="w-full table-fixed border-collapse">
        <thead>
          <tr>
            {WEEKDAYS.map((w) => (
              <th key={w.short} scope="col" abbr={w.long} className="pb-1.5 text-center font-display text-[0.7rem] font-bold text-sand-ink">
                {w.short}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {monthWeeks(month).map((week, row) => (
            <tr key={row}>
              {week.map((date, col) =>
                date ? (
                  <Day
                    key={date}
                    date={date}
                    col={col}
                    today={today}
                    maxDate={maxDate}
                    laneStart={laneStart}
                    laneEnd={laneEnd}
                    proposed={proposed}
                    awaiting={awaiting}
                    focused={date === focusDate}
                    info={info ? info(date) : {}}
                    priced={priced}
                  />
                ) : (
                  <td key={`pad-${col}`} aria-hidden="true" />
                ),
              )}
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  )
})

function Day({
  date,
  col,
  today,
  maxDate,
  laneStart,
  laneEnd,
  proposed,
  awaiting,
  focused,
  info,
  priced,
}: {
  date: ISODate
  col: number
  today: ISODate
  maxDate: ISODate
  laneStart: ISODate | null
  laneEnd: ISODate | null
  proposed: boolean
  awaiting: boolean
  focused: boolean
  info: DayInfo
  priced: boolean
}) {
  const past = date < today
  const beyond = date > maxDate
  const taken = !!info.taken
  const pickable = !past && !beyond && !taken
  const isStart = laneStart === date
  const isEnd = laneEnd === date
  const inLane = !!laneStart && !!laneEnd && date >= laneStart && date <= laneEnd
  const cap = isStart || (isEnd && !proposed)
  const deal = !!info.deal && pickable
  const cheap =
    pickable && !inLane && typeof info.price === 'number' && typeof info.base === 'number' && info.price < info.base
      ? Math.min(1, (info.base - info.price) / (info.base * 0.5))
      : 0

  const role = isStart ? 'pick-up' : isEnd && !proposed ? 'return' : null
  const label = dayLabel(date, { price: info.price, taken, deal, past, role: awaiting && isStart ? 'pick-up' : role })
  const roundLeft = isStart || col === 0
  const roundRight = isEnd || col === 6

  return (
    <td
      role="gridcell"
      data-day={date}
      data-pickable={pickable ? 'true' : 'false'}
      tabIndex={focused ? 0 : -1}
      aria-label={label}
      aria-selected={inLane && !proposed ? true : undefined}
      aria-disabled={pickable ? undefined : true}
      className={`group relative p-0 py-[3px] align-top outline-none ${pickable ? 'cursor-pointer' : 'cursor-default'}`}
      style={{ touchAction: 'pan-y' }}
    >
      {inLane ? (
        <span
          aria-hidden="true"
          className={`lane-band absolute inset-x-0 inset-y-[3px] ${proposed ? 'lane-proposed' : ''} ${roundLeft ? 'rounded-l-[0.7rem]' : ''} ${
            roundRight ? 'rounded-r-[0.7rem]' : ''
          }`}
        />
      ) : null}
      <span
        className={`day-cell relative mx-auto flex flex-col items-center justify-center rounded-[0.6rem] transition-colors duration-150 ease-metal ${
          priced ? 'h-[3.35rem]' : 'h-11'
        } ${cap ? 'bg-blue text-white shadow-[inset_0_0_0_2px_rgba(255,255,255,0.85)]' : ''} ${
          !cap && inLane && !proposed ? 'text-line' : ''
        } ${!inLane && pickable ? 'group-hover:bg-sand-200' : ''} ${taken ? 'day-taken text-sand-ink' : ''} ${
          past || beyond ? 'text-sand-ink/60' : ''
        } group-focus-visible:shadow-[0_0_0_2px_#F7F2E9,0_0_0_4px_#0506DC]`}
        style={cheap > 0 ? { backgroundColor: `rgba(0, 107, 84, ${0.07 + cheap * 0.2})` } : undefined}
      >
        <span
          className={`font-display text-[0.95rem] font-bold leading-none tabular-nums ${taken ? 'line-through decoration-2' : ''} ${
            date === today && !cap ? 'underline decoration-sunset-ink decoration-2 underline-offset-4' : ''
          }`}
        >
          {Number(date.slice(8, 10))}
        </span>
        {priced && typeof info.price === 'number' && !past ? (
          <span
            className={`mt-1 text-[0.6875rem] font-semibold leading-none tabular-nums ${taken ? 'line-through' : ''} ${
              cap ? 'text-white' : inLane && !proposed ? 'text-silver-light' : cheap > 0 ? 'text-sign-greenDeep' : 'text-sand-ink'
            }`}
          >
            {money(info.price)}
          </span>
        ) : null}
        {deal ? <span aria-hidden="true" className="deal-dot absolute right-1 top-1" /> : null}
      </span>
    </td>
  )
}
