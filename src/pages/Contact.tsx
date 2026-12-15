/**
 * /contact: call or text both numbers, email, the pick-up spots, the areas.
 * Owner: SYSTEM. Every fact from site.config.
 */
import { siteConfig } from '../site.config'
import { AreaExits, ContactBand, PageHead, PickupSpots } from '../system/sections'
import { GuideSign } from '../system/signs'
import { usePageTitle } from '../system/title'

export default function Contact() {
  usePageTitle('Contact')
  const { copy } = siteConfig
  return (
    <>
      <PageHead title="Contact" sub="Call, text or email" lede={copy.directLine} />

      <section className="bg-asphalt pb-16 pt-12 md:pb-24 md:pt-16">
        <div className="wrap">
          <ContactBand />
        </div>
      </section>

      <section className="band bg-sand text-asphalt">
        <div className="wrap">
          <GuideSign title="Pick-up" sub={`${siteConfig.spots.length} spots`} />
          <PickupSpots className="mt-8 md:mt-10" />
        </div>
      </section>

      <section className="band bg-asphalt">
        <div className="wrap">
          <GuideSign title="Areas" sub={siteConfig.region} />
          <AreaExits className="mt-8 md:mt-10" />
        </div>
      </section>
    </>
  )
}
