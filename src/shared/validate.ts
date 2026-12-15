/**
 * Input validation shared by the request form and the server, so the form
 * says exactly what the server would refuse.
 * Owner: ENGINE-RULES.
 */
import { getCar, isCarId } from '../data/fleet'
import { PAY_REST_METHODS, SPOTS } from '../site.config'
import type { CarPatch, DaysBody } from './api'
import { isISODate } from './dates'
import { money } from './format'
import { DEPOSIT_AMOUNTS, isDepositAmount } from './messages'
import { LIMITS } from './rules'
import type { AddOnId, DiscountRules, RequestInput } from './types'

export interface FieldError {
  field: string
  message: string
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/
/** What a typed phone number may hold: digits, spaces, ( ) . - and one leading +. */
const MOBILE_CHARS_RE = /^\+?[\d\s().-]+$/
/** A US (North American) number: area code and exchange each start 2 to 9. */
const NANP_RE = /^[2-9]\d{2}[2-9]\d{6}$/

/** Digits only. */
export function mobileDigits(value: string): string {
  return value.replace(/\D/g, '')
}

/**
 * The mobile as E.164 (a plus, the country code, then the number, digits
 * only), or null when it is not a number we can text. US numbers: 10 digits,
 * or 11 starting with 1, with or without a leading +. Other countries: a
 * leading + and 8 to 15 digits. For sms: and tel: links in the owner app.
 */
export function mobileE164(value: string): string | null {
  const trimmed = value.trim()
  if (!MOBILE_CHARS_RE.test(trimmed)) return null
  const digits = mobileDigits(trimmed)
  const plus = trimmed.startsWith('+')
  const us = digits.length === 11 && digits.startsWith('1') ? digits.slice(1) : !plus && digits.length === 10 ? digits : null
  if (us !== null) return NANP_RE.test(us) ? `+1${us}` : null
  return plus && !digits.startsWith('1') && digits.length >= 8 && digits.length <= 15 ? `+${digits}` : null
}

/** A number we can text: see mobileE164. */
export function isMobile(value: string): boolean {
  return mobileE164(value) !== null
}

export function isEmail(value: string): boolean {
  return value.length <= LIMITS.emailMax && EMAIL_RE.test(value.trim())
}

const isWholeNumber = (v: unknown, lo: number, hi: number): v is number =>
  typeof v === 'number' && Number.isInteger(v) && v >= lo && v <= hi

/**
 * Validates and normalizes the customer's part of a request. Returns the
 * first error per field. Date availability and the total are checked by the
 * server against live state (see availability.rangeProblem and pricing.totalMatches).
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

  const addOnsRaw: unknown = r.addOns ?? []
  const car = isCarId(carId) ? getCar(carId) : undefined
  const addOns: AddOnId[] = []
  const addOnsOk =
    Array.isArray(addOnsRaw) &&
    addOnsRaw.every((a) => typeof a === 'string' && car !== undefined && car.addOns.indexOf(a as AddOnId) !== -1)
  if (!addOnsOk) errors.push({ field: 'addOns', message: 'That add-on is not offered on this car.' })
  else for (const a of addOnsRaw as AddOnId[]) if (addOns.indexOf(a) === -1) addOns.push(a)

  const payRest = str('payRest')
  if (!PAY_REST_METHODS.some((m) => m.id === payRest)) errors.push({ field: 'payRest', message: 'Choose how you will pay the rest.' })

  const name = str('name')
  if (name.length < 2 || name.length > LIMITS.nameMax || !/\p{L}/u.test(name)) {
    errors.push({ field: 'name', message: 'Enter your name.' })
  }
  const mobile = str('mobile')
  if (mobile.length > LIMITS.mobileMax || !isMobile(mobile)) errors.push({ field: 'mobile', message: 'Enter a mobile number we can text.' })
  const email = str('email')
  if (!isEmail(email)) errors.push({ field: 'email', message: 'Enter an email address.' })
  const note = str('note')
  if (note.length > LIMITS.noteMax) {
    errors.push({ field: 'note', message: `Keep the note to ${LIMITS.noteMax} characters or fewer.` })
  }

  const shownTotal = r.shownTotal
  if (typeof shownTotal !== 'number' || !Number.isSafeInteger(shownTotal) || shownTotal < 0) {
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

/** Validates an owner car patch. Deposit must be an amount with a payment link; prices are cents. */
export function validateCarPatch(raw: unknown): { ok: true; value: CarPatch } | { ok: false; errors: FieldError[] } {
  const errors: FieldError[] = []
  const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>
  const value: CarPatch = {}
  const price = (key: 'basePrice' | 'floor') => {
    if (!(key in r)) return
    const v = r[key]
    if (!isWholeNumber(v, LIMITS.priceMin, LIMITS.priceMax)) errors.push({ field: key, message: 'Enter a price in dollars.' })
    else value[key] = v
  }
  price('basePrice')
  price('floor')
  if ('deposit' in r) {
    if (isDepositAmount(r.deposit)) value.deposit = r.deposit
    else errors.push({ field: 'deposit', message: `Deposit is ${DEPOSIT_AMOUNTS.map((a) => money(a * 100)).join(' or ')}.` })
  }
  if ('paused' in r) {
    if (typeof r.paused === 'boolean') value.paused = r.paused
    else errors.push({ field: 'paused', message: 'Paused is on or off.' })
  }
  return errors.length ? { ok: false, errors } : { ok: true, value }
}

/** Validates discount rules: percents 0..pctMax, tier days 1..minDaysMax rising, gap days 1..gapMaxDaysMax. */
export function validateRules(raw: unknown): { ok: true; value: DiscountRules } | { ok: false; errors: FieldError[] } {
  const errors: FieldError[] = []
  const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>
  const ids = ['d3', 'd7', 'd14', 'd21', 'd30'] as const
  const tiersRaw = Array.isArray(r.tiers) ? (r.tiers as Record<string, unknown>[]) : []
  const tiers: DiscountRules['tiers'] = []
  for (const id of ids) {
    const t = tiersRaw.find((x) => x && x.id === id)
    if (!t || !isWholeNumber(t.minDays, 1, LIMITS.minDaysMax) || !isWholeNumber(t.pct, 0, LIMITS.pctMax)) {
      errors.push({
        field: `tiers.${id}`,
        message: `Each tier needs days (1 to ${LIMITS.minDaysMax}) and a percent (0 to ${LIMITS.pctMax}).`,
      })
      continue
    }
    tiers.push({ id, minDays: t.minDays, pct: t.pct })
  }
  for (let i = 1; i < tiers.length; i++) {
    if (tiers[i].minDays <= tiers[i - 1].minDays) {
      errors.push({ field: `tiers.${tiers[i].id}`, message: 'Each tier needs more days than the one before.' })
      break
    }
  }
  const gap = (r.gap && typeof r.gap === 'object' ? r.gap : {}) as Record<string, unknown>
  if (!isWholeNumber(gap.pct, 0, LIMITS.pctMax)) {
    errors.push({ field: 'gap.pct', message: `Gap deal percent is 0 to ${LIMITS.pctMax}.` })
  }
  if (!isWholeNumber(gap.maxDays, 1, LIMITS.gapMaxDaysMax)) {
    errors.push({ field: 'gap.maxDays', message: `Gap length is 1 to ${LIMITS.gapMaxDaysMax} days.` })
  }
  if (errors.length) return { ok: false, errors }
  return { ok: true, value: { tiers, gap: { pct: gap.pct as number, maxDays: gap.maxDays as number } } }
}

/** Validates an owner days body: a known car, 1 to LIMITS.datesMax real dates, a known action. */
export function validateDaysBody(raw: unknown): { ok: true; value: DaysBody } | { ok: false; errors: FieldError[] } {
  const errors: FieldError[] = []
  const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>
  const carId = typeof r.carId === 'string' ? r.carId : ''
  if (!isCarId(carId)) errors.push({ field: 'carId', message: 'Unknown car.' })
  const dates = Array.isArray(r.dates) ? r.dates : []
  if (dates.length < 1 || dates.length > LIMITS.datesMax || !dates.every(isISODate)) {
    errors.push({ field: 'dates', message: `Choose between 1 and ${LIMITS.datesMax} days.` })
  }
  const action = r.action
  if (action !== 'taken' && action !== 'free' && action !== 'price' && action !== 'base') {
    errors.push({ field: 'action', message: 'Unknown action.' })
  }
  let price: number | undefined
  if (action === 'price') {
    if (!isWholeNumber(r.price, LIMITS.priceMin, LIMITS.priceMax)) errors.push({ field: 'price', message: 'Enter a price in dollars.' })
    else price = r.price
  }
  if (errors.length) return { ok: false, errors }
  return {
    ok: true,
    value: { carId: carId as DaysBody['carId'], dates: Array.from(new Set(dates as string[])).sort(), action: action as DaysBody['action'], price },
  }
}
