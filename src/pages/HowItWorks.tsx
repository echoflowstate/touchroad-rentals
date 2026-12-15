/**
 * /how-it-works: the four steps, the price promise, how paying works, the
 * pick-up spots, and a sign back to the cars.
 * Owner: SYSTEM. Every fact from site.config, fleet and live state.
 */
import { FLEET } from '../data/fleet'
import { money } from '../shared/format'
import { fill, siteConfig } from '../site.config'
import { useLive } from '../state/live'
import { PageHead, PayingNote, PickupSpots, Steps } from '../system/sections'
import { FeePlate, GuideSign } from '../system/signs'
import { usePageTitle } from '../system/title'

export default function HowItWorks() {
  usePageTitle('How it works')
  const { state } = useLive()
  const { copy } = siteConfig

  const offered = FLEET.filter((car) => !state.cars[car.id].paused)
  const deposits = offered
    .map((car) => ({ car, dollars: state.cars[car.id].deposit as number }))
    .sort((a, b) => a.dollars - b.dollars)
  const amounts = deposits.map((d) => d.dollars).filter((d, i, all) => all.indexOf(d) === i)
  const depositSentence = amounts.length ? fill(copy.deposit, { amount: amounts.join(' or $') }) : null

  return (
    <>
      <PageHead
        title="How it works"
        sub={`${copy.steps.length} steps`}
        lede={fill(copy.hero, { count: offered.length })}
      />

      <section className="bg-asphalt pb-16 pt-12 md:pb-24 md:pt-16">
        <div className="wrap">
          <Steps tone="dark" />
        </div>
      </section>

      <section aria-labelledby="promise" className="band bg-sand text-asphalt">
        <div className="wrap grid items-start gap-10 md:grid-cols-12 md:gap-12">
          <div className="md:col-span-7">
            <h2 id="promise" className="t-h2">
              {copy.pricePromise}
            </h2>
            <p className="t-lede ink-2 mt-5 max-w-[36rem]">{copy.directLine}</p>
            <div className="mt-8 md:mt-10">
              <FeePlate size="lg" className="shadow-plate" />
            </div>
          </div>
          <div className="md:col-span-5 md:pt-3">
            <h3 className="t-h3 font-extrabold">{copy.whyTitle}</h3>
            <p className="t-body ink-2 mt-3">{copy.whyBody}</p>
          </div>
        </div>
      </section>

      <section className="band bg-asphalt">
        <div className="wrap grid gap-10 md:grid-cols-12 md:gap-12">
          <div className="md:col-span-6">
            <GuideSign title="Paying" sub="Deposit online, the rest at pick-up" />
            <PayingNote className="t-lede mt-7 text-line" />
            {depositSentence ? <p className="t-body mt-4 text-silver">{depositSentence}</p> : null}
          </div>
          {deposits.length ? (
            <div className="md:col-span-6 md:pt-2">
              <h3 className="t-label text-silver-deep">Deposit by car</h3>
              <dl className="mt-3 divide-y divide-asphalt-600 border-y border-asphalt-600">
                {deposits.map(({ car, dollars }) => (
                  <div key={car.id} className="flex items-baseline justify-between gap-4 py-3.5">
                    <dt className="text-[0.975rem] text-silver-light">{car.title}</dt>
                    <dd className="font-display text-[1.25rem] font-black tabular-nums text-line">{money(dollars * 100)}</dd>
                  </div>
                ))}
              </dl>
            </div>
          ) : null}
        </div>
      </section>

      <section className="band bg-sand text-asphalt">
        <div className="wrap">
          <GuideSign title="Pick-up" sub={`${siteConfig.spots.length} spots`} />
          <PickupSpots className="mt-8 md:mt-10" />
        </div>
      </section>

      <section className="band bg-asphalt">
        <div className="wrap flex flex-col items-start gap-5 md:flex-row md:items-center md:justify-between">
          <p className="t-h2 max-w-[28rem]">{copy.headline}</p>
          <GuideSign to="/#cars" as="span" title="Cars" sub="Pick your dates" arrow="right" size="lg" />
        </div>
      </section>
    </>
  )
}
