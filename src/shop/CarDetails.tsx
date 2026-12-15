/**
 * The car's facts (fact plates), features, add-ons with prices (refuel with its
 * detail line), and the rules of the road as written, set as white plates on
 * asphalt. All from src/data/fleet.ts.
 * Owner: SHOP.
 */
import { addOnPriceCents, getAddOn, ROAD_RULES, type Car } from '../data/fleet'
import { money } from '../shared/format'
import { siteConfig } from '../site.config'
import { Icon } from '../system/icons'
import { FactPlate, GuideSign } from '../system/signs'

export function CarFacts({ car }: { car: Car }) {
  return (
    <div className="grid gap-12 lg:grid-cols-2 lg:gap-16">
      <section aria-labelledby="facts-title" data-reveal="rise">
        <h2 id="facts-title" className="t-h3">
          Facts
        </h2>
        <p className="t-lede mt-3 text-sand-ink">{car.line}</p>
        <ul className="mt-5 flex flex-wrap gap-2.5" aria-label="Facts">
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
        <dl className="mt-5 grid max-w-md grid-cols-2 gap-x-6 gap-y-2 text-[0.9375rem]">
          <dt className="text-sand-ink">Class</dt>
          <dd className="font-semibold">{car.carClass}</dd>
          <dt className="text-sand-ink">Transmission</dt>
          <dd className="font-semibold">{car.transmission}</dd>
          <dt className="text-sand-ink">Fuel</dt>
          <dd className="font-semibold">{car.fuel}</dd>
        </dl>
      </section>

      <section aria-labelledby="features-title" className="lg:row-span-2" data-reveal="rise">
        <h2 id="features-title" className="t-h3">
          Features
        </h2>
        <ul className="mt-5 grid gap-x-6 gap-y-2.5 sm:grid-cols-2">
          {car.features.map((f) => (
            <li key={f} className="flex items-start gap-2.5 text-[0.9375rem] leading-snug">
              <Icon name="check" size={18} className="mt-[1px] text-sign-green" strokeWidth={2.25} />
              {f}
            </li>
          ))}
        </ul>
      </section>

      <section aria-labelledby="addons-title" data-reveal="rise">
        <h2 id="addons-title" className="t-h3">
          Add-ons
        </h2>
        <ul className="mt-5 divide-y divide-sand-300 rounded-[1rem] bg-white ring-1 ring-sand-300">
          {car.addOns.map((id) => {
            const addOn = getAddOn(id)
            const price = addOnPriceCents(car, id)
            if (!addOn || price === null) return null
            return (
              <li key={id} className="flex items-baseline justify-between gap-4 px-4 py-3 text-[0.9375rem]">
                <span>
                  {addOn.name}
                  {addOn.detail ? <span className="block text-[0.8125rem] text-sand-ink">{addOn.detail}</span> : null}
                </span>
                <span className="font-display font-extrabold tabular-nums">{money(price)}</span>
              </li>
            )
          })}
        </ul>
        <p className="mt-2 text-[0.8125rem] text-sand-ink">{siteConfig.copy.addOnsNote}</p>
      </section>
    </div>
  )
}

export function RoadRules() {
  return (
    <section aria-labelledby="rules-title" className="band bg-asphalt">
      <div className="wrap">
        <GuideSign id="rules-title" as="h2" title="Rules of the road" size="md" />
        <ul className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4 md:mt-10">
          {ROAD_RULES.map((rule) => (
            <li key={rule.title} className="plate plate-white flex flex-col px-5 pb-5 pt-5 text-left [--bw:2.5px] [--inset:5px] [--r:0.7rem]">
              <p className="font-display text-[1.125rem] font-extrabold uppercase leading-tight tracking-[0.03em]">{rule.title}</p>
              {rule.body ? <p className="mt-2 font-sans text-[0.9375rem] leading-snug text-sand-ink">{rule.body}</p> : null}
            </li>
          ))}
        </ul>
      </div>
    </section>
  )
}
