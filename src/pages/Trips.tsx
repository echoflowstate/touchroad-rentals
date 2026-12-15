/**
 * Trips: the requests sent from this device, with live status, the deposit
 * link once confirmed, and the checking message after the payment page sends
 * the customer back (/trips?deposit=done). Owner: BOOKING.
 */
import { useCallback, useEffect, useRef, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { clearDevice, hasStoredDetails, loadTrips, removeTrip, type StoredTrip } from '../booking/device'
import { TripCard } from '../booking/TripCard'
import { useTripStatuses } from '../booking/tripStatus'
import type { RequestStatus } from '../shared/types'
import { siteConfig } from '../site.config'
import { Button } from '../system/Button'
import { GuideSign } from '../system/signs'

export default function Trips() {
  const [trips, setTrips] = useState<StoredTrip[]>(loadTrips)
  const [params, setParams] = useSearchParams()
  const depositReturn = params.get('deposit') === 'done'
  const live = useTripStatuses(trips, depositReturn)

  /* The checking message stays until a confirmed trip turns paid (or a paid one is all there is to see). */
  const seen = useRef<Record<string, RequestStatus>>({})
  useEffect(() => {
    if (!depositReturn) return
    let turnedPaid = false
    let loaded = trips.length > 0
    let anyConfirmed = false
    let anyPaid = false
    for (const t of trips) {
      const l = live[t.id]
      if (!l) loaded = false
      if (l?.kind !== 'ok') continue
      const now = l.status.status
      if (seen.current[t.id] === 'confirmed' && now === 'paid') turnedPaid = true
      if (now === 'confirmed') anyConfirmed = true
      if (now === 'paid') anyPaid = true
      seen.current[t.id] = now
    }
    if (turnedPaid || (loaded && anyPaid && !anyConfirmed)) {
      setParams(
        (p) => {
          const next = new URLSearchParams(p)
          next.delete('deposit')
          return next
        },
        { replace: true },
      )
    }
  }, [depositReturn, live, trips, setParams])

  const remove = useCallback((id: string) => setTrips(removeTrip(id)), [])

  const [hasDetails, setHasDetails] = useState(hasStoredDetails)
  const [confirming, setConfirming] = useState(false)
  const [cleared, setCleared] = useState(false)
  const clearAll = () => {
    clearDevice()
    setTrips([])
    setHasDetails(false)
    setConfirming(false)
    setCleared(true)
  }

  return (
    <div className="bg-sand text-asphalt">
      <section className="bg-asphalt px-4 pb-8 pt-8 text-line md:px-8 md:pb-12 md:pt-12">
        <div className="mx-auto max-w-3xl">
          <GuideSign title="Trips" sub="Requests sent from this device" as="h1" size="lg" />
          {depositReturn ? (
            <div
              role="status"
              className="mt-5 flex items-center gap-3 rounded-plate border border-blue-tint/40 bg-asphalt-800 px-4 py-3.5 text-[16px] font-semibold text-line"
            >
              <span aria-hidden="true" className="relative grid h-3 w-3 shrink-0 place-items-center">
                <span className="absolute h-3 w-3 rounded-full bg-blue-tint/40 motion-safe:animate-ping" />
                <span className="h-2 w-2 rounded-full bg-blue-tint" />
              </span>
              {siteConfig.copy.tripsDepositReturn}
            </div>
          ) : null}
        </div>
      </section>

      <section className="px-4 py-8 md:px-8 md:py-12">
        <div className="mx-auto max-w-3xl">
          {trips.length ? (
            <ul className="space-y-4">
              {trips.map((t) => (
                <li key={t.id}>
                  <TripCard trip={t} live={live[t.id]} onRemove={remove} />
                </li>
              ))}
            </ul>
          ) : (
            <div className="space-y-5">
              <p className="text-[17px] leading-relaxed text-asphalt">
                {cleared ? 'This device is cleared. ' : ''}Requests you send from this device show up here, with their status.
              </p>
              <GuideSign title="See the cars" sub="Pick your dates" arrow="up-right" to="/#cars" size="md" as="p" />
            </div>
          )}

          {trips.length || hasDetails ? (
            <div className="mt-10 border-t border-sand-300 pt-5">
              {confirming ? (
                <div role="group" aria-labelledby="clear-device-q" className="rounded-sign border-2 border-asphalt bg-sign-white p-4">
                  <p id="clear-device-q" className="font-semibold text-asphalt">
                    Remove your trips and details from this device?
                  </p>
                  <p className="mt-1 text-[14px] text-sand-ink">Requests you already sent stay with us.</p>
                  <div className="mt-3 flex flex-wrap gap-2.5">
                    <Button variant="primary" onClick={clearAll}>
                      Clear this device
                    </Button>
                    <Button variant="secondary" tone="light" onClick={() => setConfirming(false)}>
                      Keep them
                    </Button>
                  </div>
                </div>
              ) : (
                <Button variant="ghost" tone="light" size="sm" onClick={() => setConfirming(true)} className="-ml-2">
                  Clear this device
                </Button>
              )}
            </div>
          ) : null}
        </div>
      </section>
    </div>
  )
}
