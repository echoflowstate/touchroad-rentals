/**
 * Small building blocks the request sheet and Trips share: the car thumb,
 * call and text links, the lane-marker step line, step headings, and Enter to
 * move on. Buttons are SYSTEM's (src/system/Button.tsx).
 * Owner: BOOKING.
 */
import type { KeyboardEvent, ReactNode, RefObject } from 'react'
import { getCar } from '../data/fleet'
import { CAR_MEDIA } from '../media/manifest'
import { smsHref, telHref } from '../shared/messages'
import { siteConfig } from '../site.config'
import { ExternalButton } from '../system/Button'
import type { CarId } from '../shared/types'

type Tone = 'light' | 'dark'

/** The car's real photo, or a calm panel with its name in type. */
export function CarThumb({ carId, className = '' }: { carId: CarId; className?: string }) {
  const car = getCar(carId)
  const photo = CAR_MEDIA[carId]?.[0]
  const title = car?.title ?? carId
  if (!photo) {
    return (
      <div
        className={`flex aspect-[5/3] items-end overflow-hidden rounded-plate bg-asphalt-800 p-2 ${className}`}
        role="img"
        aria-label={title}
      >
        <span className="font-display text-[11px] font-bold leading-tight tracking-plate text-line-dim" aria-hidden="true">
          {car ? `${car.year} ${car.make}` : title}
          <br />
          {car?.model}
        </span>
      </div>
    )
  }
  const { thumb } = photo
  return (
    <picture className={`block overflow-hidden rounded-plate ${className}`} style={{ backgroundColor: photo.tone }}>
      <source type="image/avif" srcSet={thumb.avif} sizes="128px" />
      <source type="image/webp" srcSet={thumb.webp} sizes="128px" />
      <img
        src={thumb.src}
        width={thumb.width}
        height={thumb.height}
        alt={photo.alt}
        loading="lazy"
        decoding="async"
        className="block aspect-[5/3] h-auto w-full object-cover"
      />
    </picture>
  )
}

/** Call and text links for both phones, in order. */
export function ContactLinks({ tone = 'light', body, className = '' }: { tone?: Tone; body?: string; className?: string }) {
  return (
    <ul className={`divide-y ${tone === 'light' ? 'divide-sand-300' : 'divide-asphalt-600'} ${className}`}>
      {siteConfig.phones.map((phone) => (
        <li key={phone.e164} className="flex flex-wrap items-center gap-x-3 gap-y-2 py-2.5 first:pt-0 last:pb-0">
          <span className="min-w-0 flex-1 basis-36 font-display text-[18px] font-bold tabular-nums" aria-hidden="true">
            {phone.display}
          </span>
          <span className="flex gap-2">
            <ExternalButton href={telHref(phone.e164)} variant="secondary" tone={tone} size="sm" icon="phone">
              Call<span className="sr-only"> {phone.display}</span>
            </ExternalButton>
            <ExternalButton href={smsHref(phone.e164, body)} variant="secondary" tone={tone} size="sm" icon="message">
              Text<span className="sr-only"> {phone.display}</span>
            </ExternalButton>
          </span>
        </li>
      ))}
    </ul>
  )
}

/** Small label set like sign lettering. */
export function Label({ children, className = '' }: { children: ReactNode; className?: string }) {
  return <span className={`font-display text-[11px] font-bold uppercase tracking-plate ${className}`}>{children}</span>
}

export interface LaneStep {
  id: string
  n: number
  label: string
}

/**
 * The step marker: three lane markers on a strip of asphalt. Done markers are
 * solid paint, the current one is lit, the ones ahead are dashed.
 */
export function LaneMarkers({ steps, current }: { steps: readonly LaneStep[]; current: number }) {
  return (
    <ol className="grid grid-cols-3 gap-1.5 rounded-plate bg-asphalt p-2 pb-2.5" aria-label="Request steps">
      {steps.map((step, i) => {
        const state = i < current ? 'done' : i === current ? 'current' : 'ahead'
        return (
          <li
            key={step.id}
            aria-current={state === 'current' ? 'step' : undefined}
            className="flex flex-col gap-1.5 px-1"
          >
            <span className="flex items-center gap-2">
              <span
                className={`grid h-6 min-w-6 place-items-center rounded-[5px] px-1 font-display text-[13px] font-black tabular-nums transition-colors duration-200 ease-metal ${
                  state === 'current'
                    ? 'bg-line text-asphalt shadow-[0_0_14px_rgba(244,244,240,0.35)]'
                    : state === 'done'
                      ? 'bg-silver text-asphalt'
                      : 'border border-asphalt-500 text-silver-deep'
                }`}
                aria-hidden="true"
              >
                {step.n}
              </span>
              <span
                className={`font-display text-[13px] font-bold tracking-sign ${
                  state === 'ahead' ? 'text-silver-deep' : 'text-line'
                }`}
              >
                <span className="sr-only">Step {step.n}: </span>
                {step.label}
                {state === 'done' ? <span className="sr-only"> (done)</span> : null}
              </span>
            </span>
            <span
              aria-hidden="true"
              className={`block h-[3px] w-full rounded-full transition-colors duration-200 ease-metal ${
                state === 'current'
                  ? 'bg-sunset shadow-[0_0_10px_rgba(255,122,47,0.55)]'
                  : state === 'done'
                    ? 'bg-line-dim'
                    : 'bg-[repeating-linear-gradient(90deg,#6B6C68_0_10px,transparent_10px_18px)]'
              }`}
            />
          </li>
        )
      })}
    </ol>
  )
}

/** Each step's heading. It takes focus when the step changes. */
export function StepHeading({
  headingRef,
  children,
  tone = 'light',
}: {
  headingRef: RefObject<HTMLHeadingElement>
  children: ReactNode
  tone?: Tone
}) {
  return (
    <h3
      ref={headingRef}
      tabIndex={-1}
      className={`font-display text-[26px] font-extrabold leading-[1.1] tracking-tight outline-none md:text-[30px] ${
        tone === 'light' ? 'text-asphalt' : 'text-line'
      }`}
    >
      {children}
    </h3>
  )
}

/**
 * Enter on a field moves to the next field of the form (a radio group counts
 * once); Enter on the last field runs onLast. Text areas keep their Enter.
 */
export function moveOnEnter(event: KeyboardEvent<HTMLFormElement>, onLast: () => void): void {
  if (event.key !== 'Enter' || event.shiftKey || event.nativeEvent.isComposing) return
  const target = event.target
  if (!(target instanceof HTMLInputElement)) return
  event.preventDefault()
  const all = Array.from(event.currentTarget.querySelectorAll<HTMLInputElement | HTMLTextAreaElement>('input, textarea'))
  const stops: (HTMLInputElement | HTMLTextAreaElement)[] = []
  const seenGroups = new Set<string>()
  for (const el of all) {
    if (el.tabIndex === -1 || el.disabled || (el instanceof HTMLInputElement && el.type === 'hidden')) continue
    if (el instanceof HTMLInputElement && el.type === 'radio') {
      if (seenGroups.has(el.name)) continue
      seenGroups.add(el.name)
      const group = all.filter((r): r is HTMLInputElement => r instanceof HTMLInputElement && r.type === 'radio' && r.name === el.name)
      stops.push(group.find((r) => r.checked) ?? group[0])
      continue
    }
    stops.push(el)
  }
  const index = stops.findIndex((el) =>
    target.type === 'radio' ? el instanceof HTMLInputElement && el.type === 'radio' && el.name === target.name : el === target,
  )
  const next = index === -1 ? undefined : stops[index + 1]
  if (next) next.focus()
  else onLast()
}
