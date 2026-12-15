/**
 * Small building blocks for the owner app: buttons, fields, switches, notices,
 * car thumbs and a few plain line glyphs. Dark (asphalt) only, 44 px touch
 * targets, visible focus, quick 150 ms feedback, still under reduced motion.
 * Owner: OWNER.
 */
import { Fragment, useId, type ReactNode } from 'react'
import { getCar, type Car } from '../data/fleet'
import { CAR_MEDIA } from '../media/manifest'
import { TIME_ZONE } from '../site.config'
import type { CarId } from '../shared/types'

export function cx(...parts: Array<string | false | null | undefined>): string {
  return parts.filter(Boolean).join(' ')
}

export const FOCUS =
  'focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-tint'

/* ------------------------------------------------------------------ */
/* Fields                                                               */
/* ------------------------------------------------------------------ */

const INPUT =
  'min-h-[48px] w-full rounded-plate border-2 border-asphalt-600 bg-asphalt-700 px-3 font-display text-lg font-bold tabular-nums text-line ' +
  'placeholder:text-silver-deep focus:border-blue-tint focus:outline-none aria-[invalid=true]:border-sunset'

interface FieldProps {
  label: ReactNode
  value: string
  onChange: (value: string) => void
  /** Text before the number, e.g. '$'. */
  prefix?: string
  /** Text after the number, e.g. '%' or 'days'. */
  suffix?: string
  hint?: ReactNode
  error?: string | null
  /** Marks the field wrong when the message sits elsewhere (one message for a row of fields). */
  invalid?: boolean
  inputMode?: 'numeric' | 'decimal'
  name?: string
  className?: string
}

/** A labelled number field. Kept as text so a half-typed value never jumps. */
export function NumberField({ label, value, onChange, prefix, suffix, hint, error, invalid, inputMode = 'numeric', name, className }: FieldProps) {
  const id = useId()
  const hintId = `${id}-hint`
  const errorId = `${id}-error`
  const described = [hint ? hintId : '', error ? errorId : ''].filter(Boolean).join(' ') || undefined
  return (
    <div className={className}>
      <label htmlFor={id} className="mb-1 block text-sm font-medium text-silver-light">
        {label}
      </label>
      <div className="flex items-center gap-2">
        {prefix ? (
          <span className="font-display text-lg font-bold text-silver" aria-hidden="true">
            {prefix}
          </span>
        ) : null}
        <input
          id={id}
          name={name}
          type="text"
          inputMode={inputMode}
          autoComplete="off"
          enterKeyHint="done"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          aria-invalid={error || invalid ? true : undefined}
          aria-describedby={described}
          className={INPUT}
        />
        {suffix ? <span className="shrink-0 text-sm text-silver">{suffix}</span> : null}
      </div>
      {hint ? (
        <p id={hintId} className="mt-1 text-sm text-silver-deep">
          {hint}
        </p>
      ) : null}
      {error ? (
        <p id={errorId} className="mt-1 text-sm font-medium text-sunset">
          {error}
        </p>
      ) : null}
    </div>
  )
}

/** Dollars typed by the owner to cents. Null when it is not a number with at most two decimals. */
export function dollarsToCents(text: string): number | null {
  const clean = text.trim().replace(/^\$/, '').replace(/,/g, '')
  if (!/^\d+(\.\d{1,2})?$/.test(clean)) return null
  return Math.round(Number(clean) * 100)
}

/** Cents to the text the owner sees in a field: '54' or '24.30'. */
export function centsToField(cents: number): string {
  return cents % 100 === 0 ? String(cents / 100) : (cents / 100).toFixed(2)
}

/** A whole number typed by the owner, or null. */
export function wholeNumber(text: string): number | null {
  const clean = text.trim()
  return /^\d{1,4}$/.test(clean) ? Number(clean) : null
}

/* ------------------------------------------------------------------ */
/* Switch and segmented choice                                          */
/* ------------------------------------------------------------------ */

interface SwitchProps {
  checked: boolean
  onChange: (next: boolean) => void
  label: ReactNode
  /** Words for the two states, shown beside the track. */
  onText?: string
  offText?: string
  disabled?: boolean
  hint?: ReactNode
}

