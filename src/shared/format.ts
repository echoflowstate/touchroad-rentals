/**
 * Money formatting. Cents in, text out.
 * Owner: ENGINE-RULES.
 */

/** '$1,234' for whole dollars, '$1,234.50' when cents exist. Negative gets a leading minus. */
export function money(cents: number): string {
  const safe = Number.isFinite(cents) ? Math.round(cents) : 0
  const sign = safe < 0 ? '-' : ''
  const abs = Math.abs(safe)
  const dollars = Math.floor(abs / 100)
  const rest = abs % 100
  const whole = dollars.toLocaleString('en-US')
  return rest === 0 ? `${sign}$${whole}` : `${sign}$${whole}.${String(rest).padStart(2, '0')}`
}

/** Always two decimals: '$1,234.00'. For the owner app and alerts. */
export function moneyExact(cents: number): string {
  const safe = Number.isFinite(cents) ? Math.round(cents) : 0
  const sign = safe < 0 ? '-' : ''
  const abs = Math.abs(safe)
  return `${sign}$${Math.floor(abs / 100).toLocaleString('en-US')}.${String(abs % 100).padStart(2, '0')}`
}

/** Whole dollars, rounded, no symbol: 54 for 5400. */
export function dollars(cents: number): number {
  return Math.round(cents / 100)
}
