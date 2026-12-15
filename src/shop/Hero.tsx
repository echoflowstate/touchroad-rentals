/**
 * The hero, on the road at dusk: the headline, the price promise, the hero line,
 * the trip sign (pick-up, dates, Show cars) and the five cars as small real
 * photos with their price on a tiny plate. On desktop it sits left and the road
 * breathes on the right.
 *
 * Phones: the windshield, three bands. SKY: the headline and the price promise.
 * ROAD: a clear band, nothing over it, the flexible part (svh, shop.css): the
 * stage puts the horizon a quarter of the way down it and the light rests in
 * it. DASH: the trip sign, compact, in the thumb zone; the cars; the hero line.
 * scripts/hero-check.mjs measures all of it.
 * Owner: SHOP.
 */
import { Fragment, useCallback, useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from 'react'
import { Link } from 'react-router-dom'
import { money } from '../shared/format'
import { siteConfig, type SpotId } from '../site.config'
import { useLive } from '../state/live'
import { useTrip } from '../state/trip'
import { Button } from '../system/Button'
import { Icon } from '../system/icons'
import { useReducedMotion } from '../system/motion'
import { GuideSign } from '../system/signs'
import { AREA_REST } from '../world/beam'
import { RoadStage, type RoadBand } from '../world/RoadStage'
import { DatesPicker, rangeSummary } from './DatesPicker'
import { fleetRows, offeredCars, type FleetRow } from './fleet'
import { CarFrame } from './Photo'
import { heroLine, scrollToId } from './words'

/**
 * The entrance, ms after the hero mounts ([delay, duration]): the headline is in
 * by 500, the trip sign by 900, the cars by 1200, with room for the first frame
 * (which lands up to about 80 ms after mount). Every entrance starts hidden
 * (fill backwards) and plays once.
 */
const WORDS_AT = 0
const WORD_STEP = 20
const WORD_MS = 270
const PROMISE: Entrance = [170, 540]
const LINE: Entrance = [280, 600]
const SIGN: Entrance = [140, 620]
const CARS_AT = 320
const CAR_STEP = 55
const CAR_MS = 520
/** The lights come on only if the hero mounts this soon after the page began. */
const IGNITE_WINDOW_MS = 2500
/** The phone's top bars above the hero: the header, and the preview ribbon while it shows (shop.css). */
const ABOVE = { '--hero-above': siteConfig.preview ? 'calc(var(--header-h) + 28px)' : 'var(--header-h)' } as CSSProperties

type Entrance = readonly [number, number]

export function Hero() {
  const { state } = useLive()
  const count = offeredCars(state).length
  // The lights come on once, as the page opens; coming back to the road later, they are already on.
  const [ignite] = useState(() => typeof performance !== 'undefined' && performance.now() < IGNITE_WINDOW_MS)
  const words = siteConfig.copy.headline.split(' ')
  const section = useRef<HTMLElement>(null)
  const [road, setRoad] = useState<HTMLDivElement | null>(null)

  // The entrance is timed from here (scripts/hero-check.mjs reads the mark).
  useLayoutEffect(() => {
    performance.mark?.('hero:mount')
  }, [])

  // The ROAD band as the stage measured it: the scrim and the lights aim at it (shop.css).
  const onBand = useCallback((b: RoadBand | null) => {
    const style = section.current?.style
    if (!style) return
    if (!b) {
      for (const name of ['--road-top', '--road-bottom', '--road-light']) style.removeProperty(name)
      return
    }
    style.setProperty('--road-top', `${b.top.toFixed(1)}px`)
    style.setProperty('--road-bottom', `${b.bottom.toFixed(1)}px`)
    style.setProperty('--road-light', `${(b.top + b.height * AREA_REST.y).toFixed(1)}px`)
  }, [])

  return (
    <section ref={section} aria-labelledby="hero-title" className="relative isolate overflow-hidden bg-asphalt" style={ABOVE}>
      <RoadStage className="-z-20" band={road} onBand={onBand} sweep={ignite} />
      <div aria-hidden="true" className="hero-scrim pointer-events-none absolute inset-0 -z-10" />
      {ignite ? (
        <div aria-hidden="true" className="pointer-events-none absolute inset-0 -z-10">
          <div className="ignite ignite-pool" />
          <div className="ignite ignite-night" />
        </div>
      ) : null}
      <div className="wrap relative pb-6 pt-3 md:pb-20 md:pt-16 lg:pb-20 lg:pt-14">
        {/* Phones: a column (the hero line goes last, under the cars). From md up: blocks, as they always were. */}
        <div className="flex max-w-[35rem] flex-col md:block lg:max-w-[38rem]">
          <div className="hero-top flex flex-col md:block">
            <h1
              id="hero-title"
              className="hero-title t-display text-line lg:w-[48rem] lg:max-w-[calc(100vw-5rem)] lg:text-[4.75rem]"
            >
              {words.map((word, i) => (
                <Fragment key={i}>
                  <span className="enter-word" style={entrance([WORDS_AT + i * WORD_STEP, WORD_MS])}>
                    {word}
                  </span>
                  {i < words.length - 1 ? ' ' : null}
                </Fragment>
              ))}
            </h1>
            <p
              className="hero-promise enter-fade silver-lit mb-2.5 mt-2.5 font-display text-[1.15rem] font-bold leading-snug md:mb-0 md:mt-4 md:text-[1.6rem]"
              style={entrance(PROMISE)}
            >
              {siteConfig.copy.pricePromise}
            </p>
            <div ref={setRoad} data-hero-road="" aria-hidden="true" className="hero-road md:hidden" />
          </div>
          <p
            className="hero-line enter order-last mt-3 max-w-[33rem] text-[0.875rem] leading-snug text-silver md:mt-3 md:text-[1.0625rem] md:leading-normal"
            style={entrance(LINE)}
          >
            {heroLine(count)}
          </p>
          <TripSign className="enter-sign mt-2 md:mt-8" style={entrance(SIGN)} />
          <HeroCars className="mt-3 md:mt-6" enterFrom={CARS_AT} />
        </div>
      </div>
    </section>
  )
}

/** An entrance for the .enter classes (index.css): its delay and its duration. */
function entrance([at, ms]: Entrance): CSSProperties {
  return { '--d': `${Math.round(at)}ms`, animationDuration: `${Math.round(ms)}ms` } as CSSProperties
}

/** The trip sign: Pick-up (segmented), Dates (opens the range calendar), Show cars. */
export function TripSign({ className = '', style }: { className?: string; style?: CSSProperties }) {
  const trip = useTrip()
  const reduced = useReducedMotion()
  const [open, setOpen] = useState(false)
  const [thenShow, setThenShow] = useState(false)
  const field = useRef<HTMLButtonElement>(null)
  const summary = rangeSummary(trip.start, trip.end, true)

  const showCars = () => window.setTimeout(() => scrollToId('cars', reduced), 60)

  return (
    <GuideSign as="h2" title="Pick your dates" size="md" wide className={`trip-sign ${className}`} style={style}>
      {/* Phones: compact (Pick-up inline, the Dates label for screen readers only, 8 px gaps). */}
      <div className="mt-2 grid gap-2 md:mt-5 md:gap-4">
        <fieldset className="min-w-0">
          <legend className="t-label mb-1.5 text-white max-md:float-left max-md:mb-0 max-md:mr-3 max-md:flex max-md:h-11 max-md:items-center">
            Pick-up
          </legend>
          <div className="grid grid-cols-2 gap-1.5 rounded-[0.7rem] bg-sign-greenDeep p-1 max-md:gap-0 max-md:p-0">
            {siteConfig.spots.map((spot) => (
              <label key={spot.id} className="relative block cursor-pointer max-md:p-[3px]">
                <input
                  type="radio"
                  name="trip-spot"
                  value={spot.id}
                  checked={trip.spot === spot.id}
                  onChange={() => trip.setSpot(spot.id as SpotId)}
                  className="peer sr-only"
                />
                <span className="flex min-h-[44px] items-center justify-center rounded-[0.5rem] px-2 text-center font-display text-[0.9375rem] font-bold leading-tight text-white max-md:min-h-[38px] max-md:px-1.5 max-md:text-[0.875rem] transition-colors duration-150 ease-metal peer-checked:bg-white peer-checked:text-sign-green peer-focus-visible:outline peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-white">
                  {spot.short}
                </span>
              </label>
            ))}
          </div>
        </fieldset>

        <div className="min-w-0">
          <span id="trip-dates-label" className="t-label mb-1.5 block text-white max-md:sr-only">
            Dates
          </span>
          <button
            ref={field}
            type="button"
            aria-haspopup="dialog"
            aria-expanded={open}
            aria-labelledby="trip-dates-label trip-dates-value"
            onClick={() => {
              setThenShow(false)
              setOpen((o) => !o)
            }}
            className="flex min-h-[48px] w-full items-center justify-between gap-3 rounded-[0.6rem] bg-white px-4 text-left text-asphalt shadow-[inset_0_0_0_2px_#0B0B0C,inset_0_0_0_4px_#fff] transition-colors duration-150 ease-metal hover:bg-sand-50 focus-visible:outline-white"
          >
            <span
              id="trip-dates-value"
              className={`truncate font-display text-[1.0625rem] font-bold tabular-nums ${summary ? '' : 'text-sand-ink'}`}
            >
              {summary ?? 'Add your dates'}
            </span>
            <Icon name="chevron-down" />
          </button>
        </div>

        <Button
          variant="primary"
          size="lg"
          full
          iconEnd="arrow-down"
          className="max-md:min-h-[52px] max-md:py-3"
          onClick={() => {
            if (trip.hasDates) {
              showCars()
              return
            }
            setThenShow(true)
            setOpen(true)
          }}
        >
          Show cars
        </Button>
      </div>
      <DatesPicker
        open={open}
        onClose={() => setOpen(false)}
        anchorRef={field}
        onDone={() => {
          if (thenShow) showCars()
          setThenShow(false)
        }}
      />
    </GuideSign>
  )
}

/** The five cars, small: a real photo and a tiny plate with the day price or the trip total. */
export function HeroCars({ className = '', enterFrom }: { className?: string; enterFrom?: number }) {
  const { state } = useLive()
  const trip = useTrip()
  const dates = useMemo(
    () => (trip.start && trip.end ? { start: trip.start, end: trip.end, addOns: trip.addOns } : null),
    [trip.start, trip.end, trip.addOns],
  )
  const rows = useMemo(() => fleetRows(state, dates), [state, dates])
  return (
    <ul className={`grid grid-cols-5 gap-2 md:gap-3 ${className}`} aria-label={dates ? 'Cars, total for your dates' : 'Cars, price per day'}>
      {rows.map((row, i) => (
        <HeroCar
          key={row.car.id}
          row={row}
          withDates={!!dates}
          enterAt={enterFrom === undefined ? undefined : enterFrom + i * CAR_STEP}
        />
      ))}
    </ul>
  )
}

function HeroCar({ row, withDates, enterAt }: { row: FleetRow; withDates: boolean; enterAt?: number }) {
  const { car, available } = row
  const price = money(row.amount)
  const taken = row.check?.problem === 'DATES_TAKEN'
  const total = withDates && available
  const label = taken
    ? `${car.title}, taken on your dates`
    : total
      ? `${car.title}, ${price} total for your dates`
      : `${car.title}, ${price} a day`
  return (
    <li
      className={`min-w-0 ${enterAt === undefined ? '' : 'enter'}`}
      style={enterAt === undefined ? undefined : entrance([enterAt, CAR_MS])}
    >
      <Link to={`/car/${car.id}`} aria-label={label} className="group block rounded-[0.55rem] outline-offset-2">
        <CarFrame
          carId={car.id}
          title={car.title}
          kind="thumb"
          sizes="(min-width: 768px) 110px, 19vw"
          eager
          alt=""
          className={`rounded-[0.5rem] ring-1 ring-white/15 transition-transform duration-200 ease-metal group-hover:-translate-y-0.5 ${
            taken ? 'opacity-55' : ''
          }`}
        />
        <span
          className={`plate plate-white mx-auto -mt-2.5 flex w-[90%] flex-col items-center px-0.5 pb-[3px] pt-[4px] leading-none [--bw:1.25px] [--inset:2px] [--r:0.35rem] ${
            taken ? 'opacity-80' : ''
          }`}
          aria-hidden="true"
        >
          {!taken ? (
            <>
              <PlatePrice text={price} />
              <span className="mt-[1px] text-[0.5625rem] font-bold uppercase tracking-[0.06em] text-sand-ink">
                {total ? 'total' : 'day'}
              </span>
            </>
          ) : (
            <span className="py-[3px] font-display text-[0.6875rem] font-black uppercase tracking-[0.04em]">Taken</span>
          )}
        </span>
      </Link>
    </li>
  )
}

/** A tiny plate's price: whole dollars, with any cents set small and raised. */
function PlatePrice({ text }: { text: string }) {
  const [whole, cents] = text.split('.')
  return (
    <span className="whitespace-nowrap font-display text-[0.8125rem] font-black tabular-nums md:text-[0.95rem]">
      {whole}
      {cents ? <span className="align-[0.35em] text-[0.6em]">.{cents}</span> : null}
    </span>
  )
}
