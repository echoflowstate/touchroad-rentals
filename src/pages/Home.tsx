/**
 * Home: the road at dusk and the trip sign, then the fleet with live totals,
 * the promise, how it works, what renters say, pick-up and areas, and contact.
 * One path: dates, car, price, request.
 * Owner: SHOP.
 */
import { FleetSection } from '../shop/FleetSection'
import { Hero } from '../shop/Hero'
import { ContactSection, HowSection, PickupSection, PromiseSection } from '../shop/HomeSections'
import { ReviewsSection } from '../shop/Reviews'
import '../shop/shop.css'

export default function Home() {
  return (
    <>
      <Hero />
      <FleetSection />
      <PromiseSection />
      <HowSection />
      <ReviewsSection />
      <PickupSection />
      <ContactSection />
    </>
  )
}
