/**
 * Price and availability rules: the defaults and the fixed names.
 * The owner can change every number in the owner app; names never change.
 * Owner: ENGINE-RULES.
 */
import type { DiscountRules, LengthTierId } from './types'

export const DEFAULT_RULES: DiscountRules = {
  tiers: [
    { id: 'd3', minDays: 3, pct: 10 },
    { id: 'd7', minDays: 7, pct: 15 },
    { id: 'd14', minDays: 14, pct: 20 },
    { id: 'd21', minDays: 21, pct: 25 },
    { id: 'd30', minDays: 30, pct: 50 },
  ],
  gap: { pct: 30, maxDays: 7 },
}

/** Approved discount names. */
export const DISCOUNT_NAMES: Record<LengthTierId | 'gap', string> = {
  d3: '3+ day discount',
  d7: 'Weekly discount',
  d14: '2-week discount',
  d21: '3-week discount',
  d30: 'Monthly discount',
  gap: 'Gap deal',
}

/** A request may run at most this many days (end minus start). */
export const MAX_TRIP_DAYS = 90

/** Live state carries prices and taken days for this window around today. */
export const STATE_WINDOW = { backDays: 31, aheadDays: 366 }

/** Limits the owner app and the server both enforce. */
export const LIMITS = {
  pctMax: 90,
  minDaysMax: 90,
  gapMaxDaysMax: 30,
  /** Day prices, cents. */
  priceMin: 100,
  priceMax: 100_000,
  nameMax: 80,
  noteMax: 500,
  emailMax: 120,
  mobileMax: 24,
  /** Dates in one owner days call. */
  datesMax: 400,
}

/** A fresh copy of a rule set, so no caller can change another's rules (or the defaults). */
export function copyRules(rules: DiscountRules): DiscountRules {
  return { tiers: rules.tiers.map((tier) => ({ ...tier })), gap: { ...rules.gap } }
}