export function Switch({ checked, onChange, label, onText = 'On', offText = 'Off', disabled, hint }: SwitchProps) {
  const id = useId()
  return (
    <div className="flex items-center justify-between gap-4">
      <div className="min-w-0">
        <span id={`${id}-label`} className="block font-medium text-line">
          {label}
        </span>
        {hint ? (
          <span id={`${id}-hint`} className="block text-sm text-silver-deep">
            {hint}
          </span>
        ) : null}
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        aria-labelledby={`${id}-label`}
        aria-describedby={hint ? `${id}-hint` : undefined}
        disabled={disabled}
        onClick={() => onChange(!checked)}
        className={cx(
          'group inline-flex min-h-[44px] shrink-0 items-center gap-2 rounded-plate px-1 disabled:opacity-50',
          FOCUS,
        )}
      >
        <span className="min-w-[2.25rem] text-right font-display text-sm font-bold text-silver-light" aria-hidden="true">
          {checked ? onText : offText}
        </span>
        <span
          className={cx(
            'relative inline-block h-8 w-[52px] rounded-full border-2 transition-colors duration-150 ease-metal motion-reduce:transition-none',
            checked ? 'border-blue bg-blue' : 'border-asphalt-500 bg-asphalt-700',
          )}
          aria-hidden="true"
        >
          <span
            className={cx(
              'absolute left-0 top-[2px] h-6 w-6 rounded-full bg-line transition-transform duration-150 ease-metal motion-reduce:transition-none',
              checked ? 'translate-x-[22px]' : 'translate-x-[2px]',
            )}
          />
        </span>
      </button>
    </div>
  )
}

interface SegmentedProps<T extends string | number> {
  legend: ReactNode
  options: ReadonlyArray<{ value: T; label: string }>
  value: T
  onChange: (value: T) => void
  name: string
}

export function Segmented<T extends string | number>({ legend, options, value, onChange, name }: SegmentedProps<T>) {
  return (
    <fieldset>
      <legend className="mb-1 block text-sm font-medium text-silver-light">{legend}</legend>
      <div className="grid grid-flow-col gap-1 rounded-plate border-2 border-asphalt-600 bg-asphalt-700 p-1">
        {options.map((option) => {
          const on = option.value === value
          return (
            <label
              key={String(option.value)}
              className={cx(
                'relative flex min-h-[44px] cursor-pointer items-center justify-center rounded-[0.3rem] font-display text-lg font-bold tabular-nums',
                'transition-colors duration-150 ease-metal motion-reduce:transition-none',
                'has-[:focus-visible]:outline has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-blue-tint',
                on ? 'bg-blue text-white' : 'text-silver-light hover:text-line',
              )}
            >
              <input
                type="radio"
                name={name}
                className="sr-only"
                checked={on}
                onChange={() => onChange(option.value)}
              />
              {option.label}
            </label>
          )
        })}
      </div>
    </fieldset>
  )
}

/* ------------------------------------------------------------------ */
/* Notices                                                              */
/* ------------------------------------------------------------------ */

export function Notice({ tone, children, className }: { tone: 'error' | 'ok' | 'info'; children: ReactNode; className?: string }) {
  return (
    <p
      role={tone === 'error' ? 'alert' : 'status'}
      className={cx(
        'rounded-plate border-l-4 bg-asphalt-800 px-3 py-2 text-sm',
        tone === 'error' && 'border-sunset text-line',
        tone === 'ok' && 'border-blue-tint text-line',
        tone === 'info' && 'border-silver-deep text-silver-light',
        className,
      )}
    >
      {children}
    </p>
  )
}

/* ------------------------------------------------------------------ */
/* Cars                                                                 */
/* ------------------------------------------------------------------ */

/** 'Explorer' and '2024': the short name the planner shows down the side. */
export function shortName(car: Car): { model: string; year: number } {
  return { model: car.model.split(' ')[0], year: car.year }
}

export function carOf(carId: CarId): Car {
  const car = getCar(carId)
  if (!car) throw new Error(`Unknown car ${carId}`)
  return car
}

/**
 * The car's own lead photo, small. With no usable photo: a calm panel with the
 * short name in type. Decorative next to the car's name, so alt is empty.
 */
