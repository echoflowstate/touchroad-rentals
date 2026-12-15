/**
 * What this device keeps, in localStorage, and nothing more:
 * - details: name, mobile, email and how the rest is paid (never the note),
 *   so the next request is quicker. "Clear my details" wipes them.
 * - trips: the requests sent from here, so Trips can show their status.
 * Storage may be off (private windows): every call fails quietly.
 * Owner: BOOKING.
 */
import { siteConfig, type PayRestId, type SpotId } from '../site.config'
import { isCarId } from '../data/fleet'
import { isISODate } from '../shared/dates'
import type { CarId, ISODate } from '../shared/types'

const DETAILS_KEY = siteConfig.storageKeys.details
const TRIPS_KEY = siteConfig.storageKeys.trips

export interface StoredDetails {
  name: string
  mobile: string
  email: string
  payRest: PayRestId | ''
}

export interface StoredTrip {
  id: string
  ref: string
  carId: CarId
  start: ISODate
  end: ISODate
  spot: SpotId
  /** Cents. */
  total: number
  /** Cents. */
  deposit: number
  email: string
  /** ISO timestamp. */
  createdAt: string
}

export const EMPTY_DETAILS: StoredDetails = { name: '', mobile: '', email: '', payRest: '' }

function storage(): Storage | null {
  try {
    return typeof window === 'undefined' ? null : window.localStorage
  } catch {
    return null
  }
}

function read(key: string): unknown {
  try {
    const raw = storage()?.getItem(key)
    return raw ? (JSON.parse(raw) as unknown) : null
  } catch {
    return null
  }
}

function write(key: string, value: unknown): boolean {
  try {
    const s = storage()
    if (!s) return false
    s.setItem(key, JSON.stringify(value))
    return true
  } catch {
    return false
  }
}

function remove(key: string): void {
  try {
    storage()?.removeItem(key)
  } catch {
    /* nothing kept to remove */
  }
}

const str = (v: unknown) => (typeof v === 'string' ? v : '')
const isPayRest = (v: unknown): v is PayRestId => siteConfig.payRest.some((m) => m.id === v)
const isSpot = (v: unknown): v is SpotId => siteConfig.spots.some((s) => s.id === v)

/* ------------------------------------------------------------------ */
/* Details                                                              */
/* ------------------------------------------------------------------ */

export function loadDetails(): StoredDetails {
  const raw = read(DETAILS_KEY)
  if (!raw || typeof raw !== 'object') return { ...EMPTY_DETAILS }
  const r = raw as Record<string, unknown>
  return { name: str(r.name), mobile: str(r.mobile), email: str(r.email), payRest: isPayRest(r.payRest) ? r.payRest : '' }
}

/** Keeps exactly name, mobile, email and payRest. Anything else passed in is dropped. */
export function saveDetails(details: StoredDetails): boolean {
  const kept: StoredDetails = {
    name: details.name.trim(),
    mobile: details.mobile.trim(),
    email: details.email.trim(),
    payRest: details.payRest,
  }
  return write(DETAILS_KEY, kept)
}

export function hasStoredDetails(): boolean {
  const d = loadDetails()
  return !!(d.name || d.mobile || d.email || d.payRest)
}

export function clearDetails(): void {
  remove(DETAILS_KEY)
}

/* ------------------------------------------------------------------ */
/* Trips                                                                */
/* ------------------------------------------------------------------ */

function toTrip(raw: unknown): StoredTrip | null {
  if (!raw || typeof raw !== 'object') return null
  const r = raw as Record<string, unknown>
  const carId = str(r.carId)
  if (!str(r.id) || !str(r.ref) || !isCarId(carId) || !isISODate(r.start) || !isISODate(r.end) || !isSpot(r.spot)) {
    return null
  }
  if (typeof r.total !== 'number' || typeof r.deposit !== 'number') return null
  return {
    id: str(r.id),
    ref: str(r.ref),
    carId,
    start: r.start,
    end: r.end,
    spot: r.spot,
    total: r.total,
    deposit: r.deposit,
    email: str(r.email),
    createdAt: str(r.createdAt),
  }
}

/** This device's trips, newest first. */
export function loadTrips(): StoredTrip[] {
  const raw = read(TRIPS_KEY)
  if (!Array.isArray(raw)) return []
  const out: StoredTrip[] = []
  for (const item of raw) {
    const trip = toTrip(item)
    if (trip && !out.some((t) => t.id === trip.id)) out.push(trip)
  }
  return out.sort((a, b) => (a.createdAt < b.createdAt ? 1 : a.createdAt > b.createdAt ? -1 : 0))
}

/** Adds (or replaces) a trip. Stores only the StoredTrip fields. */
export function addTrip(trip: StoredTrip): boolean {
  const clean = toTrip(trip)
  if (!clean) return false
  return write(TRIPS_KEY, [clean, ...loadTrips().filter((t) => t.id !== clean.id)])
}

export function removeTrip(id: string): StoredTrip[] {
  const next = loadTrips().filter((t) => t.id !== id)
  if (next.length) write(TRIPS_KEY, next)
  else remove(TRIPS_KEY)
  return next
}

/** Clear this device: stored trips and remembered details. */
export function clearDevice(): void {
  remove(TRIPS_KEY)
  remove(DETAILS_KEY)
}
