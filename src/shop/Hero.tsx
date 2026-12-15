/**
 * The hero, on the road at dusk: the headline, the price promise, the hero line,
 * the trip sign (pick-up, dates, Show cars) and the five cars as small real
 * photos with their price on a tiny plate. Everything fits the first phone
 * screen; on desktop it sits left and the road breathes on the right.
 * Owner: SHOP.
 */
import { Fragment, useMemo, useRef, useState, type CSSProperties } from 'react'
import { Link } from 'react-router-dom'
import { money } from '../shared/format'
import { siteConfig, type SpotId } from '../site.config'
import { useLive } from '../state/live'
import { useTrip } from '../state/trip'
import { Button } from '../system/Button'
import { Icon } from '../system/icons'
import { useReducedMotion } from '../system/motion'
import { GuideSign } from '../system/signs'
import { RoadStage } from '../world/RoadStage'
import { DatesPicker, rangeSummary } from './DatesPicker'
import { fleetRows, offeredCars, type FleetRow } from './fleet'
import { CarFrame } from './Photo'
import { heroLine, scrollToId } from './words'

/** The entrance, in ms after the hero mounts: the words wait a moment for the lights. */
const WORDS_AT = 260
const WORD_STEP = 65
/** The lights come on only if the hero mounts this soon after the page began. */
const IGNITE_WINDOW_MS = 2500

export function Hero() {
  const { state } = useLive()
  const count = offeredCars(state).length
  // The lights come on once, as the page opens; coming back to the road later, they are already on.
  const [ignite] = useState(() => typeof performance !== 'undefined' && performance.now() < IGNITE_WINDOW_MS)
  const words = siteConfig.copy.headline.split(' ')
  const after = WORDS_AT + words.length * WORD_STEP
  return (
    <section aria-labelledby="hero-title" className="relative isolate overflow-hidden bg-asphalt">
      <RoadStage className="-z-20" />
      <div aria-hidden="true" className="hero-scrim pointer-events-none absolute inset-0 -z-10" />
      {ignite ? (
        <div aria-hidden="true" className="pointer-events-none absolute inset-0 -z-10">
          <div className="ignite ignite-pool" />
          <div className="ignite ignite-night" />
        </div>
      ) : null}
      <div className="wrap relative pb-7 pt-5 md:pb-20 md:pt-16 lg:pb-20 lg:pt-14">
        <div className="max-w-[35rem] lg:max-w-[38rem]">
          <h1 id="hero-title" className="t-display text-line lg:w-[48rem] lg:max-w-[calc(100vw-5rem)] lg:text-[4.75rem]">
            {words.map((word, i) => (
              <Fragment key={i}>
                <span className="enter-word" style={delay(WORDS_AT + i * WORD_STEP)}>
                  {word}
                </span>
                {i < words.length - 1 ? ' ' : null}
              </Fragment>
            ))}
          </h1>
          <p
            className="enter-fade silver-lit mt-2.5 font-display text-[1.15rem] font-bold leading-snug md:mt-4 md:text-[1.6rem]"
            style={delay(after + 60)}
          >
            {siteConfig.copy.pricePromise}
          </p>
          <p
            className="enter mt-2 max-w-[33rem] text-[0.875rem] leading-snug text-silver md:mt-3 md:text-[1.0625rem] md:leading-normal"
            style={delay(after + 160)}
          >
            {heroLine(count)}
          </p>
          <TripSign className="enter-sign mt-4 md:mt-8" style={delay(after + 260)} />
          <HeroCars className="mt-3.5 md:mt-6" enterFrom={after + 420} />
        </div>
      </div>
    </section>
  )
}

/** An entrance delay for the .enter classes (index.css). */
function delay(ms: number): CSSProperties {
  return { '--d': `${Math.round(ms)}ms` } as CSSProperties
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
      <div className="mt-3.5 grid gap-3 md:mt-5 md:gap-4">
        <fieldset className="min-w-0">
          <legend className="t-label mb-1.5 text-white">Pick-up</legend>
          <div className="grid grid-cols-2 gap-1.5 rounded-[0.7rem] bg-sign-greenDeep p-1">
            {siteConfig.spots.map((spot) => (
              <label key={spot.id} className="relative block cursor-pointer">
                <input
                  type="radio"
                  name="trip-spot"
                  value={spot.id}
                  checked={trip.spot === spot.id}
                  onChange={() => trip.setSpot(spot.id as SpotId)}
                  className="peer sr-only"
                />
                <span className="flex min-h-[44px] items-center justify-center rounded-[0.5rem] px-2 text-center font-display text-[0.9375rem] font-bold leading-tight text-white transition-colors duration-150 ease-metal peer-checked:bg-white peer-checked:text-sign-green peer-focus-visible:outline peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-white">
                  {spot.short}
                </span>
              </label>
            ))}
          </div>
        </fieldset>

        <div className="min-w-0">
          <span id="trip-dates-label" className="t-label mb-1.5 block text-white">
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
          enterAt={enterFrom === undefined ? undefined : enterFrom + i * 70}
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
      style={enterAt === undefined ? undefined : delay(enterAt)}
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