export function CarThumb({ carId, width, className }: { carId: CarId; width: number; className?: string }) {
  const photo = CAR_MEDIA[carId]?.[0]
  const height = Math.round((width * 3) / 5)
  if (!photo) {
    const { model } = shortName(carOf(carId))
    return (
      <span
        className={cx('flex shrink-0 items-center justify-center overflow-hidden rounded-[0.3rem] border border-asphalt-600 bg-asphalt-700', className)}
        style={{ width, height }}
        aria-hidden="true"
      >
        {width >= 64 ? <span className="font-display text-xs font-bold tracking-plate text-silver">{model}</span> : null}
      </span>
    )
  }
  const sizes = `${width}px`
  return (
    <picture className={cx('block shrink-0 overflow-hidden rounded-[0.3rem] bg-asphalt-700', className)} style={{ width, height }}>
      <source type="image/avif" srcSet={photo.thumb.avif} sizes={sizes} />
      <source type="image/webp" srcSet={photo.thumb.webp} sizes={sizes} />
      <img
        src={photo.thumb.src}
        width={width}
        height={height}
        alt=""
        loading="lazy"
        decoding="async"
        className="h-full w-full object-cover"
      />
    </picture>
  )
}

/** Text that wraps only between words, so "ST-Line" never splits at its hyphen. */
export function WholeWords({ text }: { text: string }) {
  const words = text.split(' ')
  return (
    <>
      {words.map((word, i) => (
        <Fragment key={i}>
          {i > 0 ? ' ' : null}
          <span className="whitespace-nowrap">{word}</span>
        </Fragment>
      ))}
    </>
  )
}

/* ------------------------------------------------------------------ */
/* Times                                                                */
/* ------------------------------------------------------------------ */

const RECEIVED = new Intl.DateTimeFormat('en-US', {
  timeZone: TIME_ZONE,
  month: 'short',
  day: 'numeric',
  hour: 'numeric',
  minute: '2-digit',
})

/** 'Dec 14, 3:05 PM' in Destin's time. */
export function timeLabel(iso: string): string {
  const d = new Date(iso)
  return Number.isNaN(d.getTime()) ? '' : RECEIVED.format(d)
}

/* ------------------------------------------------------------------ */
/* Owner glyphs: plain lines, no objects                                */
/* ------------------------------------------------------------------ */

/** The owner tab marks and refresh. Phone, message, mail, check and chevrons come from src/system/icons. */
export type GlyphName = 'list' | 'grid' | 'sliders' | 'percent' | 'quote' | 'signal' | 'refresh'

const PATHS: Record<GlyphName, ReactNode> = {
  list: (
    <>
      <path d="M9 6h11M9 12h11M9 18h11" />
      <circle cx="4.5" cy="6" r="1" fill="currentColor" />
      <circle cx="4.5" cy="12" r="1" fill="currentColor" />
      <circle cx="4.5" cy="18" r="1" fill="currentColor" />
    </>
  ),
  grid: <path d="M3.5 5.5h17v14h-17zM3.5 10h17M3.5 14.75h17M9.2 10v9.5M14.8 10v9.5M8 3v4M16 3v4" />,
  sliders: <path d="M4 7h9M17 7h3M4 17h3M11 17h9M15 4.5v5M9 14.5v5" />,
  percent: (
    <>
      <path d="M18.5 5.5l-13 13" />
      <circle cx="7" cy="7" r="2.5" />
      <circle cx="17" cy="17" r="2.5" />
    </>
  ),
  quote: <path d="M5 18c2.5-1 4-3.4 4-6.5V7H4.5v5H9M15 18c2.5-1 4-3.4 4-6.5V7h-4.5v5H19" />,
  signal: (
    <>
      <circle cx="12" cy="14" r="1.6" fill="currentColor" />
      <path d="M8.2 10.2a5.4 5.4 0 0 1 7.6 0M5.4 7.4a9.4 9.4 0 0 1 13.2 0" />
    </>
  ),
  refresh: <path d="M19.5 12a7.5 7.5 0 1 1-2.2-5.3M19.5 4.5v4.2h-4.2" />,
}

export function Glyph({ name, size = 20, className }: { name: GlyphName; size?: number; className?: string }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.8}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
      className={className}
    >
      {PATHS[name]}
    </svg>
  )
}
