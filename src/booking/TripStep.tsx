/**
 * Step 1, Trip: the car, the dates (with Change dates), the pick-up spot and
 * the add-ons this car offers. Prices beside the add-ons come from quoteTrip.
 * Owner: BOOKING.
 */
import type { FormEvent, RefObject } from 'react'
import type { Car } from '../data/fleet'
import { getAddOn } from '../data/fleet'
import { dayLabel } from '../shared/dates'
import { money } from '../shared/format'
import { RANGE_PROBLEM_TEXT, type TripCheck } from '../shared/state'
import type { AddOnId, ISODate } from '../shared/types'
import { siteConfig, type SpotId } from '../site.config'
import { Button } from '../system/Button'
import { CarThumb, Label, moveOnEnter, StepHeading } from './ui'

export interface TripStepProps {
  headingRef: RefObject<HTMLHeadingElement>
  car: Car
  start: ISODate | null
  end: ISODate | null
  spot: SpotId
  addOns: readonly AddOnId[]
  /** Null without dates. */
  check: TripCheck | null
  /** Each offered add-on's price on these dates, cents (from quoteTrip). */
  addOnPrices: Partial<Record<AddOnId, number>>
  onSpot: (spot: SpotId) => void
  onToggleAddOn: (id: AddOnId) => void
  onChangeDates: () => void
  onNext: () => void
}

const TILE =
  'relative flex cursor-pointer gap-3 rounded-plate border-2 border-sand-300 bg-sand-50 p-3.5 transition duration-150 ease-metal hover:border-asphalt/40 has-[:checked]:border-asphalt has-[:checked]:bg-sign-white has-[:checked]:shadow-[0_1px_0_rgba(0,0,0,0.08)] has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-blue has-[:focus-visible]:ring-offset-2 has-[:focus-visible]:ring-offset-sand'

/** A painted check mark box that follows the hidden native input. */
function Tick({ round }: { round?: boolean }) {
  return (
    <span
      aria-hidden="true"
      className={`mt-0.5 grid h-5 w-5 shrink-0 place-items-center border-2 border-asphalt/50 bg-white transition duration-150 ease-metal peer-checked:border-blue peer-checked:bg-blue ${
        round ? 'rounded-full' : 'rounded-[4px]'
      }`}
    >
      <span className={round ? 'h-2 w-2 rounded-full bg-white' : 'h-2.5 w-1.5 -translate-y-px rotate-45 border-b-2 border-r-2 border-white'} />
    </span>
  )
}

export function TripStep(props: TripStepProps) {
  const { headingRef, car, start, end, spot, addOns, check, addOnPrices, onSpot, onToggleAddOn, onChangeDates, onNext } = props
  const onSubmit = (e: FormEvent) => {
    e.preventDefault()
    onNext()
  }
  const days = check && !check.problem ? check.quote.days : 0
  return (
    <form noValidate onSubmit={onSubmit} onKeyDown={(e) => moveOnEnter(e, onNext)} className="space-y-6">
      <StepHeading headingRef={headingRef}>Your trip</StepHeading>

      <section aria-label="Car and dates" className="overflow-hidden rounded-sign border border-sand-300 bg-sand-50">
        <div className="flex items-center gap-4 p-3.5">
          <CarThumb carId={car.id} className="w-28 shrink-0 sm:w-32" />
          <div className="min-w-0">
            <p className="font-display text-[17px] font-extrabold leading-tight text-asphalt">{car.title}</p>
            <p className="mt-1 text-[13px] text-sand-ink">
              {car.carClass} - {car.seats} seats
            </p>
          </div>
        </div>
        <div className="border-t border-sand-200 p-3.5">
          {start && end ? (
            <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-2">
              <div>
                <Label className="text-sand-ink">Pick-up</Label>
                <p className="font-display text-[17px] font-bold text-asphalt">{dayLabel(start)}</p>
              </div>
              <span className="flex flex-col items-center gap-1 px-1">
                {days > 0 ? (
                  <span className="font-display text-[12px] font-bold tabular-nums text-sand-ink">
                    {days} {days === 1 ? 'day' : 'days'}
                  </span>
                ) : null}
                <span aria-hidden="true" className="h-[2px] w-12 bg-[repeating-linear-gradient(90deg,#0B0B0C_0_6px,transparent_6px_10px)] opacity-60 sm:w-20" />
              </span>
              <div className="text-right">
                <Label className="text-sand-ink">Return</Label>
                <p className="font-display text-[17px] font-bold text-asphalt">{dayLabel(end)}</p>
              </div>
            </div>
          ) : (
            <p className="font-medium text-asphalt">{RANGE_PROBLEM_TEXT.BAD_DATES}</p>
          )}
          {check?.problem ? (
            <p role="alert" className="mt-3 rounded-plate border-l-4 border-sunset-ink bg-sand-200 px-3 py-2 text-[14px] font-medium text-asphalt">
              {RANGE_PROBLEM_TEXT[check.problem]}
            </p>
          ) : null}
          <Button variant="ghost" tone="light" size="sm" icon="chevron-left" onClick={onChangeDates} className="-ml-2 mt-1">
            {start && end ? 'Change dates' : 'Pick your dates'}
          </Button>
        </div>
      </section>

      <fieldset>
        <legend className="mb-2.5 font-display text-[17px] font-extrabold text-asphalt">Pick-up spot</legend>
        <div className="grid gap-2.5 sm:grid-cols-2">
          {siteConfig.spots.map((s) => (
            <label key={s.id} className={TILE}>
              <input
                type="radio"
                name="spot"
                value={s.id}
                checked={spot === s.id}
                onChange={() => onSpot(s.id)}
                className="peer sr-only"
              />
              <Tick round />
              <span className="min-w-0">
                <span className="block font-semibold leading-snug text-asphalt">{s.name}</span>
                {s.note ? <span className="mt-1 block text-[13px] leading-snug text-sand-ink">{s.note}</span> : null}
              </span>
            </label>
          ))}
        </div>
      </fieldset>

      {car.addOns.length ? (
        <fieldset>
          <legend className="mb-1 font-display text-[17px] font-extrabold text-asphalt">Add-ons</legend>
          <p className="mb-2.5 text-[13px] text-sand-ink">{siteConfig.copy.addOnsNote}</p>
          <div className="grid gap-2.5 sm:grid-cols-2">
            {car.addOns.map((id) => {
              const addOn = getAddOn(id)
              if (!addOn) return null
              const price = addOnPrices[id]
              return (
                <label key={id} className={TILE}>
                  <input
                    type="checkbox"
                    name="addOns"
                    value={id}
                    checked={addOns.indexOf(id) !== -1}
                    onChange={() => onToggleAddOn(id)}
                    className="peer sr-only"
                  />
                  <Tick />
                  <span className="min-w-0 flex-1">
                    <span className="block font-medium leading-snug text-asphalt">{addOn.name}</span>
                    {addOn.detail ? <span className="mt-0.5 block text-[13px] text-sand-ink">{addOn.detail}</span> : null}
                  </span>
                  {price !== undefined ? (
                    <span className="shrink-0 font-display font-bold tabular-nums text-asphalt">{money(price)}</span>
                  ) : null}
                </label>
              )
            })}
          </div>
        </fieldset>
      ) : null}
    </form>
  )
}
