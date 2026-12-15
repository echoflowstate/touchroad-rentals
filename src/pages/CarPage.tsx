/**
 * One car: its real photos, the price calendar (every day priced, taken days
 * struck through, deal days marked), the price box with the exact total, then
 * facts, features, add-ons, the rules of the road and this car's reviews.
 * Request opens BOOKING's sheet. Prices come from quoteTrip only.
 * Owner: SHOP.
 */
import { useCallback, useMemo, useState, type CSSProperties } from 'react'
import { Link, useParams } from 'react-router-dom'
import { RequestSheet } from '../booking/RequestSheet'
import { getCar, type Car } from '../data/fleet'
import { addDays } from '../shared/dates'
import { carView, quoteTrip, RANGE_PROBLEM_TEXT } from '../shared/state'
import { useLive } from '../state/live'
import { useTrip } from '../state/trip'
import { Icon } from '../system/icons'
import { useReducedMotion } from '../system/motion'
import { GuideSign, PricePlate } from '../system/signs'
import { usePageTitle } from '../system/title'
import { BOOKING_WINDOW_DAYS } from '../shop/calendar'
import { CarFacts, RoadRules } from '../shop/CarDetails'
import { Gallery } from '../shop/Gallery'
import { PriceBox, RequestBar } from '../shop/PriceBox'
import { PriceCalendar, useDayInfo } from '../shop/PriceCalendar'
import { CarReviews, RatingLine } from '../shop/Reviews'
import { useRangePick } from '../shop/useRangePick'
import { scrollToId } from '../shop/words'
import '../shop/shop.css'

const CALENDAR_ID = 'calendar'

export default function CarPage() {
  const { id = '' } = useParams()
  const car = getCar(id)
  usePageTitle(car ? car.title : 'Car not found')
  if (!car) return <NoSuchCar />
  return <CarView key={car.id} car={car} />
}

function NoSuchCar() {
  return (
    <div className="dusk bg-asphalt">
      <div className="wrap flex min-h-[62vh] flex-col justify-center gap-8 py-16 md:min-h-[70vh] md:py-24">
        <h1 className="t-h1">There is no car at this address.</h1>
        <GuideSign to="/#cars" as="span" title="Back to the cars" arrow="left" size="md" />
      </div>
    </div>
  )
}

function CarView({ car }: { car: Car }) {
  const { state } = useLive()
  const trip = useTrip()
  const reduced = useReducedMotion()
  const [requesting, setRequesting] = useState(false)

  const settings = carView(state, car.id).state
  const today = state.today
  const maxDate = addDays(today, BOOKING_WINDOW_DAYS)
  const { taken, info, deals } = useDayInfo(state, car, today, maxDate)
  const pick = useRangePick({ today, maxDate, taken, start: trip.start, end: trip.end, setDates: trip.setDates })

  const check = useMemo(
    () => (trip.start && trip.end ? quoteTrip(state, car.id, trip.start, trip.end, trip.addOns) : null),
    [state, car.id, trip.start, trip.end, trip.addOns],
  )

  const toCalendar = useCallback(() => {
    scrollToId(CALENDAR_ID, reduced)
    const cell = document.querySelector<HTMLElement>(`#${CALENDAR_ID} [role="gridcell"][tabindex="0"]`)
    cell?.focus({ preventScroll: true })
  }, [reduced])

  const changeDates = useCallback(() => {
    setRequesting(false)
    window.setTimeout(toCalendar, 60)
  }, [toCalendar])

  return (
    <>
      <div className="dusk bg-asphalt pb-10 text-line md:pb-14 md:pt-6 lg:pt-10">
        <div className="md:wrap lg:grid lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)] lg:items-center lg:gap-12">
          <Gallery car={car} />
          <div className="wrap mt-6 md:mt-10 md:px-0 lg:mt-0">
            <Link to="/#cars" className="link inline-flex min-h-[44px] items-center gap-1.5 text-[0.9375rem] font-semibold">
              <Icon name="chevron-left" size={18} />
              All cars
            </Link>
            <div className="mt-3 flex flex-col gap-6 md:flex-row md:items-end md:justify-between lg:flex-col lg:items-start">
              <div className="min-w-0 max-w-2xl">
                <p className="enter t-label text-silver" style={enterAt(60)}>
                  {car.carClass}
                </p>
                <h1 className="enter t-h1 mt-2 lg:text-[3rem]" style={enterAt(130)}>
                  {car.title}
                </h1>
                <p className="enter t-lede mt-3 text-silver-light" style={enterAt(220)}>
                  {car.line}
                </p>
                <div className="enter" style={enterAt(300)}>
                  <RatingLine car={car} className="mt-4 text-line" />
                </div>
              </div>
              <PricePlate label="PER DAY" amount={settings.basePrice} size="md" className="shrink-0 self-start md:self-end lg:self-start" />
            </div>
            {settings.paused ? (
              <p className="mt-6 inline-block rounded-[0.8rem] bg-asphalt-800 px-4 py-3 font-semibold text-line ring-1 ring-asphalt-600">
                {RANGE_PROBLEM_TEXT.CAR_PAUSED}
              </p>
            ) : null}
          </div>
        </div>
      </div>

      <div className="band bg-sand text-asphalt">
        <div className="wrap grid gap-10 lg:grid-cols-[minmax(0,1fr)_22rem] lg:gap-12 xl:grid-cols-[minmax(0,1fr)_24rem]">
          <PriceCalendar id={CALENDAR_ID} today={today} maxDate={maxDate} pick={pick} info={info} hasDeals={deals.size > 0} />
          <div className="lg:sticky lg:top-24 lg:self-start">
            <PriceBox
              car={car}
              settings={settings}
              check={check}
              anchor={pick.anchor}
              onRequest={() => setRequesting(true)}
              onPickDates={toCalendar}
            />
          </div>
        </div>
      </div>

      <div className="band border-t border-sand-300 bg-sand-50 text-asphalt">
        <div className="wrap">
          <CarFacts car={car} />
        </div>
      </div>

      <RoadRules />
      <CarReviews car={car} />

      <div aria-hidden="true" className="h-24 bg-sand md:hidden" />
      <RequestBar settings={settings} check={check} onRequest={() => setRequesting(true)} onPickDates={toCalendar} />
      <RequestSheet carId={car.id} open={requesting} onClose={() => setRequesting(false)} onChangeDates={changeDates} />
    </>
  )
}

/** An entrance delay for the .enter classes (index.css): the title block rises in after the photo. */
function enterAt(ms: number): CSSProperties {
  return { '--d': `${ms}ms` } as CSSProperties
}
