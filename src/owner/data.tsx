/**
 * The owner's data: requests plus the live state (settings, rules, hidden
 * reviews, day marks), loaded together once signed in and shared by every tab.
 * Refreshes when the app comes back into view.
 * Owner: OWNER.
 */
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { takenDays } from '../shared/availability'
import type { BookingRequest, CarId, CarSettings, DayMarks, DiscountRules, ISODate, PublicState } from '../shared/types'
import { ownerApi, problemText } from './api'

export interface OwnerSnapshot {
  today: ISODate
  rules: DiscountRules
  hiddenReviews: string[]
  cars: Record<CarId, CarSettings>
  /** The owner's own marks: taken days without request days, and her day prices. */
  marks: Record<CarId, DayMarks>
}

/** Splits live state into settings and the owner's own marks (taken minus confirmed and paid request days). */
export function snapshotFrom(state: PublicState, requests: readonly BookingRequest[]): OwnerSnapshot {
  const cars = {} as Record<CarId, CarSettings>
  const marks = {} as Record<CarId, DayMarks>
  for (const carId of Object.keys(state.cars) as CarId[]) {
    const { prices, taken, basePrice, floor, deposit, paused } = state.cars[carId]
    const requestDays = takenDays(carId, [], requests)
    cars[carId] = { basePrice, floor, deposit, paused }
    marks[carId] = { taken: taken.filter((day) => !requestDays.has(day)), prices: { ...prices } }
  }
  return { today: state.today, rules: state.rules, hiddenReviews: [...state.hiddenReviews], cars, marks }
}

/** Newest first. */
export function newestFirst(requests: readonly BookingRequest[]): BookingRequest[] {
  return [...requests].sort((a, b) => (a.createdAt < b.createdAt ? 1 : a.createdAt > b.createdAt ? -1 : 0))
}

interface OwnerDataValue {
  snapshot: OwnerSnapshot | null
  requests: BookingRequest[] | null
  /** A load failed and nothing is on screen yet. */
  error: string | null
  refreshing: boolean
  refresh: () => Promise<void>
  putRequest: (request: BookingRequest) => void
  dropRequest: (id: string) => void
  putMarks: (carId: CarId, marks: DayMarks) => void
  putCar: (carId: CarId, settings: CarSettings) => void
  putRules: (rules: DiscountRules) => void
  putHidden: (hiddenReviews: string[]) => void
}

const OwnerDataContext = createContext<OwnerDataValue | null>(null)

const FOCUS_GAP_MS = 10_000

export function OwnerDataProvider({ children }: { children: ReactNode }) {
  const [snapshot, setSnapshot] = useState<OwnerSnapshot | null>(null)
  const [requests, setRequests] = useState<BookingRequest[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [refreshing, setRefreshing] = useState(false)
  const inflight = useRef<Promise<void> | null>(null)
  const lastLoad = useRef(0)

  const refresh = useCallback(() => {
    if (inflight.current) return inflight.current
    lastLoad.current = Date.now()
    setRefreshing(true)
    const run = Promise.all([ownerApi.state(), ownerApi.requests()])
      .then(([state, list]) => {
        setSnapshot(snapshotFrom(state, list.requests))
        setRequests(newestFirst(list.requests))
        setError(null)
      })
      .catch((e: unknown) => setError(problemText(e)))
      .finally(() => {
        inflight.current = null
        setRefreshing(false)
      })
    inflight.current = run
    return run
  }, [])

  useEffect(() => {
    void refresh()
    const onBack = () => {
      if (document.visibilityState === 'visible' && Date.now() - lastLoad.current > FOCUS_GAP_MS) void refresh()
    }
    document.addEventListener('visibilitychange', onBack)
    window.addEventListener('focus', onBack)
    return () => {
      document.removeEventListener('visibilitychange', onBack)
      window.removeEventListener('focus', onBack)
    }
  }, [refresh])

  const putRequest = useCallback((request: BookingRequest) => {
    setRequests((list) => newestFirst([...(list ?? []).filter((r) => r.id !== request.id), request]))
  }, [])
  const dropRequest = useCallback((id: string) => {
    setRequests((list) => (list ?? []).filter((r) => r.id !== id))
  }, [])
  const putMarks = useCallback((carId: CarId, marks: DayMarks) => {
    setSnapshot((s) => (s ? { ...s, marks: { ...s.marks, [carId]: marks } } : s))
  }, [])
  const putCar = useCallback((carId: CarId, settings: CarSettings) => {
    setSnapshot((s) => (s ? { ...s, cars: { ...s.cars, [carId]: settings } } : s))
  }, [])
  const putRules = useCallback((rules: DiscountRules) => {
    setSnapshot((s) => (s ? { ...s, rules } : s))
  }, [])
  const putHidden = useCallback((hiddenReviews: string[]) => {
    setSnapshot((s) => (s ? { ...s, hiddenReviews } : s))
  }, [])

  const value = useMemo<OwnerDataValue>(
    () => ({ snapshot, requests, error, refreshing, refresh, putRequest, dropRequest, putMarks, putCar, putRules, putHidden }),
    [snapshot, requests, error, refreshing, refresh, putRequest, dropRequest, putMarks, putCar, putRules, putHidden],
  )
  return <OwnerDataContext.Provider value={value}>{children}</OwnerDataContext.Provider>
}

export function useOwnerData(): OwnerDataValue {
  const value = useContext(OwnerDataContext)
  if (!value) throw new Error('useOwnerData must be used inside OwnerDataProvider')
  return value
}
