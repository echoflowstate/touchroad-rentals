/**
 * The trip being planned: dates and pick-up spot. Chosen first (on the hero
 * trip sign or the car page calendar) and carried everywhere. Kept for this
 * tab in sessionStorage; dates before today are dropped on load.
 */
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import { siteConfig, type SpotId } from '../site.config'
import { isISODate, todayInChicago } from '../shared/dates'
import type { AddOnId, ISODate } from '../shared/types'

export interface TripPlan {
  start: ISODate | null
  end: ISODate | null
  spot: SpotId
  /** Chosen add-ons. Quotes keep only those the car offers (see pricing.quote). */
  addOns: AddOnId[]
}

interface TripValue extends TripPlan {
  /** Both dates chosen. */
  hasDates: boolean
  setDates: (start: ISODate | null, end: ISODate | null) => void
  setSpot: (spot: SpotId) => void
  toggleAddOn: (id: AddOnId) => void
  clearDates: () => void
}

const TripContext = createContext<TripValue | null>(null)
const KEY = siteConfig.storageKeys.trip
const DEFAULT_SPOT: SpotId = 'vps'

function load(): TripPlan {
  const empty: TripPlan = { start: null, end: null, spot: DEFAULT_SPOT, addOns: [] }
  try {
    const raw = window.sessionStorage.getItem(KEY)
    if (!raw) return empty
    const parsed = JSON.parse(raw) as Partial<TripPlan>
    const today = todayInChicago()
    const spot = siteConfig.spots.some((s) => s.id === parsed.spot) ? (parsed.spot as SpotId) : DEFAULT_SPOT
    const start = isISODate(parsed.start) && parsed.start >= today ? parsed.start : null
    const end = start && isISODate(parsed.end) && parsed.end > start ? parsed.end : null
    const known: AddOnId[] = ['cooler-38', 'cooler-12', 'booster-black', 'booster-pink', 'refuel']
    const addOns = Array.isArray(parsed.addOns) ? parsed.addOns.filter((a) => known.indexOf(a) !== -1) : []
    return { start: end ? start : null, end, spot, addOns }
  } catch {
    return empty
  }
}

export function TripProvider({ children }: { children: ReactNode }) {
  const [plan, setPlan] = useState<TripPlan>(load)

  useEffect(() => {
    try {
      window.sessionStorage.setItem(KEY, JSON.stringify(plan))
    } catch {
      /* storage may be off; the plan still lives in memory */
    }
  }, [plan])

  const setDates = useCallback((start: ISODate | null, end: ISODate | null) => {
    setPlan((p) => ({ ...p, start, end }))
  }, [])
  const setSpot = useCallback((spot: SpotId) => setPlan((p) => ({ ...p, spot })), [])
  const toggleAddOn = useCallback(
    (id: AddOnId) =>
      setPlan((p) => ({ ...p, addOns: p.addOns.indexOf(id) === -1 ? [...p.addOns, id] : p.addOns.filter((a) => a !== id) })),
    [],
  )
  const clearDates = useCallback(() => setPlan((p) => ({ ...p, start: null, end: null })), [])

  const value = useMemo<TripValue>(
    () => ({ ...plan, hasDates: !!(plan.start && plan.end), setDates, setSpot, toggleAddOn, clearDates }),
    [plan, setDates, setSpot, toggleAddOn, clearDates],
  )
  return <TripContext.Provider value={value}>{children}</TripContext.Provider>
}

export function useTrip(): TripValue {
  const value = useContext(TripContext)
  if (!value) throw new Error('useTrip must be used inside TripProvider')
  return value
}
