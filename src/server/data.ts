/**
 * Reading and writing the stores (layout in ./storage.ts), and building the
 * public state. Stored values are read defensively: anything malformed falls
 * back to the defaults from src/data and src/shared instead of reaching a
 * customer, and every rule comes from src/shared.
 * Owner: ENGINE-API.
 */
import { defaultCarSettings, FLEET, isCarId } from '../data/fleet'
import { REVIEWS } from '../data/reviews'
import { takenDays } from '../shared/availability'
import { addDays, isISODate } from '../shared/dates'
import { copyRules, DEFAULT_RULES, STATE_WINDOW } from '../shared/rules'
import type {
  BookingRequest,
  CarId,
  CarSettings,
  DayMarks,
  DiscountRules,
  ISODate,
  PublicCarState,
  PublicRequestStatus,
  PublicState,
  RequestStatus,
} from '../shared/types'
import { validateCarPatch, validateRules } from '../shared/validate'
import { isRequestId } from './crypto'
import { KEYS, type Stores } from './storage'

const STATUSES: readonly RequestStatus[] = ['requested', 'confirmed', 'paid', 'declined']

/** Owner day marks further back than this are dropped on every write. */
export const MARKS_KEEP_DAYS = 60

/** Parallel reads when loading every request. */
const READ_CONCURRENCY = 32

/* ------------------------------------------------------------------ */
/* Requests                                                             */
/* ------------------------------------------------------------------ */

export function isStoredRequest(value: unknown): value is BookingRequest {
  if (!value || typeof value !== 'object') return false
  const r = value as Partial<BookingRequest>
  return (
    isRequestId(r.id) &&
    typeof r.ref === 'string' &&
    typeof r.carId === 'string' &&
    isCarId(r.carId) &&
    isISODate(r.start) &&
    isISODate(r.end) &&
    typeof r.status === 'string' &&
    STATUSES.indexOf(r.status) !== -1 &&
    typeof r.createdAt === 'string' &&
    !!r.quote &&
    typeof r.quote === 'object' &&
    Number.isSafeInteger(r.quote.total) &&
    Number.isSafeInteger(r.quote.deposit)
  )
}

export async function loadRequest(stores: Stores, id: string): Promise<BookingRequest | null> {
  const value = await stores.requests.getJSON<unknown>(KEYS.request(id))
  return isStoredRequest(value) && value.id === id ? value : null
}

export async function saveRequest(stores: Stores, request: BookingRequest): Promise<void> {
  await stores.requests.setJSON(KEYS.request(request.id), request)
}

export async function removeRequest(stores: Stores, id: string): Promise<void> {
  await stores.requests.delete(KEYS.request(id))
}

async function mapLimit<T, R>(items: readonly T[], limit: number, fn: (item: T) => Promise<R>): Promise<R[]> {
  const out = new Array<R>(items.length)
  let next = 0
  const worker = async () => {
    while (next < items.length) {
      const index = next++
      out[index] = await fn(items[index])
    }
  }
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker))
  return out
}

/** Every stored request. A blob deleted mid-read or malformed is skipped. */
export async function loadRequests(stores: Stores): Promise<BookingRequest[]> {
  const keys = await stores.requests.list(KEYS.requestPrefix)
  const values = await mapLimit(keys, READ_CONCURRENCY, (key) => stores.requests.getJSON<unknown>(key))
  return values.filter(isStoredRequest)
}

const compare = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0)

/** Newest first (ties in id order, so the list never shuffles). */
export function newestFirst(requests: readonly BookingRequest[]): BookingRequest[] {
  return [...requests].sort((a, b) => compare(b.createdAt, a.createdAt) || compare(a.id, b.id))
}

/** What the customer's own page may see: status and trip, never name, mobile, email or note. */
export function publicStatus(r: BookingRequest): PublicRequestStatus {
  return {
    id: r.id,
    ref: r.ref,
    status: r.status,
    carId: r.carId,
    start: r.start,
    end: r.end,
    spot: r.spot,
    total: r.quote.total,
    deposit: r.quote.deposit,
  }
}

/* ------------------------------------------------------------------ */
/* Fleet: settings, day marks, rules, hidden reviews                    */
/* ------------------------------------------------------------------ */

function defaultsFor(carId: CarId): CarSettings {
  const car = FLEET.find((c) => c.id === carId)
  if (!car) throw new Error('Unknown car')
  return defaultCarSettings(car)
}

/** Stored settings over the defaults from src/data/fleet.ts. */
export async function loadCarSettings(stores: Stores, carId: CarId): Promise<CarSettings> {
  const defaults = defaultsFor(carId)
  const stored = await stores.fleet.getJSON<unknown>(KEYS.car(carId))
  if (stored === null) return defaults
  const checked = validateCarPatch(stored)
  return checked.ok ? { ...defaults, ...checked.value } : defaults
}

export async function saveCarSettings(stores: Stores, carId: CarId, settings: CarSettings): Promise<void> {
  await stores.fleet.setJSON(KEYS.car(carId), settings)
}

