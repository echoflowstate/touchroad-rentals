/**
 * Input validation shared by the request form and the server, so the form
 * says exactly what the server would refuse.
 * Owner: ENGINE-RULES.
 */
import { getCar, isCarId } from '../data/fleet'
import { PAY_REST_METHODS, SPOTS } from '../site.config'
import type { CarPatch, DaysBody } from './api'
import { isISODate } from './dates'
import { LIMITS } from './rules'
import type { AddOnId, DiscountRules, RequestInput } from './types'

export interface FieldError {
  field: string
  message: string
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/

/** Digits only. */
export function mobileDigits(value: string): string {
  return value.replace(/\D/g, '')
}

/** A US mobile: 10 digits, or 11 starting with 1. Other countries: 8 to 15 digits with a leading +. */
export function isMobile(value: string): boolean {
  const trimmed = value.trim()
  const digits = mobileDigits(trimmed)
  if (trimmed.startsWith('+')) return digits.length >= 8 && digits.length <= 15
  return digits.length === 10 || (digits.length === 11 && digits.startsWith('1'))
}

export function isEmail(value: string): boolean {
  return value.length <= LIMITS.emailMax && EMAIL_RE.test(value.trim())
}

/**
 * Validates and normalizes the customer's part of a request. Returns the
 * first error per field. Date availability and the total are checked by the
 * server against live state (see availability.rangeProblem and pricing.quote).
 */
export function validateRequestInput(raw: unknown): { ok: true; value: RequestInput } | { ok: false; errors: FieldError[] } {
  const errors: FieldError[] = []
  const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>
  const str = (key: string) => (typeof r[key] === 'string' ? (r[key] as string).trim() : '')

  const carId = str('carId')
  if (!isCarId(carId)) errors.push({ field: 'carId', message: 'Choose a car.' })
  const start = str('start')
  const end = str('end')
  if (!isISODate(start)) errors.push({ field: 'start', message: 'Choose a pick-up date.' })
  if (!isISODate(end)) errors.push({ field: 'end', message: 'Choose a return date.' })
  const spot = str('spot')
  if (!SPOTS.some((s) => s.id === spot)) errors.push({ field: 'spot', message: 'Choose a pick-up spot.' })

  const addOnsRaw = Array.isArray(r.addOns) ? r.addOns : []
  const car = isCarId(carId) ? getCar(carId) : undefined
  const addOns: AddOnId[] = []
  for (const a of addOnsRaw) {
    if (typeof a !== 'string' || !car || car.addOns.indexOf(a as AddOnId) === -1) {
      errors.push({ field: 'addOns', message: 'That add-on is not offered on this car.' })
      break
    }
    if (addOns.indexOf(a as AddOnId) === -1) addOns.push(a as AddOnId)
  }

  const payRest = str('payRest')
  if (!PAY_REST_METHODS.some((m) => m.id === payRest)) errors.push({ field: 'payRest', message: 'Choose how you will pay the rest.' })

  const name = str('name')
  if (name.length < 2 || name.length > LIMITS.nameMax) errors.push({ field: 'name', message: 'Enter your name.' })
  const mobile = str('mobile')
  if (mobile.length > LIMITS.mobileMax || !isMobile(mobile)) errors.push({ field: 'mobile', message: 'Enter a mobile number we can text.' })
  const email = str('email')
  if (!isEmail(email)) errors.push({ field: 'email', message: 'Enter an email address.' })
  const note = str('note')
  if (note.length > LIMITS.noteMax) errors.push({ field: 'note', message: `Keep the note under ${LIMITS.noteMax} characters.` })

  const shownTotal = r.shownTotal
  if (typeof shownTotal !== 'number' || !Number.isInteger(shownTotal) || shownTotal < 0) {
    errors.push({ field: 'shownTotal', message: 'The total is missing.' })
  }
  const website = typeof r.website === 'string' ? r.website : ''

  if (errors.length) return { ok: false, errors }
  return {
    ok: true,
    value: {
      carId: carId as RequestInput['carId'],
      start,
      end,
      spot: spot as RequestInput['spot'],
      addOns,
      payRest: payRest as RequestInput['payRest'],
      name,
      mobile,
      email,
      note,
      shownTotal: shownTotal as number,
      website,
    },
  }
}

/** Validates an owner car patch. Deposit must be 100 or 150; prices are cents. */
export function validateCarPatch(raw: unknown): { ok: true; value: CarPatch } | { ok: false; errors: FieldError[] } {
  const errors: FieldError[] = []
  const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>
  const value: CarPatch = {}
  const price = (key: 'basePrice' | 'floor') => {
    if (!(key in r)) return
    const v = r[key]
    if (typeof v !== 'number' || !Number.isInteger(v) || v < LIMITS.priceMin || v > LIMITS.priceMax) {
      errors.push({ field: key, message: 'Enter a price in dollars.' })
    } else value[key] = v
  }
  price('basePrice')
  price('floor')
  if ('deposit' in r) {
    if (r.deposit === 100 || r.deposit === 150) value.deposit = r.deposit
    else errors.push({ field: 'deposit', message: 'Deposit is $100 or $150.' })
  }
  if ('paused' in r) {
    if (typeof r.paused === 'boolean') value.paused = r.paused
    else errors.push({ field: 'paused', message: 'Paused is on or off.' })
  }
  return errors.length ? { ok: false, errors } : { ok: true, value }
}

/** Validates discount rules: percents 0..90, tier days ascending, gap days 1..30. */
export function validateRules(raw: unknown): { ok: true; value: DiscountRules } | { ok: false; errors: FieldError[] } {
  const errors: FieldError[] = []
  const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>
  const ids = ['d3', 'd7', 'd14', 'd21', 'd30'] as const
  const tiersRaw = Array.isArray(r.tiers) ? (r.tiers as Record<string, unknown>[]) : []
  const isInt = (v: unknown, lo: number, hi: number) => typeof v === 'number' && Number.isInteger(v) && v >= lo && v <= hi
  const tiers: DiscountRules['tiers'] = []
  for (const id of ids) {
    const t = tiersRaw.find((x) => x && x.id === id)
    if (!t || !isInt(t.minDays, 1, LIMITS.minDaysMax) || !isInt(t.pct, 0, LIMITS.pctMax)) {
      errors.push({ field: `tiers.${id}`, message: 'Each tier needs days (1 to 90) and a percent (0 to 90).' })
      continue
    }
    tiers.push({ id, minDays: t.minDays as number, pct: t.pct as number })
  }
  for (let i = 1; i < tiers.length; i++) {
    if (tiers[i].minDays <= tiers[i - 1].minDays) {
      errors.push({ field: `tiers.${tiers[i].id}`, message: 'Each tier needs more days than the one before.' })
      break
    }
  }
  const gap = (r.gap && typeof r.gap === 'object' ? r.gap : {}) as Record<string, unknown>
  if (!isInt(gap.pct, 0, LIMITS.pctMax)) errors.push({ field: 'gap.pct', message: 'Gap deal percent is 0 to 90.' })
  if (!isInt(gap.maxDays, 1, LIMITS.gapMaxDaysMax)) errors.push({ field: 'gap.maxDays', message: 'Gap length is 1 to 30 days.' })
  if (errors.length) return { ok: false, errors }
  return { ok: true, value: { tiers, gap: { pct: gap.pct as number, maxDays: gap.maxDays as number } } }
}

/** Validates an owner days body: a known car, 1 to 400 real dates, a known action. */
export function validateDaysBody(raw: unknown): { ok: true; value: DaysBody } | { ok: false; errors: FieldError[] } {
  const errors: FieldError[] = []
  const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>
  const carId = typeof r.carId === 'string' ? r.carId : ''
  if (!isCarId(carId)) errors.push({ field: 'carId', message: 'Unknown car.' })
  const dates = Array.isArray(r.dates) ? r.dates : []
  if (dates.length < 1 || dates.length > 400 || !dates.every(isISODate)) {
    errors.push({ field: 'dates', message: 'Choose between 1 and 400 days.' })
  }
  const action = r.action
  if (action !== 'taken' && action !== 'free' && action !== 'price' && action !== 'base') {
    errors.push({ field: 'action', message: 'Unknown action.' })
  }
  let price: number | undefined
  if (action === 'price') {
    const p = r.price
    if (typeof p !== 'number' || !Number.isInteger(p) || p < LIMITS.priceMin || p > LIMITS.priceMax) {
      errors.push({ field: 'price', message: 'Enter a price in dollars.' })
    } else price = p
  }
  if (errors.length) return { ok: false, errors }
  return {
    ok: true,
    value: { carId: carId as DaysBody['carId'], dates: Array.from(new Set(dates as string[])).sort(), action: action as DaysBody['action'], price },
  }
}
