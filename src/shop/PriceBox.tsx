/**
 * The price box: the day lines (consecutive equal prices grouped), the
 * subtotal crossed out when a discount applies with the discount's name, reason
 * and amount, the add-ons this car offers (toggled right here), the total
 * rolling like an odometer, BOOKING FEE $0, and the deposit as its own line
 * apart from the total. Every number is the quote's (quoteTrip).
 * On phones a request bar with the total stays above the tab bar.
 * Owner: SHOP.
 */
import { addOnPriceCents, getAddOn, type Car } from '../data/fleet'
import { money } from '../shared/format'
import { depositLine } from '../shared/pricing'
import { RANGE_PROBLEM_TEXT, type TripCheck } from '../shared/state'
import type { ISODate, PublicCarState } from '../shared/types'
import { siteConfig } from '../site.config'
import { useTrip } from '../state/trip'
import { Button } from '../system/Button'
import { Odometer } from '../system/Odometer'
import { FeePlate, PricePlate } from '../system/signs'
import { daysWord } from './calendar'
import { isPriced } from './fleet'
import { rangeSummary } from './DatesPicker'
import { groupDates, groupDayLines, groupRate, minus } from './quoteView'

export interface PriceBoxProps {
  car: Car
  settings: PublicCarState
  /** The quote for the trip's dates, or null without dates. */
  check: TripCheck | null
  /** A pick-up day chosen, the return not yet. */
  anchor: ISODate | null
  onRequest: () => void
  onPickDates: () => void
}

export function PriceBox({ car, settings, check, anchor, onRequest, onPickDates }: PriceBoxProps) {
  const trip = useTrip()
  const q = isPriced(check) ? check.quote : null
  const paused = settings.paused
  const problem = paused ? null : (check?.problem ?? null)
  const groups = q ? groupDayLines(q.dayLines) : []
  const several = groups.length > 1

  return (
    <div className="tone-light rounded-[1.25rem] bg-white p-5 text-asphalt shadow-plate ring-1 ring-sand-300 md:p-6" data-testid="price-box">
      <div className="flex items-start justify-between gap-4">
        <div className="min-w-0">
          <h2 className="t-label text-sand-ink">Your trip</h2>
          <p className="mt-1.5 font-display text-[1.0625rem] font-extrabold leading-snug tabular-nums">
            {q ? rangeSummary(q.start, q.end) : anchor ? 'Now pick your return day' : 'Pick your dates'}
          </p>
        </div>
        <PricePlate size="xs" label="PER DAY" amount={settings.basePrice} className="shrink-0" />
      </div>

      {paused ? (
        <p className="mt-4 rounded-[0.8rem] bg-sand-200 p-3 text-[0.9375rem] font-semibold">{RANGE_PROBLEM_TEXT.CAR_PAUSED}</p>
      ) : null}

      {q ? (
        <dl className="mt-5 space-y-2 border-t border-sand-300 pt-4 text-[0.9375rem]" aria-label="Price">
          {groups.map((g) => (
            <div key={g.first} className="flex items-baseline justify-between gap-4" data-testid="day-line">
              <dt className="min-w-0">
                {several || g.custom ? <span className="block text-[0.8125rem] text-sand-ink">{groupDates(g)}</span> : null}
                <span className="tabular-nums">{groupRate(g)}</span>
              </dt>
              <dd className="font-semibold tabular-nums">{money(g.amount)}</dd>
            </div>
          ))}
          {q.discount ? (
            <>
              <div className="flex items-baseline justify-between gap-4 border-t border-dashed border-sand-300 pt-2">
                <dt className="text-sand-ink">Subtotal</dt>
                <dd className="tabular-nums text-sand-ink">
                  <span className="sr-only">Was </span>
                  <s>{money(q.subtotal)}</s>
                </dd>
              </div>
              <div className="flex items-baseline justify-between gap-4" data-testid="discount-line">
                <dt className="min-w-0">
                  <span className="flex items-center gap-2 font-display font-extrabold text-sign-green">
                    {q.discount.kind === 'gap' ? <span aria-hidden="true" className="deal-dot" /> : null}
                    {q.discount.name}
                  </span>
                  <span className="block text-[0.8125rem] leading-snug text-sand-ink">{q.discount.reason}</span>
                </dt>
                <dd className="font-semibold tabular-nums text-sign-green">{minus(q.discount.amount)}</dd>
              </div>
            </>
          ) : null}
          {q.addOns.map((a) => (
            <div key={a.id} className="flex items-baseline justify-between gap-4">
              <dt>{a.name}</dt>
              <dd className="font-semibold tabular-nums">{money(a.price)}</dd>
            </div>
          ))}
        </dl>
      ) : null}

      {car.addOns.length > 0 ? (
        <fieldset className="mt-5 border-t border-sand-300 pt-4">
          <legend className="sr-only">Add-ons</legend>
          <p className="t-label text-sand-ink" aria-hidden="true">
            Add-ons
          </p>
          <ul className="mt-2 space-y-1">
            {car.addOns.map((id) => {
              const addOn = getAddOn(id)
              const price = addOnPriceCents(car, id)
              if (!addOn || price === null) return null
              const on = trip.addOns.indexOf(id) !== -1
              return (
                <li key={id}>
                  <label className="flex min-h-[44px] cursor-pointer items-center gap-3 rounded-[0.6rem] px-2 py-1.5 hover:bg-sand-50">
                    <input
                      type="checkbox"
                      checked={on}
                      onChange={() => trip.toggleAddOn(id)}
                      className="h-5 w-5 shrink-0 accent-blue"
                    />
                    <span className="min-w-0 flex-1 text-[0.9375rem] leading-snug">
                      {addOn.name}
                      {addOn.detail ? <span className="block text-[0.8125rem] text-sand-ink">{addOn.detail}</span> : null}
                    </span>
                    <span className="font-semibold tabular-nums">{money(price)}</span>
                  </label>
                </li>
              )
            })}
          </ul>
          <p className="mt-1 px-2 text-[0.8125rem] text-sand-ink">{siteConfig.copy.addOnsNote}</p>
        </fieldset>
      ) : null}

      {q ? (
        <div className="mt-5 border-t-2 border-asphalt pt-4">
          <div className="flex items-end justify-between gap-4">
            <div>
              <p className="font-display text-[1.0625rem] font-extrabold">Total</p>
              <p className="text-[0.8125rem] text-sand-ink">{daysWord(q.days)}</p>
            </div>
            <p className="font-display text-[2.4rem] font-black leading-none" data-testid="total">
              <Odometer cents={q.total} label="Total" />
            </p>
          </div>
          <FeePlate size="sm" className="mt-4" />
        </div>
      ) : null}

      <div className="mt-5 rounded-[0.8rem] bg-sand-200/70 p-3.5" data-testid="deposit">
        <p className="t-label text-sand-ink">Deposit</p>
        <p className="mt-1 text-[0.9375rem] leading-snug">{depositLine(settings.deposit)}</p>
      </div>
      <p className="mt-3 text-[0.8125rem] leading-snug text-sand-ink">{siteConfig.copy.paying}</p>

      {problem ? (
        <p role="status" className="mt-4 text-[0.9375rem] font-semibold text-sunset-ink" data-testid="problem">
          {RANGE_PROBLEM_TEXT[problem]}
        </p>
      ) : null}

      {paused ? null : q && !problem ? (
        <Button variant="primary" size="lg" full className="mt-5" onClick={onRequest}>
          Request these dates
        </Button>
      ) : (
        <Button variant={check ? 'secondary' : 'primary'} size="lg" full className="mt-5" onClick={onPickDates}>
          {check ? 'Change dates' : 'Pick your dates'}
        </Button>
      )}
    </div>
  )
}