/** Day marks with only real dates and whole-cent prices, each list sorted. */
export function cleanMarks(value: unknown): DayMarks {
  const v = (value && typeof value === 'object' ? value : {}) as { taken?: unknown; prices?: unknown }
  const taken = Array.isArray(v.taken) ? [...new Set(v.taken.filter(isISODate))].sort() : []
  const prices: Record<ISODate, number> = {}
  if (v.prices && typeof v.prices === 'object' && !Array.isArray(v.prices)) {
    const entries = Object.entries(v.prices as Record<string, unknown>).sort(([a], [b]) => compare(a, b))
    for (const [date, cents] of entries) {
      if (isISODate(date) && typeof cents === 'number' && Number.isSafeInteger(cents) && cents >= 0) prices[date] = cents
    }
  }
  return { taken, prices }
}

export async function loadDayMarks(stores: Stores, carId: CarId): Promise<DayMarks> {
  return cleanMarks(await stores.fleet.getJSON<unknown>(KEYS.days(carId)))
}

/** Stores the marks sorted, without marks more than 60 days before today. Returns what was stored. */
export async function saveDayMarks(stores: Stores, carId: CarId, marks: DayMarks, today: ISODate): Promise<DayMarks> {
  const cutoff = addDays(today, -MARKS_KEEP_DAYS)
  const clean = cleanMarks(marks)
  const kept: DayMarks = {
    taken: clean.taken.filter((date) => date >= cutoff),
    prices: Object.fromEntries(Object.entries(clean.prices).filter(([date]) => date >= cutoff)),
  }
  await stores.fleet.setJSON(KEYS.days(carId), kept)
  return kept
}

/** Stored rules, or the defaults when none are stored or they no longer pass the rules check. */
export async function loadRules(stores: Stores): Promise<DiscountRules> {
  const stored = await stores.fleet.getJSON<unknown>(KEYS.rules)
  const checked = stored === null ? null : validateRules(stored)
  return checked && checked.ok ? checked.value : copyRules(DEFAULT_RULES)
}

export async function saveRules(stores: Stores, rules: DiscountRules): Promise<void> {
  await stores.fleet.setJSON(KEYS.rules, rules)
}

export function isReviewId(id: string): boolean {
  return REVIEWS.some((review) => review.id === id)
}

/** Hidden review ids that exist in src/data/reviews.ts, in that file's order. */
export async function loadHiddenReviews(stores: Stores): Promise<string[]> {
  const stored = await stores.fleet.getJSON<unknown>(KEYS.reviewsHidden)
  const hidden = new Set(Array.isArray(stored) ? stored.filter((id): id is string => typeof id === 'string') : [])
  return REVIEWS.filter((review) => hidden.has(review.id)).map((review) => review.id)
}

export async function saveHiddenReviews(stores: Stores, ids: readonly string[]): Promise<string[]> {
  const hidden = new Set(ids)
  const kept = REVIEWS.filter((review) => hidden.has(review.id)).map((review) => review.id)
  await stores.fleet.setJSON(KEYS.reviewsHidden, kept)
  return kept
}

/* ------------------------------------------------------------------ */
/* The whole picture, and the public state built from it                */
/* ------------------------------------------------------------------ */

export interface CarRecord {
  settings: CarSettings
  marks: DayMarks
}

/** Everything the public state and a new request need, read once. */
export interface Snapshot {
  today: ISODate
  rules: DiscountRules
  hiddenReviews: string[]
  cars: Record<CarId, CarRecord>
  requests: BookingRequest[]
}

export async function loadSnapshot(stores: Stores, today: ISODate): Promise<Snapshot> {
  const [rules, hiddenReviews, requests, carEntries] = await Promise.all([
    loadRules(stores),
    loadHiddenReviews(stores),
    loadRequests(stores),
    Promise.all(
      FLEET.map(async (car) => {
        const [settings, marks] = await Promise.all([loadCarSettings(stores, car.id), loadDayMarks(stores, car.id)])
        return [car.id, { settings, marks }] as const
      }),
    ),
  ])
  const cars = Object.fromEntries(carEntries) as Record<CarId, CarRecord>
  return { today, rules, hiddenReviews, cars, requests }
}

/** The whole taken set of a car: owner marks plus confirmed and paid requests, any date. */
export function carTaken(snapshot: Snapshot, carId: CarId, exceptId?: string): Set<ISODate> {
  return takenDays(carId, snapshot.cars[carId].marks.taken, snapshot.requests, exceptId)
}

/** First and last day of the public state window, both included. */
export function stateWindow(today: ISODate): { from: ISODate; to: ISODate } {
  return { from: addDays(today, -STATE_WINDOW.backDays), to: addDays(today, STATE_WINDOW.aheadDays) }
}

/** The PublicState of GET /api/state: settings, owner prices and taken days inside the window. */
export function publicState(snapshot: Snapshot): PublicState {
  const { from, to } = stateWindow(snapshot.today)
  const inWindow = (date: ISODate) => date >= from && date <= to
  const cars = {} as Record<CarId, PublicCarState>
  for (const car of FLEET) {
    const record = snapshot.cars[car.id]
    cars[car.id] = {
      ...record.settings,
      prices: Object.fromEntries(Object.entries(record.marks.prices).filter(([date]) => inWindow(date))),
      taken: [...carTaken(snapshot, car.id)].filter(inWindow).sort(),
    }
  }
  return {
    today: snapshot.today,
    rules: copyRules(snapshot.rules),
    hiddenReviews: [...snapshot.hiddenReviews],
    cars,
  }
}
