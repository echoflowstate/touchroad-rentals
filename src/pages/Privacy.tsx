/**
 * /privacy: plain and factual, only what this build does.
 * Owner: SYSTEM.
 *
 * The request form collects name, mobile, email, how the rest is paid, an
 * optional note, the dates, car, pick-up spot and add-ons. It goes to Touch
 * Road Rentals (stored by the site, sent to the owners as an email alert).
 * This device keeps details and requests for Trips, with a way to clear them.
 * The deposit is paid on a payment provider's page. Deletion by email.
 * Customers get no cookies; the owner sign-in uses one.
 */
import { useState, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { mailtoHref } from '../shared/messages'
import { siteConfig } from '../site.config'
import { Button } from '../system/Button'
import { Icon } from '../system/icons'
import { PageHead } from '../system/sections'
import { usePageTitle } from '../system/title'

/** Everything this site keeps on this device for a customer. */
const DEVICE_KEYS = [siteConfig.storageKeys.trips, siteConfig.storageKeys.details, siteConfig.storageKeys.trip]

/** Remove the customer's details, requests and trip plan from this device. */
function clearDevice(): void {
  for (const key of DEVICE_KEYS) {
    try {
      window.localStorage.removeItem(key)
      window.sessionStorage.removeItem(key)
    } catch {
      /* storage may be off: then nothing was kept */
    }
  }
}

const COLLECTED = [
  'Your name',
  'Your mobile number',
  'Your email',
  'How you will pay the rest at pick-up',
  'An optional note',
  'Your dates, the car, the pick-up spot and any add-ons',
] as const

function Block({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="grid gap-3 border-t border-sand-300 py-8 md:grid-cols-12 md:gap-8 md:py-10">
      <h2 className="t-h3 font-extrabold md:col-span-4">{title}</h2>
      <div className="t-body text-asphalt md:col-span-8">{children}</div>
    </section>
  )
}

export default function Privacy() {
  usePageTitle('Privacy')
  const [cleared, setCleared] = useState(false)
  const email = siteConfig.email

  return (
    <>
      <PageHead title="Privacy" sub="What this site keeps" arrow="none" lede={siteConfig.copy.underForm} />

      <div className="band bg-sand text-asphalt">
        <div className="wrap">
          <Block title="What the request form asks for">
            <ul className="space-y-2">
              {COLLECTED.map((item) => (
                <li key={item} className="flex gap-3">
                  <Icon name="check" size={20} className="mt-[3px] text-sign-green" />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </Block>

          <Block title="Where it goes">
            <p>
              Your request goes to {siteConfig.name} to handle it. The site stores it and sends it to the owners as an
              email alert.
            </p>
          </Block>

          <Block title="On this device">
            <p>
              This device keeps your details and your requests so you can see them in{' '}
              <Link to="/trips" className="link">
                Trips
              </Link>
              . They stay here until you clear them.
            </p>
            <div className="mt-5 flex flex-wrap items-center gap-4">
              <Button
                variant="secondary"
                size="md"
                onClick={() => {
                  clearDevice()
                  setCleared(true)
                }}
              >
                Clear this device
              </Button>
              <p role="status" className="t-small text-sand-ink">
                {cleared ? 'Cleared from this device.' : ''}
              </p>
            </div>
          </Block>

          <Block title="The deposit">
            <p>The deposit is paid on a payment provider&apos;s page, not on this site.</p>
          </Block>

          <Block title="Cookies">
            <p>Customers get no cookies from this site. The owner sign-in uses one cookie.</p>
          </Block>

          <Block title="Deleting your details">
            <p>
              To have your request and details deleted, email{' '}
              <a href={mailtoHref(email)} className="link break-words">
                {email}
              </a>
              .
            </p>
          </Block>
        </div>
      </div>
    </>
  )
}
