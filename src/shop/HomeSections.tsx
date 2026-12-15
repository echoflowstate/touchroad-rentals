/**
 * The quieter home sections: the promise, how it works, pick-up and areas, and
 * contact. All words are approved copy from site.config; the shared sections
 * are SYSTEM's.
 * Owner: SHOP.
 */
import { siteConfig } from '../site.config'
import { AreaExits, ContactBand, PickupSpots, Steps } from '../system/sections'
import { FeePlate, GuideSign } from '../system/signs'

export function PromiseSection() {
  const { copy } = siteConfig
  return (
    <section aria-labelledby="promise-title" className="band dusk bg-asphalt">
      <div className="wrap grid gap-10 lg:grid-cols-[1.15fr_1fr] lg:items-end lg:gap-16">
        <div>
          <h2 id="promise-title" className="t-h1 silver-lit max-w-[14ch]" data-reveal="fade">
            {copy.pricePromise}
          </h2>
          <div data-reveal="plate" className="mt-8 md:mt-10">
            <FeePlate size="lg" />
          </div>
        </div>
        <div className="lg:pb-2" data-reveal="rise">
          <h3 className="t-h2 text-line">{copy.whyTitle}</h3>
          <p className="t-lede mt-4 text-silver">{copy.whyBody}</p>
          <p className="t-lede mt-6 border-l-4 border-sunset pl-4 font-semibold text-line">{copy.directLine}</p>
        </div>
      </div>
    </section>
  )
}

export function HowSection() {
  return (
    <section aria-labelledby="how-title" className="band bg-asphalt pt-0">
      <div className="wrap">
        <div
          aria-hidden="true"
          data-reveal="wipe"
          className="mb-12 h-[3px] bg-[repeating-linear-gradient(90deg,rgba(244,244,240,0.5)_0_28px,transparent_28px_52px)] md:mb-16"
        />
        <GuideSign id="how-title" as="h2" title="How it works" size="md" />
        <Steps className="mt-10 md:mt-14" />
      </div>
    </section>
  )
}

export function PickupSection() {
  return (
    <section aria-labelledby="pickup-title" className="band bg-asphalt">
      <div className="wrap">
        <GuideSign id="pickup-title" as="h2" title="Pick-up" size="md" />
        <PickupSpots className="mt-8 md:mt-10" />
        <h3 className="t-label mt-12 text-silver md:mt-16">Areas</h3>
        <AreaExits className="mt-5" />
      </div>
    </section>
  )
}

export function ContactSection() {
  return (
    <section aria-labelledby="contact-title" className="band bg-sand text-asphalt">
      <div className="wrap">
        <GuideSign id="contact-title" as="h2" title="Contact" size="md" />
        <ContactBand className="mt-8 md:mt-10" />
      </div>
    </section>
  )
}
