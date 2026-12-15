/**
 * Not found: a wrong turn, and a sign back to the cars.
 * Owner: SYSTEM.
 */
import { useLocation } from 'react-router-dom'
import { GuideSign } from '../system/signs'
import { usePageTitle } from '../system/title'

export default function NotFound() {
  usePageTitle('Wrong turn')
  const { pathname } = useLocation()
  return (
    <div className="dusk bg-asphalt">
      <div className="wrap flex min-h-[62vh] flex-col justify-center gap-10 py-16 md:min-h-[70vh] md:py-24">
        <div>
          <GuideSign as="h1" title="Wrong turn" sub="There is no page at this address" size="lg" />
          <p className="t-small mt-5 break-all font-mono text-silver-deep">{pathname}</p>
        </div>
        <div className="flex flex-col items-start gap-4">
          <p className="t-label text-silver">This way</p>
          <GuideSign to="/#cars" as="span" title="Cars" sub="Pick your dates" arrow="right" size="md" />
          <GuideSign to="/how-it-works" as="span" title="How it works" arrow="right" size="sm" />
        </div>
      </div>
    </div>
  )
}
