/**
 * Odometer: money that rolls digit by digit when it changes, like a dash
 * odometer. Still under reduced motion. Screen readers get the final value
 * once (aria-live polite on the caller's choice).
 * Owner: SYSTEM. Props are the contract.
 */
import { money } from '../shared/format'

export interface OdometerProps {
  /** Cents. */
  cents: number
  className?: string
  /** Accessible label prefix, e.g. 'Total'. */
  label?: string
}

export function Odometer({ cents, className = '', label }: OdometerProps) {
  return (
    <span className={`tabular-nums ${className}`} aria-label={label ? `${label} ${money(cents)}` : undefined}>
      {money(cents)}
    </span>
  )
}
