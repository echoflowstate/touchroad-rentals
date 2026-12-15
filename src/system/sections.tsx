/**
 * Shared sections, used by SHOP on Home and by the info pages.
 * Owner: SYSTEM.
 *
 *   Steps        the four steps along a painted lane line
 *   PickupSpots  the two pick-up spots as guide signs (with the Palm Street plaque)
 *   AreaExits    the areas, in order, as a row of exit signs
 *   ContactBand  call and text both numbers (in order), and email, as big buttons
 *   PayingNote   how paying works, names in type
 *   PageHead     an info page's head: a big guide sign as the h1, and a lede
 *
 * Every fact comes from src/site.config.ts.
 */
import { useRef, type ElementType, type ReactNode } from 'react'
import { mailtoHref, smsHref, telHref } from '../shared/messages'
import { siteConfig } from '../site.config'
import { ExternalButton } from './Button'
import { useInView, useReducedMotion } from './motion'
import { ExitSign, GuideSign, MarkerPlate, Plaque, type Arrow } from './signs'

type Tone = 'dark' | 'light'

/* ------------------------------------------------------------------ */
/* Steps                                                                */
/* ------------------------------------------------------------------ */

export interface StepsProps {
  /** 'dark' paints the line on asphalt; 'light' lays a strip of road across sand. Default 'dark'. */
  tone?: Tone
  /** Heading level of each step title. Default 'h3'. */
  titleAs?: ElementType
  className?: string
}

/**
 * The four steps along a lane line: a painted dashed centre line runs through
 * four marker plates. Vertical on phones, across from md up. The dashes draw
 * in once when the steps come on screen; still under reduced motion.
 */
export function Steps({ tone = 'dark', titleAs: Title = 'h3', className = '' }: StepsProps) {
  const ref = useRef<HTMLOListElement>(null)
  const reduced = useReducedMotion()
  const seen = useInView(ref)
  const drawn = reduced || seen
  const steps = siteConfig.copy.steps
  const road = tone === 'light'

  return (
    <ol ref={ref} className={`grid gap-y-9 md:grid-cols-4 md:gap-x-8 md:gap-y-0 ${className}`}>
      {steps.map((step, i) => (
        <li key={step.n} className="steps-item">
          {i < steps.length - 1 ? (
            <span
              aria-hidden="true"
              className={`steps-lane ${road ? 'steps-lane-road' : ''}`}
              data-drawn={drawn ? '' : undefined}
              style={drawn && !reduced ? { transitionDelay: `${i * 160}ms` } : undefined}
            >
              <span className="steps-dash" />
            </span>
          ) : null}
          <MarkerPlate n={step.n} className="relative z-10" />
          <div className="min-w-0 pt-1 md:pt-6" data-reveal="rise">
            <Title className="t-h3 font-extrabold">{step.title}</Title>
            <p className="t-body ink-2 mt-1.5 max-w-[22rem]">{step.body}</p>
          </div>
        </li>
      ))}
    </ol>
  )
}

/* ------------------------------------------------------------------ */
/* Pick-up spots                                                        */
/* ------------------------------------------------------------------ */

export interface PickupSpotsProps {
  /** Heading level of each spot's name. Default 'h3'. */
  titleAs?: ElementType
  className?: string
}

/** The two pick-up spots as guide signs; a spot's note hangs under it as a plaque. */
export function PickupSpots({ titleAs = 'h3', className = '' }: PickupSpotsProps) {
  return (
    <ul className={`grid gap-6 md:grid-cols-2 md:gap-8 ${className}`}>
      {siteConfig.spots.map((spot) => (
        <li key={spot.id} className="flex flex-col items-stretch">
          <GuideSign as={titleAs} title={spot.name} size="md" wide />
          {spot.note ? (
            <div className="flex justify-center">
              <span aria-hidden="true" className="h-3 w-[3px] bg-silver-deep" />
            </div>
          ) : null}
          {spot.note ? <Plaque className="self-center text-center">{spot.note}</Plaque> : null}
        </li>
      ))}
    </ul>
  )
}

