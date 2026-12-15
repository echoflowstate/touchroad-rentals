/**
 * What renters say: each review word for word with the name and the date, never
 * edited, trimmed or tidied, and no stars per review. Long ones are clamped on
 * screen only (the whole text is always in the page) until "Read all". Reviews
 * the owner hid are not shown. Each car's average and count come from the data.
 * Owner: SHOP.
 */
import { useId, useState } from 'react'
import { FLEET, getCar, type Car } from '../data/fleet'
import { REVIEWS, reviewDateLabel, type Review } from '../data/reviews'
import type { CarId } from '../shared/types'
import { siteConfig } from '../site.config'
import { useLive } from '../state/live'
import { Button } from '../system/Button'
import { GuideSign } from '../system/signs'
import { ratingCount } from './words'

/** Long enough to clamp on screen. */
const LONG = 200
const FIRST_SHOWN = 6

/** The reviews to show: not hidden by the owner, newest first, optionally one car's. */
export function visibleReviews(hidden: readonly string[], carId?: CarId): Review[] {
  return REVIEWS.filter((r) => hidden.indexOf(r.id) === -1 && (!carId || r.carId === carId)).sort((a, b) =>
    a.date < b.date ? 1 : a.date > b.date ? -1 : 0,
  )
}

export function ReviewCard({ review, showCar = false }: { review: Review; showCar?: boolean }) {
  const [open, setOpen] = useState(false)
  const textId = useId()
  const long = review.text.length > LONG
  const car = showCar ? getCar(review.carId) : undefined
  return (
    <li
      className="flex break-inside-avoid flex-col rounded-[1rem] bg-sand-50 p-5 ring-1 ring-sand-300 md:p-6"
      data-review={review.id}
      data-reveal="rise"
    >
      <figure className="flex flex-1 flex-col">
        <blockquote id={textId} className={`t-body whitespace-pre-line text-asphalt ${long && !open ? 'clamp-5' : ''}`}>
          {review.text}
        </blockquote>
        {long ? (
          <button
            type="button"
            aria-expanded={open}
            aria-controls={textId}
            onClick={() => setOpen((o) => !o)}
            className="link mt-2 self-start py-1 text-[0.9375rem] font-semibold"
          >
            {open ? 'Show less' : 'Read all'}
          </button>
        ) : null}
        <figcaption className="mt-4 flex flex-wrap items-baseline gap-x-2 gap-y-0.5 border-t border-sand-300 pt-3 text-[0.875rem]">
          <span className="font-display font-extrabold text-asphalt">{review.name}</span>
          <span className="text-sand-ink">{reviewDateLabel(review.date)}</span>
          {car ? <span className="w-full text-sand-ink">{car.title}</span> : null}
        </figcaption>
      </figure>
    </li>
  )
}

function ReviewList({ reviews, showCar }: { reviews: readonly Review[]; showCar: boolean }) {
  const [all, setAll] = useState(false)
  const shown = all ? reviews : reviews.slice(0, FIRST_SHOWN)
  return (
    <>
      <ul className="mt-6 grid gap-4 md:grid-cols-2 md:gap-5 xl:grid-cols-3">
        {shown.map((r) => (
          <ReviewCard key={r.id} review={r} showCar={showCar} />
        ))}
      </ul>
      {reviews.length > FIRST_SHOWN ? (
        <Button variant="secondary" size="md" className="mt-6" aria-expanded={all} onClick={() => setAll((a) => !a)}>
          {all ? 'Show fewer reviews' : `Show all ${reviews.length} reviews`}
        </Button>
      ) : null}
    </>
  )
}

/** A car's average with one star glyph, and its count. */
export function RatingLine({ car, className = '' }: { car: Car; className?: string }) {
  return (
    <p className={`flex items-baseline gap-1.5 ${className}`}>
      <span aria-hidden="true">★</span>
      <span className="font-display font-extrabold tabular-nums">{car.rating.average.toFixed(2)}</span>
      <span className="opacity-90">{ratingCount(car)}</span>
    </p>
  )
}

/** Home: every car's reviews, filterable by car. */
export function ReviewsSection() {
  const { state } = useLive()
  const [carId, setCarId] = useState<CarId | null>(null)
  const reviews = visibleReviews(state.hiddenReviews, carId ?? undefined)
  const car = carId ? getCar(carId) : undefined
  return (
    <section aria-labelledby="reviews-title" className="band bg-sand text-asphalt">
      <div className="wrap">
        <GuideSign id="reviews-title" as="h2" title={siteConfig.copy.reviewsHeading} size="md" />
        <div className="snap-strip -mx-5 mt-7 flex gap-2.5 overflow-x-auto px-5 pb-1 sm:-mx-7 sm:px-7 md:mx-0 md:flex-wrap md:overflow-visible md:px-0 md:pb-0" role="group" aria-label="Reviews of">
          <FilterChip pressed={carId === null} onClick={() => setCarId(null)}>
            All cars
          </FilterChip>
          {FLEET.map((c) => (
            <FilterChip key={c.id} pressed={carId === c.id} onClick={() => setCarId(c.id)}>
              <span>{c.title}</span>
              <span className="ml-2 font-sans text-[0.8125rem] font-semibold opacity-80">
                <span aria-hidden="true">★ </span>
                {c.rating.average.toFixed(2)}
              </span>
            </FilterChip>
          ))}
        </div>
        {car ? (
          <div className="mt-6 flex flex-wrap items-baseline gap-x-4" aria-live="polite">
            <h3 className="t-h3">{car.title}</h3>
            <RatingLine car={car} className="text-[1.0625rem]" />
          </div>
        ) : (
          <p className="sr-only" aria-live="polite">
            All cars
          </p>
        )}
        <ReviewList key={carId ?? 'all'} reviews={reviews} showCar={carId === null} />
      </div>
    </section>
  )
}

/** Car page: this car's reviews and its average. */
export function CarReviews({ car }: { car: Car }) {
  const { state } = useLive()
  const reviews = visibleReviews(state.hiddenReviews, car.id)
  return (
    <section aria-labelledby="car-reviews-title" className="band bg-sand text-asphalt">
      <div className="wrap">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <GuideSign id="car-reviews-title" as="h2" title={siteConfig.copy.reviewsHeading} size="md" />
          <RatingLine car={car} className="text-[1.125rem]" />
        </div>
        {reviews.length > 0 ? <ReviewList reviews={reviews} showCar={false} /> : null}
      </div>
    </section>
  )
}

function FilterChip({ pressed, onClick, children }: { pressed: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      aria-pressed={pressed}
      onClick={onClick}
      className={`inline-flex min-h-[44px] shrink-0 items-center whitespace-nowrap rounded-full px-4 py-2 text-left font-display text-[0.9375rem] font-bold leading-tight transition-colors duration-150 ease-metal ${
        pressed ? 'bg-asphalt text-line' : 'bg-sand-50 text-asphalt ring-1 ring-inset ring-sand-300 hover:bg-sand-200'
      }`}
    >
      {children}
    </button>
  )
}
