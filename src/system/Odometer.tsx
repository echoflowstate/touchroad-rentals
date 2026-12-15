/**
 * Odometer: money that rolls digit by digit when it changes, like a dash
 * odometer. Each digit is a vertical strip of 0-9 that slides to the new
 * digit (280 ms, ease-metal); digits that do not change do not move. The $,
 * commas and cents settle in place. Tabular figures and a fixed cell per digit,
 * so nothing shifts while it rolls. Still under reduced motion.
 *
 * Assistive tech gets the final value as text (never the rolling strips).
 * Owner: SYSTEM. Props are the contract.
 */
import { useState } from 'react'
import { money } from '../shared/format'
import { useReducedMotion } from './motion'

export interface OdometerProps {
  /** Cents. */
  cents: number
  className?: string
  /** Accessible label prefix, e.g. 'Total'. */
  label?: string
  /** Roll when the value changes. Default true. False sets the same face, still. */
  animate?: boolean
}

const DIGITS = ['0', '1', '2', '3', '4', '5', '6', '7', '8', '9'] as const

export interface Glyph {
  /** Stable per place, counted from the right, so units keep their cell. The $ has one key. */
  key: string
  ch: string
  digit: boolean
}

/** Split '$1,234.50' into the whole part and the cents part ('.50'), keyed by place. */
export function glyphs(text: string): { whole: Glyph[]; cents: Glyph[] } {
  const dot = text.indexOf('.')
  const wholeText = dot === -1 ? text : text.slice(0, dot)
  const centsText = dot === -1 ? '' : text.slice(dot)
  const toGlyphs = (s: string, prefix: string) => {
    const chars = Array.from(s)
    return chars.map((ch, i) => {
      const digit = ch >= '0' && ch <= '9'
      const place = chars.length - i
      // The sign and the $ keep one cell however long the number grows; they slide, never fade.
      const key = ch === '$' || ch === '-' ? `${prefix}${ch}` : `${prefix}${digit ? 'd' : `s${ch}`}${place}`
      return { key, ch, digit }
    })
  }
  return { whole: toGlyphs(wholeText, 'w'), cents: toGlyphs(centsText, 'c') }
}

function Digit({ value }: { value: number }) {
  return (
    <span className="odo-cell">
      <span className="odo-ghost">0</span>
      <span className="odo-strip" style={{ transform: `translateY(${-value * 10}%)` }}>
        {DIGITS.map((d) => (
          <span key={d}>{d}</span>
        ))}
      </span>
    </span>
  )
}

function keysOf(text: string | null): Set<string> | null {
  if (text === null) return null
  const g = glyphs(text)
  return new Set([...g.whole, ...g.cents].map((p) => p.key).concat(g.cents.length ? ['cents'] : []))
}

export function Odometer({ cents, className = '', label, animate = true }: OdometerProps) {
  const reduced = useReducedMotion()
  const still = !animate || reduced
  const text = money(cents)

  // The value before the last change: new separators settle in, old ones stay put.
  const [shown, setShown] = useState(text)
  const [before, setBefore] = useState<string | null>(null)
  if (text !== shown) {
    setBefore(shown)
    setShown(text)
  }
  const previous = still ? null : keysOf(before)
  const fresh = (key: string) => (previous !== null && !previous.has(key) ? 'odo-new' : '')

  const { whole, cents: centsPart } = glyphs(text)
  const glyph = (p: Glyph) =>
    p.digit ? (
      <Digit key={p.key} value={Number(p.ch)} />
    ) : (
      <span key={p.key} className={`${p.ch === '$' ? 'odo-sym-dollar' : 'odo-sym'} ${fresh(p.key)}`}>
        {p.ch}
      </span>
    )

  return (
    <span className={`odo ${still ? 'odo-still' : ''} ${className}`} aria-label={label ? `${label} ${text}` : undefined}>
      {label ? <span className="sr-only">{`${label} `}</span> : null}
      <span className="sr-only">{text}</span>
      <span className="odo-face" aria-hidden="true">
        {whole.map(glyph)}
        {centsPart.length ? (
          <span key="cents" className={`odo-cents ${fresh('cents')}`}>
            {centsPart.map(glyph)}
          </span>
        ) : null}
      </span>
    </span>
  )
}