/* ------------------------------------------------------------------ */
/* Areas                                                                */
/* ------------------------------------------------------------------ */

export interface AreaExitsProps {
  /** Accessible name of the list. Default 'Areas'. */
  label?: string
  className?: string
}

/** The areas from siteConfig.areas, in order, as exit signs. Wraps on phones. No distances, no times. */
export function AreaExits({ label = 'Areas', className = '' }: AreaExitsProps) {
  return (
    <ul aria-label={label} className={`flex flex-wrap items-end gap-x-3 gap-y-4 md:gap-x-4 md:gap-y-5 ${className}`}>
      {siteConfig.areas.map((area) => (
        <ExitSign key={area} name={area} />
      ))}
    </ul>
  )
}

/* ------------------------------------------------------------------ */
/* Contact                                                              */
/* ------------------------------------------------------------------ */

export interface ContactBandProps {
  className?: string
}

/** Call and text both numbers, in order, and email: big buttons. Reads the surface it sits on. */
export function ContactBand({ className = '' }: ContactBandProps) {
  const { phones, email } = siteConfig
  return (
    <div className={`grid gap-4 md:grid-cols-2 lg:grid-cols-3 lg:gap-5 ${className}`}>
      {phones.map((phone) => (
        <div key={phone.e164} className="flex flex-col rounded-2xl p-5 ring-1 ring-inset ring-[var(--rule)] md:p-6" data-reveal="rise">
          <p className="t-label ink-2">Call or text</p>
          <p className="mt-2 font-display text-[1.75rem] font-extrabold leading-none tabular-nums tracking-[0.01em] md:text-[2rem]">
            {phone.display}
          </p>
          <div className="mt-5 grid grid-cols-2 gap-3">
            <ExternalButton href={telHref(phone.e164)} icon="phone" size="lg" aria-label={`Call ${phone.display}`}>
              Call
            </ExternalButton>
            <ExternalButton href={smsHref(phone.e164)} icon="message" size="lg" variant="secondary" aria-label={`Text ${phone.display}`}>
              Text
            </ExternalButton>
          </div>
        </div>
      ))}
      <div
        className="flex flex-col rounded-2xl p-5 ring-1 ring-inset ring-[var(--rule)] md:col-span-2 md:p-6 lg:col-span-1"
        data-reveal="rise"
      >
        <p className="t-label ink-2">Email</p>
        <p className="mt-2 break-words font-display text-[1.25rem] font-bold leading-tight md:text-[1.4rem]">{email}</p>
        <div className="mt-auto pt-5">
          <ExternalButton href={mailtoHref(email)} icon="mail" size="lg" variant="secondary" full aria-label={`Email ${email}`}>
            Email
          </ExternalButton>
        </div>
      </div>
    </div>
  )
}

/* ------------------------------------------------------------------ */
/* Paying                                                               */
/* ------------------------------------------------------------------ */

/** How paying works (siteConfig.copy.paying): names in type, no brand marks. */
export function PayingNote({ className = '' }: { className?: string }) {
  return <p className={`t-body ${className}`}>{siteConfig.copy.paying}</p>
}

/* ------------------------------------------------------------------ */
/* Page head                                                            */
/* ------------------------------------------------------------------ */

export interface PageHeadProps {
  /** The page's h1, set on a big guide sign. */
  title: ReactNode
  sub?: ReactNode
  arrow?: Arrow
  /** A line under the sign, in silver that catches the beam. */
  lede?: ReactNode
  children?: ReactNode
  className?: string
}

/** Addition: an info page's head on asphalt, under a dusk sky wash. */
export function PageHead({ title, sub, arrow = 'down', lede, children, className = '' }: PageHeadProps) {
  return (
    <div className={`dusk bg-asphalt ${className}`}>
      <div className="wrap pb-12 pt-10 md:pb-20 md:pt-20">
        <GuideSign as="h1" title={title} sub={sub} arrow={arrow} size="lg" />
        {lede ? (
          <p className="t-lede silver-lit mt-7 max-w-[40rem] md:mt-9" data-reveal="fade">
            {lede}
          </p>
        ) : null}
        {children}
      </div>
    </div>
  )
}
