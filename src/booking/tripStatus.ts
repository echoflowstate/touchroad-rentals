/**
 * Live status for this device's trips, from GET /api/requests/:id.
 * Checks on open, when the tab comes back (focus or visible), and on a timer
 * while the page is visible and any trip is still requested or confirmed:
 * every 30 s, or every 5 s for the first 2 minutes after a payment page sent
 * the customer back (fast).
 * Owner: BOOKING.
 */
import { useCallback, useEffect, useRef, useState } from 'react'
import { getRequestStatus } from '../client/api'
import { ApiError } from '../client/http'
import type { PublicRequestStatus } from '../shared/types'
import type { StoredTrip } from './device'

export const POLL_MS = 30_000
export const FAST_POLL_MS = 5_000
export const FAST_FOR_MS = 120_000
const BACK_GAP_MS = 2_000

/** A trip's last check. Not there yet means it is being checked. */
export type TripLive =
  | { kind: 'ok'; status: PublicRequestStatus }
  | { kind: 'gone' }
  | { kind: 'error'; last: PublicRequestStatus | null }

function stillMoving(live: TripLive | undefined): boolean {
  if (!live || live.kind === 'error') return true
  return live.kind === 'ok' && (live.status.status === 'requested' || live.status.status === 'confirmed')
}

export function useTripStatuses(trips: readonly StoredTrip[], fast: boolean): Record<string, TripLive> {
  const [live, setLive] = useState<Record<string, TripLive>>({})
  const tripsRef = useRef(trips)
  const liveRef = useRef(live)
  useEffect(() => {
    tripsRef.current = trips
    liveRef.current = live
  })

  const checkAll = useCallback(async () => {
    const list = tripsRef.current
    if (!list.length) return
    const results = await Promise.all(
      list.map(async (t): Promise<[string, TripLive]> => {
        try {
          return [t.id, { kind: 'ok', status: await getRequestStatus(t.id) }]
        } catch (error) {
          if (error instanceof ApiError && error.code === 'NOT_FOUND') return [t.id, { kind: 'gone' }]
          const prev = liveRef.current[t.id]
          const last = prev?.kind === 'ok' ? prev.status : prev?.kind === 'error' ? prev.last : null
          return [t.id, { kind: 'error', last }]
        }
      }),
    )
    setLive((current) => {
      const next = { ...current }
      for (const [id, value] of results) next[id] = value
      return next
    })
  }, [])

  /* On open, and whenever the set of trips changes. */
  const ids = trips.map((t) => t.id).join(' ')
  useEffect(() => {
    void checkAll()
  }, [ids, checkAll])

  /* When the tab comes back (focus and visibility often fire together: one check). */
  const lastBack = useRef(0)
  useEffect(() => {
    const onBack = () => {
      if (document.visibilityState !== 'visible' || Date.now() - lastBack.current < BACK_GAP_MS) return
      lastBack.current = Date.now()
      void checkAll()
    }
    window.addEventListener('focus', onBack)
    document.addEventListener('visibilitychange', onBack)
    return () => {
      window.removeEventListener('focus', onBack)
      document.removeEventListener('visibilitychange', onBack)
    }
  }, [checkAll])

  /* The timer: only while visible and something can still change. */
  const fastSince = useRef<number | null>(null)
  useEffect(() => {
    if (fast && fastSince.current === null) fastSince.current = Date.now()
    if (!fast) fastSince.current = null
  }, [fast])

  const moving = trips.some((t) => stillMoving(live[t.id]))
  const [visible, setVisible] = useState(() => typeof document === 'undefined' || document.visibilityState === 'visible')
  useEffect(() => {
    const onChange = () => setVisible(document.visibilityState === 'visible')
    document.addEventListener('visibilitychange', onChange)
    return () => document.removeEventListener('visibilitychange', onChange)
  }, [])

  useEffect(() => {
    if (!visible || !moving) return
    const since = fastSince.current
    const delay = fast && since !== null && Date.now() - since < FAST_FOR_MS ? FAST_POLL_MS : POLL_MS
    const timer = window.setTimeout(() => void checkAll(), delay)
    return () => window.clearTimeout(timer)
  }, [visible, moving, fast, live, checkAll])

  return live
}
