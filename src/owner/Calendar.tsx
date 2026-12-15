/**
 * The planner: cars down the side, days across from today for twelve months,
 * like a paper rental planner. Each day shows its price and whether it is
 * taken (her own mark: solid light fill; a confirmed or paid request: blue
 * fill, its ref on long-press or hover; requested only: a dashed outline,
 * still free). Tap days or drag along a row, shift-click ranges, or use the
 * arrow keys and Space; then mark them Taken, Free, Set price or Base price.
 *
 * Only the columns on screen (plus a margin) are rendered, as plain divs, so
 * five cars by 366 days stays light on a phone.
 * Owner: OWNER.
 */
import { memo, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent, type MouseEvent, type PointerEvent } from 'react'
import { FLEET } from '../data/fleet'
import { holdsDays } from '../shared/availability'
import { addDays, dayLabel, eachDay, monthLabel, shortDate, weekday } from '../shared/dates'
import { dollars, money } from '../shared/format'
import { LIMITS } from '../shared/rules'
import type { DaysAction } from '../shared/api'
import type { BookingRequest, CarSettings, ISODate } from '../shared/types'
import { useReducedMotion } from '../system/motion'
import { ownerApi, problemText } from './api'
import { useOwnerData, type OwnerSnapshot } from './data'
import { Loaded, ScreenHeader } from './Shell'
import { Button } from '../system/Button'
import { CarThumb, cx, dollarsToCents, FOCUS, Notice, NumberField, shortName } from './ui'

export const DAYS = 366
const CELL_W = 48
const ROW_H = 56
const HEAD_W = 112
const MONTH_H = 28
const DAYHEAD_H = 44
const BUFFER = 12
const TOTAL_W = HEAD_W + DAYS * CELL_W
const DRAG_PX = 8
const LONG_PRESS_MS = 500
const WEEKDAY_LETTERS = ['S', 'M', 'T', 'W', 'T', 'F', 'S']

export const FREE_REQUEST_DAYS = 'Decline or delete the request to free these days.'
export const TAKEN_REQUEST_DAYS = 'These days are already taken by a request.'

interface DayInfo {
  date: ISODate
  dom: number
  dow: number
  weekend: boolean
  monthStart: boolean
  label: string
}

interface RowData {
  car: (typeof FLEET)[number]
  settings: CarSettings
  mine: Set<ISODate>
  prices: Record<ISODate, number>
  /** Days held by a confirmed or paid request. */
  held: Map<ISODate, BookingRequest>
  /** Days asked for by a request not yet confirmed (still free). */
  asked: Map<ISODate, BookingRequest>
}

interface Selection {
  row: number
  cols: Set<number>
  anchor: number
}

interface Cell {
  row: number
  col: number
}

/** A pointer that went down on a day: a tap until it moves sideways, then a drag along the row. */
interface Drag {
  id: number
  row: number
  start: number
  x0: number
  x: number
  mode: 'add' | 'remove'
  base: Set<number>
  moved: boolean
  lastCol: number
  timer: number
}

function buildDays(today: ISODate): DayInfo[] {
  const out: DayInfo[] = []
  for (let i = 0; i < DAYS; i++) {
    const date = addDays(today, i)
    const dow = weekday(date)
    const dom = Number(date.slice(8, 10))
    out.push({ date, dom, dow, weekend: dow === 0 || dow === 6, monthStart: dom === 1, label: dayLabel(date) })
  }
  return out
}

function buildRows(snapshot: OwnerSnapshot, requests: readonly BookingRequest[]): RowData[] {
  return FLEET.map((car) => {
    const held = new Map<ISODate, BookingRequest>()
    const asked = new Map<ISODate, BookingRequest>()
    for (const r of requests) {
      if (r.carId !== car.id) continue
      const holds = holdsDays(r.status)
      if (!holds && r.status !== 'requested') continue
      for (const day of eachDay(r.start, r.end)) {
        if (holds) held.set(day, r)
        else if (!asked.has(day)) asked.set(day, r)
      }
    }
    const marks = snapshot.marks[car.id]
    return { car, settings: snapshot.cars[car.id], mine: new Set(marks.taken), prices: marks.prices, held, asked }
  })
}

