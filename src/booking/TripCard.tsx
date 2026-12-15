/**
 * One trip on Trips: car, dates, spot, total and reference, with its live
 * status. Confirmed trips get the deposit link for that request's amount.
 * Owner: BOOKING.
 */
import { getCar } from '../data/fleet'
import { dayLabel } from '../shared/dates'
import { money } from '../shared/format'
import { depositAmountOf, depositLink, spotName } from '../shared/messages'
import { siteConfig } from '../site.config'
import { GuideSign } from '../system/signs'
import type { StoredTrip } from './device'
import type { TripLive } from './tripStatus'
import { Button, ExternalButton } from '../system/Button'
import { CarThumb, ContactLinks, Label } from './ui'

const DRIVE_IT = siteConfig.copy.steps.find((s) => s.n === 4)?.body ?? ''

function Plate({ children, tone }: { children: string; tone: 'white' | 'calm' | 'dark' }) {
  const look =
    tone === 'white'
      ? 'bg-sign-white text-asphalt border-asphalt'
      : tone === 'dark'
        ? 'bg-asphalt text-line border-line/70'
        : 'bg-sand-200 text-asphalt border-sand-ink/50'
  return (
    <span className={`inline-block rounded-plate p-[3px] ${tone === 'dark' ? 'bg-asphalt' : tone === 'white' ? 'bg-sign-white shadow-[0_1px_0_rgba(0,0,0,0.2)]' : 'bg-sand-200'}`}>
      <span className={`block rounded-[5px] border-2 px-3 py-1 font-display text-[14px] font-extrabold uppercase tracking-plate ${look}`}>
        {children}
      </span>
    </span>
  )
}

export function TripCard({ trip, live, onRemove }: { trip: StoredTrip; live: TripLive | undefined; onRemove: (id: string) => void }) {
  const car = getCar(trip.carId)
  const status = live?.kind === 'ok' ? live.status : live?.kind === 'error' ? live.last : null
  const total = status?.total ?? trip.total
  const deposit = status?.deposit ?? trip.deposit
  const start = status?.start ?? trip.start
  const end = status?.end ?? trip.end
  const spot = status?.spot ?? trip.spot
  const amount = depositAmountOf(deposit)
  const titleId = `trip-${trip.id}`

  return (
    <article aria-labelledby={titleId} className="overflow-hidden rounded-sign border border-sand-300 bg-sand-50 shadow-[0_1px_0_rgba(0,0,0,0.05)]">
      <div className="flex gap-4 p-4">
        <CarThumb carId={trip.carId} className="w-28 shrink-0 self-start sm:w-36" />
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <h2 id={titleId} className="font-display text-[18px] font-extrabold leading-tight text-asphalt">
              {car?.title ?? trip.carId}
            </h2>
            <span className="font-display text-[13px] font-bold tracking-plate text-sand-ink">
              <span className="sr-only">Reference </span>
              <span>{trip.ref}</span>
            </span>
          </div>
          <p className="mt-1 text-[14px] font-medium text-asphalt">
            {dayLabel(start)} - {dayLabel(end)}
          </p>
          <p className="text-[13px] text-sand-ink">{spotName(spot)}</p>
          <p className="mt-2 flex items-baseline gap-2">
            <Label className="text-sand-ink">Total</Label>
            <span className="font-display text-[22px] font-black tabular-nums leading-none text-asphalt">{money(total)}</span>
          </p>
        </div>
      </div>

      <div className="border-t border-sand-200 px-4 py-3.5" aria-live="polite">
        {!live ? (
          <p className="text-[14px] text-sand-ink">Checking the status...</p>
        ) : live.kind === 'gone' ? (
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-[15px] font-medium text-asphalt">This request is no longer on file</p>
            <Button variant="secondary" tone="light" size="sm" onClick={() => onRemove(trip.id)}>
              Remove
            </Button>
          </div>
        ) : !status ? (
          <p className="text-[14px] text-sand-ink">We could not check the status just now. We will try again.</p>
        ) : status.status === 'requested' ? (
          <div className="flex flex-wrap items-center gap-3">
            <Plate tone="white">Requested</Plate>
            <p className="min-w-0 flex-1 basis-48 text-[14px] text-sand-ink">{siteConfig.copy.booking}</p>
          </div>
        ) : status.status === 'confirmed' ? (
          <div className="space-y-3">
            <div>
              <GuideSign title="Confirmed" as="p" size="sm" />
            </div>
            {amount ? (
              <ExternalButton href={depositLink(amount, trip.id, trip.email)} variant="primary" size="lg" iconEnd="arrow-right" className="w-full sm:w-auto">
                Pay deposit {money(deposit)}
              </ExternalButton>
            ) : null}
            <p className="text-[13px] leading-relaxed text-sand-ink">{siteConfig.copy.paying}</p>
            {!amount ? <ContactLinks /> : null}
          </div>
        ) : status.status === 'paid' ? (
          <div className="flex flex-wrap items-center gap-3">
            <Plate tone="dark">Deposit paid</Plate>
            <p className="min-w-0 flex-1 basis-48 text-[14px] text-sand-ink">{DRIVE_IT}</p>
          </div>
        ) : (
          <div className="space-y-3">
            <Plate tone="calm">Declined</Plate>
            <ContactLinks />
          </div>
        )}
        {live?.kind === 'error' && status ? (
          <p className="mt-2 text-[12px] text-sand-ink">We could not check the status just now. We will try again.</p>
        ) : null}
      </div>
    </article>
  )
}
