/**
 * One car in the fleet: its real lead photo (5:3), title, class, fact plates,
 * the one line, and its price on a white plate: the day price, or the total for
 * the chosen dates with the old total crossed out and the discount named and
 * explained. A DEAL diamond only on a real deal. A car taken on the dates says
 * so plainly. The whole card goes to the car page; on desktop it leans toward
 * the pointer (at most 4 degrees, flat at rest), a sheen follows the pointer
 * and the photo eases closer. It rises into place the first time it is seen.
 * Owner: SHOP.
 */
import { useRef, type PointerEvent } from 'react'
import { Link } from 'react-router-dom'
import { RANGE_PROBLEM_TEXT } from '../shared/state'
import { DealDiamond, FactPlate, PricePlate } from '../system/signs'
import { FINE_POINTER, useMediaQuery, useReducedMotion } from '../system/motion'
import type { FleetRow } from './fleet'
import { CarFrame, PHONE_CARD_MAX } from './Photo'
import { totalFoot } from './quoteView'
import { ratingText } from './words'

const MAX_LEAN = 4

export function FleetCard({ row }: { row: FleetRow }) {
  const { car, check, available, deal } = row
  const q = available && check ? check.quote : null
  const discount = q ? q.discount : null
  const fine = useMediaQuery(FINE_POINTER)
  const reduced = useReducedMotion()
  const lean = fine && !reduced
  const card = useRef<HTMLLIElement>(null)

  const onMove = (e: PointerEvent<HTMLLIElement>) => {
    const el = card.current
    if (!lean || !el || e.pointerType !== 'mouse') return
    const r = el.getBoundingClientRect()
    const dx = Math.max(-1, Math.min(1, (e.clientX - r.left) / (r.width / 2) - 1))
    const dy = Math.max(-1, Math.min(1, (e.clientY - r.top) / (r.height / 2) - 1))
    el.style.transform = `perspective(1100px) rotateX(${(-dy * MAX_LEAN).toFixed(2)}deg) rotateY(${(dx * MAX_LEAN).toFixed(2)}deg) translateY(-4px)`
    // The sheen sits at the pointer, a little above it, like light on a lacquered panel.
    el.style.setProperty('--mx', `${(((dx + 1) / 2) * 100).toFixed(1)}%`)
    el.style.setProperty('--my', `${(((dy + 1) / 2) * 100 - 18).toFixed(1)}%`)
  }
  const onLeave = () => {
    if (card.current) card.current.style.transform = ''
  }

  const dealLabel = discount?.kind === 'gap' ? discount.name : 'Deal'

  return (
    <li
      ref={card}
      onPointerMove={onMove}
      onPointerLeave={onLeave}
      className={`group relative flex flex-col overflow-hidden rounded-[1.1rem] bg-sand-50 text-asphalt shadow-plate ring-1 ring-sand-300 transition-[transform,box-shadow] duration-200 ease-metal will-change-auto has-[a:focus-visible]:ring-2 has-[a:focus-visible]:ring-blue ${
        lean ? 'hover:shadow-[0_24px_48px_-24px_rgba(11,11,12,0.5)]' : ''
      }`}
      data-car={car.id}
      data-available={available ? 'true' : 'false'}
      data-reveal="rise"
    >
      {lean ? <span aria-hidden="true" className="card-sheen" /> : null}
      <CarFrame
        carId={car.id}
        title={car.title}
        kind="card"
        sizes="(min-width: 1280px) 380px, (min-width: 768px) 46vw, 92vw"
        phoneMax={PHONE_CARD_MAX}
        alt=""
        imgClassName={`transition-[opacity,filter,transform] duration-200 ease-metal ${
          lean ? 'group-hover:scale-[1.045] group-hover:duration-700' : ''
        } ${available ? '' : 'opacity-60 grayscale-[35%]'}`}
      >
        {deal && q ? <DealDiamond size="sm" label={dealLabel} className="absolute left-3 top-3" /> : null}
        {!available && check?.problem ? (
          <span className="absolute inset-x-0 bottom-0 bg-black/75 px-4 py-2 font-display text-sm font-bold text-line">
            {RANGE_PROBLEM_TEXT[check.problem]}
          </span>
        ) : null}
      </CarFrame>

      <div className="flex flex-1 flex-col p-5 md:p-6">
        <div className="flex items-start justify-between gap-4">
          <div className="min-w-0 pt-1">
            <h3 className="t-h3 font-extrabold">
              <Link
                to={`/car/${car.id}`}
                className="outline-none after:absolute after:inset-0 after:z-[1] after:content-['']"
              >
                {car.title}
              </Link>
            </h3>
            <p className="t-label mt-1.5 text-sand-ink">
              {car.carClass}
              <span aria-hidden="true" className="mx-2 text-sand-300">
                |
              </span>
              <span aria-hidden="true" className="text-asphalt">
                ★{' '}
              </span>
              <span className="normal-case tracking-normal">{ratingText(car)}</span>
            </p>
          </div>
          {q ? (
            <PricePlate
              size="sm"
              label="TOTAL"
              amount={q.total}
              was={discount ? q.total + discount.amount : undefined}
              foot={totalFoot(q)}
              roll
              className="shrink-0"
            />
          ) : (
            <PricePlate size="sm" label="PER DAY" amount={row.settings.basePrice} roll className="shrink-0" />
          )}
        </div>

        <ul className="mt-4 flex flex-wrap gap-2" aria-label="Facts">
          <li>
            <FactPlate label="SEATS" value={car.seats} />
          </li>
          <li>
            <FactPlate label="BAGS" value={car.largeBags} />
          </li>
          <li>
            <FactPlate label="MPG" value={car.mpg} />
          </li>
        </ul>

        <p className="t-body mt-3 text-sand-ink">{car.line}</p>

        {discount ? (
          <p className="mt-3 border-t border-sand-300 pt-3 text-[0.9375rem] leading-snug" data-testid="discount">
            <strong className="font-display font-extrabold">{discount.name}.</strong> <span className="text-sand-ink">{discount.reason}</span>
          </p>
        ) : null}
      </div>
    </li>
  )
}