function priceOf(row: RowData, date: ISODate): { cents: number; custom: boolean } {
  const custom = row.prices[date]
  return typeof custom === 'number' ? { cents: custom, custom: true } : { cents: row.settings.basePrice, custom: false }
}

/** One line about a day, for screen readers and the line under the planner. */
export function dayStatus(row: RowData, date: ISODate): string {
  const held = row.held.get(date)
  if (held) return `taken by ${held.ref}, ${held.status === 'paid' ? 'deposit paid' : 'confirmed'}`
  if (row.mine.has(date)) return 'taken, your mark'
  const asked = row.asked.get(date)
  if (asked) return `free, requested in ${asked.ref}`
  return 'free'
}

export default function Calendar() {
  return <Loaded>{(snapshot, requests) => <Planner snapshot={snapshot} requests={requests} />}</Loaded>
}

function Planner({ snapshot, requests }: { snapshot: OwnerSnapshot; requests: BookingRequest[] }) {
  const { putMarks } = useOwnerData()
  const reduced = useReducedMotion()
  const days = useMemo(() => buildDays(snapshot.today), [snapshot.today])
  const rows = useMemo(() => buildRows(snapshot, requests), [snapshot, requests])
  const months = useMemo(() => {
    const out: { start: number; count: number; label: string }[] = []
    days.forEach((d, i) => {
      if (i === 0 || d.monthStart) out.push({ start: i, count: 0, label: monthLabel(d.date) })
      out[out.length - 1].count += 1
    })
    return out
  }, [days])

  const scroller = useRef<HTMLDivElement>(null)
  const grid = useRef<HTMLDivElement>(null)
  const [view, setView] = useState({ first: 0, last: 24 })
  const [sel, setSel] = useState<Selection | null>(null)
  const selRef = useRef(sel)
  selRef.current = sel
  const [active, setActive] = useState<Cell>({ row: 0, col: 0 })
  const [peek, setPeek] = useState<Cell | null>(null)
  const focusPending = useRef(false)

  const [busy, setBusy] = useState<DaysAction | null>(null)
  const [pricing, setPricing] = useState(false)
  const barRef = useRef<HTMLElement>(null)
  const [barHeight, setBarHeight] = useState(0)
  const [priceText, setPriceText] = useState('')
  const [barError, setBarError] = useState<string | null>(null)
  const [status, setStatus] = useState<string | null>(null)

  /* ---- what is on screen ---- */
  const frame = useRef(0)
  const measure = useCallback(() => {
    frame.current = 0
    const el = scroller.current
    if (!el) return
    const width = el.clientWidth || 390
    const left = el.scrollLeft
    const first = Math.max(0, Math.floor(left / CELL_W) - BUFFER)
    const last = Math.min(DAYS - 1, Math.ceil((left + width - HEAD_W) / CELL_W) + BUFFER)
    setView((v) => (v.first === first && v.last === last ? v : { first, last }))
  }, [])
  const onScroll = useCallback(() => {
    if (!frame.current) frame.current = requestAnimationFrame(measure)
  }, [measure])
  // The page keeps room under the legend for the fixed action bar, whatever its height.
  const barOpen = sel !== null
  useLayoutEffect(() => {
    const el = barRef.current
    if (!barOpen || !el) return
    const measure = () => setBarHeight(el.offsetHeight)
    measure()
    if (typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver(measure)
    observer.observe(el)
    return () => observer.disconnect()
  }, [barOpen])

  useLayoutEffect(() => {
    measure()
    window.addEventListener('resize', onScroll)
    return () => {
      window.removeEventListener('resize', onScroll)
      if (frame.current) cancelAnimationFrame(frame.current)
    }
  }, [measure, onScroll])

  const scrollToCol = useCallback(
    (col: number) => {
      const el = scroller.current
      if (!el) return
      if (typeof el.scrollTo === 'function') el.scrollTo({ left: col * CELL_W, behavior: reduced ? 'auto' : 'smooth' })
      else el.scrollLeft = col * CELL_W
    },
    [reduced],
  )

  const ensureVisible = useCallback((col: number) => {
    const el = scroller.current
    if (!el) return
    const x = col * CELL_W
    const width = el.clientWidth - HEAD_W
    if (x < el.scrollLeft) el.scrollLeft = x
    else if (width > 0 && x + CELL_W > el.scrollLeft + width) el.scrollLeft = x + CELL_W - width
  }, [])

  useEffect(() => {
    if (!focusPending.current) return
    focusPending.current = false
    ensureVisible(active.col)
    grid.current?.querySelector<HTMLElement>(`[data-r="${active.row}"][data-c="${active.col}"]`)?.focus({ preventScroll: true })
  }, [active, ensureVisible])

  /* ---- selecting ---- */
  const toggle = useCallback((cell: Cell) => {
    setSel((prev) => {
      if (!prev || prev.row !== cell.row) return { row: cell.row, cols: new Set([cell.col]), anchor: cell.col }
      const cols = new Set(prev.cols)
      if (cols.has(cell.col)) cols.delete(cell.col)
      else cols.add(cell.col)
      return cols.size ? { row: cell.row, cols, anchor: cell.col } : null
    })
    setBarError(null)
  }, [])

  const extendTo = useCallback((cell: Cell) => {
    setSel((prev) => {
      if (!prev || prev.row !== cell.row) return { row: cell.row, cols: new Set([cell.col]), anchor: cell.col }
      const cols = new Set(prev.cols)
      const [a, b] = prev.anchor < cell.col ? [prev.anchor, cell.col] : [cell.col, prev.anchor]
      for (let c = a; c <= b; c++) cols.add(c)
      return { row: cell.row, cols, anchor: prev.anchor }
    })
    setBarError(null)
  }, [])

  const suppressClickUntil = useRef(0)

  function cellFrom(target: EventTarget | null): Cell | null {
    const el = target instanceof Element ? target.closest<HTMLElement>('[data-c]') : null
    if (!el || el.dataset.r === undefined) return null
    return { row: Number(el.dataset.r), col: Number(el.dataset.c) }
  }

  function onClick(e: MouseEvent<HTMLDivElement>) {
    if (performance.now() < suppressClickUntil.current) return
    const cell = cellFrom(e.target)
    if (!cell) return
    if (e.shiftKey) extendTo(cell)
    else toggle(cell)
    setActive(cell)
    setPeek(cell)
  }

  /* ---- dragging along a row ---- */
  const drag = useRef<Drag | null>(null)
  const auto = useRef(0)

  const colAt = useCallback((x: number) => {
    const el = scroller.current
    if (!el) return 0
    const rect = el.getBoundingClientRect()
    const col = Math.floor((x - rect.left + el.scrollLeft - HEAD_W) / CELL_W)
    return Math.min(DAYS - 1, Math.max(0, col))
  }, [])

  const applyDrag = useCallback(() => {
    const d = drag.current
    if (!d) return
    const col = colAt(d.x)
    if (col === d.lastCol && d.moved && selRef.current?.row === d.row) return
    d.lastCol = col
    const cols = new Set(d.base)
    const [a, b] = d.start < col ? [d.start, col] : [col, d.start]
    for (let c = a; c <= b; c++) {
      if (d.mode === 'add') cols.add(c)
      else cols.delete(c)
    }
    setSel(cols.size ? { row: d.row, cols, anchor: d.start } : null)
    setActive({ row: d.row, col })
    setPeek({ row: d.row, col })
    setBarError(null)
  }, [colAt])

  const stopAuto = useCallback(() => {
    if (auto.current) cancelAnimationFrame(auto.current)
    auto.current = 0
  }, [])

  const autoTick = useCallback(() => {
    const d = drag.current
    const el = scroller.current
    if (!d || !d.moved || !el) {
      auto.current = 0
      return
    }
    const rect = el.getBoundingClientRect()
    const edge = 40
    let v = 0
    if (d.x > rect.right - edge) v = Math.min(16, 4 + (d.x - (rect.right - edge)) / 2)
    else if (d.x < rect.left + HEAD_W + edge) v = -Math.min(16, 4 + (rect.left + HEAD_W + edge - d.x) / 2)
    if (v !== 0) {
      el.scrollLeft += v
      applyDrag()
    }
    auto.current = requestAnimationFrame(autoTick)
  }, [applyDrag])

  useEffect(() => stopAuto, [stopAuto])

  function onPointerDown(e: PointerEvent<HTMLDivElement>) {
    if (e.button !== 0 || !e.isPrimary) return
    const cell = cellFrom(e.target)
    if (!cell) return
    const current = selRef.current
    const base = current && current.row === cell.row ? new Set(current.cols) : new Set<number>()
    const d: Drag = {
      id: e.pointerId,
      row: cell.row,
      start: cell.col,
      x0: e.clientX,
      x: e.clientX,
      mode: base.has(cell.col) ? 'remove' : 'add',
      base,
      moved: false,
      lastCol: cell.col,
      timer: 0,
    }
    if (e.pointerType !== 'mouse') {
      d.timer = window.setTimeout(() => {
        if (drag.current === d && !d.moved) {
          setPeek(cell)
          suppressClickUntil.current = performance.now() + 1000
        }
      }, LONG_PRESS_MS)
    }
    drag.current = d
  }

  function onPointerMove(e: PointerEvent<HTMLDivElement>) {
    const d = drag.current
    if (!d || e.pointerId !== d.id) return
    d.x = e.clientX
    if (!d.moved) {
      if (Math.abs(e.clientX - d.x0) < DRAG_PX) return
      d.moved = true
      window.clearTimeout(d.timer)
      try {
        e.currentTarget.setPointerCapture(e.pointerId)
      } catch {
        /* capture is a nicety; dragging works without it */
      }
      if (!auto.current) auto.current = requestAnimationFrame(autoTick)
    }
    applyDrag()
  }

  function endDrag(e: PointerEvent<HTMLDivElement>) {
    const d = drag.current
    if (!d || e.pointerId !== d.id) return
    window.clearTimeout(d.timer)
    if (d.moved) suppressClickUntil.current = performance.now() + 400
    drag.current = null
    stopAuto()
  }

  /* ---- keyboard ---- */
  function onKeyDown(e: KeyboardEvent<HTMLDivElement>) {
    const cell = cellFrom(e.target)
    if (!cell) return
    let next: Cell | null = null
    switch (e.key) {
      case 'ArrowRight':
        next = { row: cell.row, col: Math.min(DAYS - 1, cell.col + 1) }
        break
      case 'ArrowLeft':
        next = { row: cell.row, col: Math.max(0, cell.col - 1) }
        break
      case 'ArrowDown':
        next = { row: Math.min(rows.length - 1, cell.row + 1), col: cell.col }
        break
      case 'ArrowUp':
        next = { row: Math.max(0, cell.row - 1), col: cell.col }
        break
      case 'PageDown':
        next = { row: cell.row, col: Math.min(DAYS - 1, cell.col + 7) }
        break
      case 'PageUp':
        next = { row: cell.row, col: Math.max(0, cell.col - 7) }
        break
      case 'Home':
        next = { row: cell.row, col: 0 }
        break
      case 'End':
        next = { row: cell.row, col: DAYS - 1 }
        break
      case ' ':
      case 'Enter':
        e.preventDefault()
        if (e.shiftKey) extendTo(cell)
        else toggle(cell)
        setPeek(cell)
        return
      case 'Escape':
        if (selRef.current) {
          e.preventDefault()
          setSel(null)
        }
        return
      default:
        return
    }
    e.preventDefault()
    if (e.shiftKey && next.row === cell.row) {
      if (!selRef.current || selRef.current.row !== cell.row) toggle(cell)
      extendTo(next)
    }
    focusPending.current = true
    setActive(next)
    setPeek(next)
  }

  /* ---- month jumps ---- */
  function jump(direction: -1 | 1) {
    const el = scroller.current
    const current = el ? Math.round(el.scrollLeft / CELL_W) : 0
    const target =
      direction === 1
        ? months.find((m) => m.start > current)
        : [...months].reverse().find((m) => m.start < current)
    scrollToCol(target ? target.start : direction === 1 ? DAYS - 1 : 0)
  }

  /* ---- actions ---- */
  const selRow = sel ? rows[sel.row] : null
  const selDates = useMemo(
    () => (sel ? [...sel.cols].sort((a, b) => a - b).map((c) => days[c].date) : []),
    [sel, days],
  )

  async function act(action: DaysAction) {
    if (!sel || !selRow) return
    setBarError(null)
    const heldDates = selDates.filter((d) => selRow.held.has(d))
    let dates = selDates
    let keep: ISODate[] = []
    let note: string | null = null
    if ((action === 'free' || action === 'taken') && heldDates.length) {
      note = action === 'free' ? FREE_REQUEST_DAYS : TAKEN_REQUEST_DAYS
      dates = selDates.filter((d) => !selRow.held.has(d))
      keep = action === 'free' ? heldDates : []
      if (!dates.length) {
        setBarError(note)
        return
      }
    }
    let price: number | undefined
    if (action === 'price') {
      const cents = dollarsToCents(priceText)
      if (cents === null || cents < LIMITS.priceMin || cents > LIMITS.priceMax) {
        setBarError(`Enter a price from ${money(LIMITS.priceMin)} to ${money(LIMITS.priceMax)}.`)
        return
      }
      price = cents
    }
    setBusy(action)
    try {
      const body = price === undefined ? { carId: selRow.car.id, dates, action } : { carId: selRow.car.id, dates, action, price }
      const res = await ownerApi.setDays(body)
      putMarks(res.carId, { taken: res.taken, prices: res.prices })
      const n = dates.length
      const daysWord = `${n} ${n === 1 ? 'day' : 'days'}`
      setStatus(
        action === 'taken'
          ? `Marked ${daysWord} taken on the ${selRow.car.title}.`
          : action === 'free'
            ? `Marked ${daysWord} free on the ${selRow.car.title}.`
            : action === 'price'
              ? `Set ${money(price ?? 0)} a day on ${daysWord} of the ${selRow.car.title}.`
              : `${daysWord} of the ${selRow.car.title} back on the base price.`,
      )
      setPricing(false)
      if (keep.length) {
        const cols = new Set(keep.map((d) => days.findIndex((x) => x.date === d)))
        setSel({ row: sel.row, cols, anchor: Math.min(...cols) })
        setBarError(note)
      } else {
        setSel(null)
        if (note) setStatus((s) => `${s} ${note}`)
      }
    } catch (err) {
      setBarError(problemText(err))
    } finally {
      setBusy(null)
    }
  }

  const peekRow = peek ? rows[peek.row] : null
  const peekDay = peek ? days[peek.col] : null
  const peekText =
    peekRow && peekDay ? (
      <>
        <span className="font-semibold text-line">
          {shortName(peekRow.car).model} {peekRow.car.year}, {peekDay.label}
        </span>
        {`: ${money(priceOf(peekRow, peekDay.date).cents)}${priceOf(peekRow, peekDay.date).custom ? ' (your price)' : ''}, ${dayStatus(peekRow, peekDay.date)}.`}
      </>
    ) : null
  // On a phone the action bar would cover the line under the grid, so the bar carries it while open.
  const peekInBar = sel !== null && peekText !== null

  return (
    <>
      <ScreenHeader title="Calendar" sub="The next twelve months. Day prices in whole dollars." />
      <div className="mx-auto max-w-6xl px-4">
        <div className="mb-3 flex items-center justify-between gap-2">
          <p className="text-sm text-silver">Tap days, or drag along a row. Swipe the dates to move through the year.</p>
          <div className="flex shrink-0 gap-1">
            <Button variant="secondary" size="sm" icon="chevron-left" className="px-2.5" onClick={() => jump(-1)} aria-label="Previous month" />
            <Button variant="secondary" size="sm" className="px-3" onClick={() => scrollToCol(0)}>
              Today
            </Button>
            <Button variant="secondary" size="sm" icon="chevron-right" className="px-2.5" onClick={() => jump(1)} aria-label="Next month" />
          </div>
        </div>
      </div>

      <div className="mx-auto max-w-6xl md:px-4">
        <div
          ref={scroller}
          onScroll={onScroll}
          className="overflow-x-auto overscroll-x-contain border-y border-asphalt-600 bg-asphalt md:rounded-sign md:border-x"
        >
          <div
            ref={grid}
            role="grid"
            aria-label="Planner: cars by day"
            aria-multiselectable="true"
            aria-rowcount={rows.length + 1}
            aria-colcount={DAYS + 1}
            className="relative select-none [-webkit-touch-callout:none]"
            style={{ width: TOTAL_W }}
            onClick={onClick}
            onKeyDown={onKeyDown}
            onPointerDown={onPointerDown}
            onPointerMove={onPointerMove}
            onPointerUp={endDrag}
            onPointerCancel={endDrag}
          >
            <div aria-hidden="true" className="relative bg-black" style={{ height: MONTH_H }}>
              <div className="sticky left-0 z-20 h-full bg-black" style={{ width: HEAD_W }} />
              {months.map((m) => (
                <div
                  key={m.start}
                  className="absolute top-0 h-full border-l border-asphalt-500"
                  style={{ left: HEAD_W + m.start * CELL_W, width: m.count * CELL_W }}
                >
                  <span
                    className="sticky inline-block whitespace-nowrap px-2 font-display text-xs font-bold uppercase leading-[28px] tracking-sign text-line"
                    style={{ left: HEAD_W }}
                  >
                    {m.label}
                  </span>
                </div>
              ))}
            </div>

            <HeaderRow days={days} first={view.first} last={view.last} />

            {rows.map((row, r) => (
              <Row
                key={row.car.id}
                r={r}
                row={row}
                days={days}
                first={view.first}
                last={view.last}
                selected={sel && sel.row === r ? sel.cols : null}
                activeCol={active.row === r ? active.col : null}
              />
            ))}
          </div>
        </div>
      </div>

      <div className="mx-auto max-w-6xl space-y-3 px-4 pt-3">
        {peekInBar ? null : (
          <p className="min-h-[1.5rem] text-sm text-line-dim" aria-hidden={peek ? undefined : true}>
            {peekText ?? 'Tap a day to see it here. Long-press a booked day for its request.'}
          </p>
        )}
        {status ? <Notice tone="ok">{status}</Notice> : null}
        <Legend />
      </div>

      {sel && selRow ? (
        <>
          <div aria-hidden="true" style={{ height: barHeight + 16 }} />
          <section
            ref={barRef}
            aria-label="Selected days"
            className="fixed inset-x-0 z-20 border-t border-asphalt-600 bg-asphalt-800 shadow-[0_-12px_24px_rgba(0,0,0,0.5)]"
            style={{ bottom: 'calc(61px + env(safe-area-inset-bottom))' }}
          >
            <div className="mx-auto max-w-3xl space-y-3 px-4 py-3">
              <div className="flex items-center justify-between gap-3">
                <p className="min-w-0 text-sm">
                  <span className="font-display text-base font-bold">
                    {shortName(selRow.car).model} {selRow.car.year}
                  </span>
                  <span className="text-line-dim">
                    {' '}
                    {selDates.length} {selDates.length === 1 ? 'day' : 'days'}, {shortDate(selDates[0])}
                    {selDates.length > 1 ? ` to ${shortDate(selDates[selDates.length - 1])}` : ''}
                  </span>
                </p>
                <Button
                  variant="ghost"
                  size="sm"
                  icon="close"
                  onClick={() => {
                    setSel(null)
                    setPricing(false)
                    setBarError(null)
                  }}
                >
                  Clear
                </Button>
              </div>
              {peekInBar ? <p className="text-sm text-line-dim">{peekText}</p> : null}
              {pricing ? (
                <form
                  className="flex items-end gap-2"
                  onSubmit={(e) => {
                    e.preventDefault()
                    void act('price')
                  }}
                >
                  <NumberField
                    label="Day price"
                    prefix="$"
                    suffix="a day"
                    inputMode="decimal"
                    value={priceText}
                    onChange={setPriceText}
                    className="min-w-0 flex-1"
                  />
                  <Button type="submit" variant="primary" className="px-4" busy={busy === 'price'} disabled={busy !== null}>
                    Set
                  </Button>
                  <Button variant="secondary" className="px-3" onClick={() => setPricing(false)} disabled={busy !== null}>
                    Cancel
                  </Button>
                </form>
              ) : (
                <div className="grid grid-cols-4 gap-2">
                  <Button variant="primary" size="sm" className="px-1" onClick={() => void act('taken')} busy={busy === 'taken'} disabled={busy !== null}>
                    Taken
                  </Button>
                  <Button variant="secondary" size="sm" className="px-1" onClick={() => void act('free')} busy={busy === 'free'} disabled={busy !== null}>
                    Free
                  </Button>
                  <Button
                    variant="secondary"
                    size="sm"
                    className="whitespace-normal px-1"
                    onClick={() => {
                      setPricing(true)
                      setBarError(null)
                      setPriceText(String(dollars(priceOf(selRow, selDates[0]).cents)))
                    }}
                    disabled={busy !== null}
                  >
                    Set price
                  </Button>
                  <Button variant="secondary" size="sm" className="whitespace-normal px-1" onClick={() => void act('base')} busy={busy === 'base'} disabled={busy !== null}>
                    Base price
                  </Button>
                </div>
              )}
              {barError ? <Notice tone="error">{barError}</Notice> : null}
            </div>
          </section>
        </>
      ) : null}
    </>
  )
}

const HeaderRow = memo(function HeaderRow({ days, first, last }: { days: DayInfo[]; first: number; last: number }) {
  const cells = []
  for (let c = first; c <= last; c++) {
    const d = days[c]
    const today = c === 0
    cells.push(
      <div
        key={c}
        role="columnheader"
        aria-colindex={c + 2}
        aria-label={today ? `Today, ${d.label}` : d.label}
        className={cx(
          'absolute top-0 flex h-full flex-col items-center justify-center font-display leading-none tabular-nums',
          d.weekend ? 'bg-asphalt-700 text-line' : 'text-line-dim',
          d.monthStart && 'border-l border-asphalt-500',
        )}
        style={{ left: HEAD_W + c * CELL_W, width: CELL_W }}
      >
        <span className={cx('text-[10px] font-bold tracking-plate', today ? 'text-sunset' : 'text-silver')}>
          {today ? 'TODAY' : WEEKDAY_LETTERS[d.dow]}
        </span>
        <span className={cx('mt-1 text-base font-extrabold', today && 'rounded-full bg-sunset px-1.5 text-black')}>{d.dom}</span>
      </div>,
    )
  }
  return (
    <div role="row" aria-rowindex={1} className="relative border-t border-asphalt-600 bg-black" style={{ height: DAYHEAD_H }}>
      <div
        role="columnheader"
        aria-colindex={1}
        className="sticky left-0 z-10 flex h-full items-center bg-black px-3 font-display text-xs font-bold uppercase tracking-sign text-silver"
        style={{ width: HEAD_W }}
      >
        Cars
      </div>
      {cells}
    </div>
  )
})

interface RowProps {
  r: number
  row: RowData
  days: DayInfo[]
  first: number
  last: number
  selected: Set<number> | null
  activeCol: number | null
}

const CELL_BASE =
  'absolute top-1 bottom-1 flex flex-col items-center justify-center rounded-[5px] font-display text-[13px] font-bold tabular-nums ' +
  'cursor-pointer touch-pan-y transition-[box-shadow,background-color] duration-150 ease-metal motion-reduce:transition-none'

const Row = memo(function Row({ r, row, days, first, last, selected, activeCol }: RowProps) {
  const cols: number[] = []
  for (let c = first; c <= last; c++) cols.push(c)
  if (activeCol !== null && (activeCol < first || activeCol > last)) cols.push(activeCol)
  const name = shortName(row.car)
  return (
    <div role="row" aria-rowindex={r + 2} className="relative border-t border-asphalt-600" style={{ height: ROW_H }}>
      <div
        role="rowheader"
        aria-colindex={1}
        className={cx(
          'sticky left-0 z-10 flex h-full items-center gap-2 border-r border-asphalt-600 bg-asphalt pl-2 pr-1',
          selected && 'shadow-[inset_3px_0_0_#9C9DFF]',
        )}
        style={{ width: HEAD_W }}
      >
        <CarThumb carId={row.car.id} width={40} />
        <span className="min-w-0 leading-tight">
          <span className="block truncate font-display text-sm font-bold">{name.model}</span>
          <span className="block text-xs tabular-nums text-silver">{name.year}</span>
          {row.settings.paused ? <span className="block text-[11px] font-semibold uppercase tracking-wide text-sunset">Paused</span> : null}
        </span>
      </div>
      {cols.map((c) => {
        const d = days[c]
        if (!d) return null
        const held = row.held.get(d.date)
        const mine = !held && row.mine.has(d.date)
        const asked = !held && row.asked.get(d.date)
        const price = priceOf(row, d.date)
        const isSel = !!selected && selected.has(c)
        const status = dayStatus(row, d.date)
        return (
          <div
            key={c}
            role="gridcell"
            data-r={r}
            data-c={c}
            aria-colindex={c + 2}
            aria-selected={isSel}
            aria-label={`${d.label}, ${money(price.cents)}${price.custom ? ' your price' : ''}, ${status}`}
            title={held ? `${held.ref}, ${held.status === 'paid' ? 'deposit paid' : 'confirmed'}` : asked ? `${asked.ref}, requested` : undefined}
            tabIndex={activeCol === c ? 0 : -1}
            className={cx(
              CELL_BASE,
              FOCUS,
              'focus-visible:outline-offset-1',
              held && 'bg-blue text-white',
              mine && 'bg-line-dim text-asphalt',
              !held && !mine && (d.weekend ? 'bg-asphalt-700 text-line-dim' : 'bg-asphalt-800 text-line-dim'),
              asked && 'border-2 border-dashed border-blue-tint',
              isSel && (mine ? 'shadow-[inset_0_0_0_3px_#0506DC]' : 'shadow-[inset_0_0_0_3px_#F4F4F0]'),
            )}
            style={{ left: HEAD_W + c * CELL_W + 2, width: CELL_W - 4 }}
          >
            <span>${dollars(price.cents)}</span>
            {price.custom ? <span className="mt-0.5 h-1.5 w-1.5 rounded-full bg-sunset" aria-hidden="true" /> : null}
          </div>
        )
      })}
      {cols
        .filter((c) => days[c]?.monthStart)
        .map((c) => (
          <div
            key={`m${c}`}
            aria-hidden="true"
            className="pointer-events-none absolute inset-y-0 w-px bg-asphalt-500"
            style={{ left: HEAD_W + c * CELL_W }}
          />
        ))}
    </div>
  )
})

function Legend() {
  const items: { swatch: string; text: string }[] = [
    { swatch: 'bg-asphalt-800 border border-asphalt-500', text: 'Free' },
    { swatch: 'bg-line-dim', text: 'Taken, your mark' },
    { swatch: 'bg-blue', text: 'Taken by a confirmed or paid request' },
    { swatch: 'border-2 border-dashed border-blue-tint', text: 'Requested, still free' },
  ]
  return (
    <ul className="flex flex-wrap gap-x-4 gap-y-2 text-xs text-silver-light">
      {items.map((item) => (
        <li key={item.text} className="flex items-center gap-2">
          <span className={cx('inline-block h-4 w-5 rounded-[3px]', item.swatch)} aria-hidden="true" />
          {item.text}
        </li>
      ))}
      <li className="flex items-center gap-2">
        <span className="inline-flex h-4 w-5 items-end justify-center" aria-hidden="true">
          <span className="mb-0.5 h-1.5 w-1.5 rounded-full bg-sunset" />
        </span>
        Your day price
      </li>
    </ul>
  )
}