/** Phones: the total and the next step, always on screen above the tab bar. */
export function RequestBar({ settings, check, onRequest, onPickDates }: Omit<PriceBoxProps, 'car' | 'anchor'>) {
  const q = isPriced(check) ? check.quote : null
  const paused = settings.paused
  const problem = check?.problem ?? null
  return (
    <div
      className="tone-dark fixed inset-x-0 z-30 border-t border-asphalt-600 bg-black/95 px-4 py-3 text-line md:hidden"
      style={{ bottom: 'var(--tabbar-h, 0px)' }}
    >
      <div className="flex items-center justify-between gap-3">
        <div className="min-w-0">
          {paused ? (
            <p className="text-[0.875rem] font-semibold">{RANGE_PROBLEM_TEXT.CAR_PAUSED}</p>
          ) : problem ? (
            <p className="text-[0.875rem] font-semibold leading-snug">{RANGE_PROBLEM_TEXT[problem]}</p>
          ) : q ? (
            <>
              <p className="font-display text-[1.5rem] font-black leading-none">
                <Odometer cents={q.total} label="Total" />
              </p>
              <p className="mt-1 truncate text-[0.8125rem] text-silver">{`Total for ${daysWord(q.days)}`}</p>
            </>
          ) : (
            <>
              <p className="font-display text-[1.25rem] font-black leading-none tabular-nums">
                {money(settings.basePrice)}
                <span className="ml-1 font-sans text-[0.8125rem] font-semibold text-silver">/ day</span>
              </p>
              <p className="mt-1 text-[0.8125rem] text-silver">Pick your dates for the total</p>
            </>
          )}
        </div>
        {paused ? null : q && !problem ? (
          <Button variant="primary" size="md" onClick={onRequest}>
            Request
          </Button>
        ) : (
          <Button variant="primary" size="md" onClick={onPickDates}>
            {check ? 'Change dates' : 'Pick your dates'}
          </Button>
        )}
      </div>
    </div>
  )
}
