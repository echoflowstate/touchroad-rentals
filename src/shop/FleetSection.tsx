/**
 * The fleet (id="cars", on sand): the "Cars" guide sign, the trip's dates, the
 * chips (classes, Seats 6+, Deals) and the cards, sorted by total. Cars taken on
 * the dates move down; paused cars are not offered.
 * Owner: SHOP.
 */
import { useMemo, useRef, useState } from 'react'
import { FLEET_CLASSES } from '../data/fleet'
import type { CarClass } from '../shared/types'
import { useLive } from '../state/live'
import { useTrip } from '../state/trip'
import { Button, buttonClass } from '../system/Button'
import { Icon } from '../system/icons'
import { GuideSign } from '../system/signs'
import { DatesPicker, rangeSummary } from './DatesPicker'
import { FleetCard } from './FleetCard'
import { filterRows, fleetRows, hasFilters, NO_FILTERS, type FleetFilters } from './fleet'

export function FleetSection() {
  const { state } = useLive()
  const trip = useTrip()
  const [filters, setFilters] = useState<FleetFilters>(NO_FILTERS)
  const dates = useMemo(
    () => (trip.start && trip.end ? { start: trip.start, end: trip.end, addOns: trip.addOns } : null),
    [trip.start, trip.end, trip.addOns],
  )
  const rows = useMemo(() => fleetRows(state, dates), [state, dates])
  const shown = filterRows(rows, filters)

  const toggleClass = (c: CarClass) =>
    setFilters((f) => ({
      ...f,
      classes: f.classes.indexOf(c) === -1 ? [...f.classes, c] : f.classes.filter((x) => x !== c),
    }))

  return (
    <section id="cars" aria-labelledby="cars-title" className="band scroll-mt-4 bg-sand text-asphalt">
      <div className="wrap">
        <div className="flex flex-col gap-5 md:flex-row md:items-end md:justify-between">
          <GuideSign id="cars-title" as="h2" title="Cars" arrow="down" size="md" />
          <TripBar />
        </div>

        <div className="mt-7 flex flex-wrap items-center gap-2.5" role="group" aria-label="Show only">
          {FLEET_CLASSES.map((c) => (
            <Chip key={c} pressed={filters.classes.indexOf(c) !== -1} onClick={() => toggleClass(c)}>
              {c}
            </Chip>
          ))}
          <Chip pressed={filters.seats6} onClick={() => setFilters((f) => ({ ...f, seats6: !f.seats6 }))}>
            Seats 6+
          </Chip>
          <Chip pressed={filters.deals} onClick={() => setFilters((f) => ({ ...f, deals: !f.deals }))}>
            <span aria-hidden="true" className="deal-dot mr-1" />
            Deals
          </Chip>
          <p className="ml-auto text-sm text-sand-ink" aria-live="polite">
            {shown.length === rows.length ? `${rows.length} cars` : `${shown.length} of ${rows.length} cars`}
          </p>
        </div>

        {shown.length > 0 ? (
          <ul className="mt-6 grid gap-6 md:grid-cols-2 xl:grid-cols-3" aria-label="Cars">
            {shown.map((row) => (
              <FleetCard key={row.car.id} row={row} />
            ))}
          </ul>
        ) : (
          <div className="mt-6 rounded-[1.1rem] bg-sand-200 p-8 text-center">
            <p className="t-h3">No car matches these filters.</p>
            {hasFilters(filters) ? (
              <Button variant="secondary" size="md" className="mt-4" onClick={() => setFilters(NO_FILTERS)}>
                Show every car
              </Button>
            ) : null}
          </div>
        )}
      </div>
    </section>
  )
}

function Chip({ pressed, onClick, children }: { pressed: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      aria-pressed={pressed}
      onClick={onClick}
      className={`inline-flex min-h-[44px] items-center rounded-full px-4 font-display text-[0.9375rem] font-bold tracking-[0.02em] transition-colors duration-150 ease-metal ${
        pressed ? 'bg-asphalt text-line' : 'bg-sand-50 text-asphalt ring-1 ring-inset ring-sand-300 hover:bg-sand-200'
      }`}
    >
      {pressed ? <span aria-hidden="true" className="mr-1.5 text-[0.8em]">✓</span> : null}
      {children}
    </button>
  )
}

/** The trip's dates over the fleet, and the way to change them. */
export function TripBar({ tone = 'light' }: { tone?: 'light' | 'dark' }) {
  const trip = useTrip()
  const [open, setOpen] = useState(false)
  const button = useRef<HTMLButtonElement>(null)
  const summary = rangeSummary(trip.start, trip.end)
  const ink = tone === 'light' ? 'text-sand-ink' : 'text-silver'
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
      <p className={`text-[0.9375rem] ${ink}`}>
        {summary ? (
          <>
            <span className="sr-only">Your dates: </span>
            <span className={`font-display font-bold tabular-nums ${tone === 'light' ? 'text-asphalt' : 'text-line'}`}>{summary}</span>
          </>
        ) : (
          'Pick your dates to see the total for each car.'
        )}
      </p>
      <button
        ref={button}
        type="button"
        className={buttonClass({ variant: summary ? 'secondary' : 'primary', size: 'sm' })}
        aria-haspopup="dialog"
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
      >
        {summary ? 'Change dates' : 'Pick your dates'}
        {summary ? null : <Icon name="arrow-right" size={18} />}
      </button>
      <DatesPicker open={open} onClose={() => setOpen(false)} anchorRef={button} />
    </div>
  )
}
