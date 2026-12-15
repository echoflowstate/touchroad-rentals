/**
 * The site shell: preview ribbon, slim black header (logo, nav, call button),
 * the routed page, the black footer, and the phone tab bar.
 * Owner: SYSTEM. Rendered by App as the layout route; pages render inside <Outlet/>.
 *
 * Nav and phone tab bar: Cars, How it works, Trips, Contact.
 * On phones the header scrolls away and the tab bar stays (its height is
 * --tabbar-h on <html>, 0 from md up). From md up the header stays on top.
 * The logo appears exactly twice per page: header and footer.
 * The shell starts the beam once, so signs are lit on every page.
 */
import { Suspense, useEffect, type MouseEvent } from 'react'
import { Link, Outlet, useLocation } from 'react-router-dom'
import { telHref, smsHref, mailtoHref } from '../shared/messages'
import { siteConfig } from '../site.config'
import { startBeam } from '../world/beam'
import { ExternalButton } from './Button'
import { Icon, type IconName } from './icons'
import { Logo } from './Logo'
import { prefersReducedMotion } from './motion'
import { startReveal } from './reveal'

export const NAV = [
  { to: '/#cars', label: 'Cars' },
  { to: '/how-it-works', label: 'How it works' },
  { to: '/trips', label: 'Trips' },
  { to: '/contact', label: 'Contact' },
] as const

export type NavTo = (typeof NAV)[number]['to']

/** Tab bar glyphs: the road ahead, plates on a line, a route, a message. */
export const TAB_ICONS: Record<NavTo, IconName> = {
  '/#cars': 'lane',
  '/how-it-works': 'steps',
  '/trips': 'route',
  '/contact': 'message',
}

/** Is this nav item the current page? Cars is current on the home page and on a car page. */
export function isCurrent(to: NavTo, pathname: string): boolean {
  if (to === '/#cars') return pathname === '/' || pathname.startsWith('/car/')
  return pathname === to || pathname.startsWith(`${to}/`)
}

/** On the home page, "Cars" scrolls to the fleet even when the hash is already #cars. */
function useCarsClick() {
  const { pathname, hash } = useLocation()
  return (to: NavTo) => (e: MouseEvent) => {
    if (to !== '/#cars' || pathname !== '/' || hash !== '#cars') return
    const el = document.getElementById('cars')
    if (!el) return
    e.preventDefault()
    el.scrollIntoView({ behavior: prefersReducedMotion() ? 'auto' : 'smooth', block: 'start' })
  }
}

function Ribbon() {
  if (!siteConfig.preview) return null
  return (
    <div role="note" className="bg-asphalt-800 text-silver-light">
      <p className="wrap flex items-center gap-2.5 py-1.5 text-[0.8125rem] font-medium leading-tight">
        <span aria-hidden="true" className="h-1.5 w-1.5 shrink-0 rounded-full bg-sunset" />
        {siteConfig.copy.ribbon}
      </p>
    </div>
  )
}

function Header() {
  const { pathname } = useLocation()
  const onNav = useCarsClick()
  const main = siteConfig.phones[0]
  return (
    <header className="relative z-40 bg-black shadow-[0_1px_0_rgba(244,244,240,0.07)] md:sticky md:top-0">
      <div className="wrap flex h-[60px] items-center gap-3 md:h-16">
        {/* Phones: the logo 42 px tall in a 60 px row. From md up: 34 px, as it always was. Straight resizes only. */}
        <Link to="/" className="-ml-1.5 rounded p-1.5">
          <Logo height={42} className="md:[&_img]:h-[34px] md:[&_img]:w-[112px]" />
        </Link>
        <nav aria-label="Main" className="ml-auto hidden md:block">
          <ul className="flex items-center gap-1 lg:gap-2">
            {NAV.map((item) => {
              const current = isCurrent(item.to, pathname)
              return (
                <li key={item.to}>
                  <Link
                    to={item.to}
                    onClick={onNav(item.to)}
                    aria-current={current ? 'page' : undefined}
                    className={`relative block rounded-md px-3 py-2 font-display text-[0.9375rem] font-bold tracking-[0.02em] transition-colors duration-150 ease-metal hover:text-line ${
                      current ? 'text-line' : 'text-silver-light'
                    }`}
                  >
                    {item.label}
                    <span
                      aria-hidden="true"
                      className={`absolute inset-x-3 -bottom-[3px] h-[3px] rounded-full bg-line transition-opacity duration-200 ease-metal ${
                        current ? 'opacity-100' : 'opacity-0'
                      }`}
                    />
                  </Link>
                </li>
              )
            })}
          </ul>
        </nav>
        <ExternalButton
          href={telHref(main.e164)}
          icon="phone"
          size="sm"
          aria-label={`Call ${main.display}`}
          className="ml-auto md:ml-3"
        >
          Call
        </ExternalButton>
      </div>
    </header>
  )
}

function TabBar() {
  const { pathname } = useLocation()
  const onNav = useCarsClick()
  return (
    <nav
      aria-label="Tabs"
      className="fixed inset-x-0 bottom-0 z-40 bg-black pb-[env(safe-area-inset-bottom)] shadow-[0_-1px_0_rgba(244,244,240,0.08)] md:hidden"
    >
      <ul className="grid h-16 grid-cols-4">
        {NAV.map((item) => {
          const current = isCurrent(item.to, pathname)
          return (
            <li key={item.to} className="flex">
              <Link
                to={item.to}
                onClick={onNav(item.to)}
                aria-current={current ? 'page' : undefined}
                className={`relative flex flex-1 flex-col items-center justify-center gap-1 font-display text-[0.71875rem] font-bold tracking-[0.02em] transition-colors duration-150 ease-metal active:bg-white/[0.06] ${
                  current ? 'text-line' : 'text-silver-deep'
                }`}
              >
                <span
                  aria-hidden="true"
                  className={`absolute top-0 h-[3px] w-9 rounded-b-full bg-line transition-opacity duration-200 ease-metal ${
                    current ? 'opacity-100' : 'opacity-0'
                  }`}
                />
                <Icon name={TAB_ICONS[item.to]} size={22} strokeWidth={current ? 2 : 1.75} />
                <span>{item.label}</span>
              </Link>
            </li>
          )
        })}
      </ul>
    </nav>
  )
}

const FOOT_LINKS = [...NAV.map((n) => ({ to: n.to as string, label: n.label as string })), { to: '/privacy', label: 'Privacy' }]

function Footer() {
  const onNav = useCarsClick()
  return (
    <footer className="bg-black text-silver shadow-[0_-1px_0_rgba(244,244,240,0.08)]">
            <div className="wrap grid gap-10 pb-10 pt-12 md:grid-cols-12 md:gap-8 md:pb-14 md:pt-16">
        <div className="md:col-span-4">
          <Logo height={44} loading="lazy" />
          <p className="t-small mt-4 text-silver-deep">
            {siteConfig.city}, {siteConfig.state}
          </p>
        </div>

        <div className="md:col-span-3">
          <h2 className="t-label text-silver-deep">Call or text</h2>
          <ul className="mt-3 space-y-2.5">
            {siteConfig.phones.map((phone) => (
              <li key={phone.e164} className="flex flex-wrap items-baseline gap-x-3">
                <a href={telHref(phone.e164)} className="rounded font-display text-[1.125rem] font-bold tabular-nums text-line hover:underline">
                  {phone.display}
                </a>
                <a href={smsHref(phone.e164)} className="link t-small" aria-label={`Text ${phone.display}`}>
                  Text
                </a>
              </li>
            ))}
          </ul>
          <h2 className="t-label mt-7 text-silver-deep">Email</h2>
          <a href={mailtoHref(siteConfig.email)} className="link mt-2 inline-block break-words text-[0.9375rem]">
            {siteConfig.email}
          </a>
        </div>

        <div className="md:col-span-3">
          <h2 className="t-label text-silver-deep">Pick-up</h2>
          <ul className="mt-3 space-y-2 text-[0.9375rem] text-silver-light">
            {siteConfig.spots.map((spot) => (
              <li key={spot.id}>{spot.name}</li>
            ))}
          </ul>
        </div>

        <nav aria-label="Footer" className="md:col-span-2">
          <h2 className="t-label text-silver-deep">Site</h2>
          <ul className="mt-3 space-y-2">
            {FOOT_LINKS.map((item) => (
              <li key={item.to}>
                <Link
                  to={item.to}
                  onClick={item.to === '/#cars' ? onNav('/#cars') : undefined}
                  className="rounded text-[0.9375rem] text-silver-light transition-colors duration-150 ease-metal hover:text-line"
                >
                  {item.label}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
      </div>
      <div className="wrap">
        <div className="flex items-center justify-between gap-4 border-t border-asphalt-600 py-5 text-[0.8125rem] text-silver-deep">
          <span>{siteConfig.name}</span>
          <Link to="/owner" className="-mx-1 rounded px-1 py-0.5 hover:text-silver-light">
            Owner
          </Link>
        </div>
      </div>
    </footer>
  )
}

export function SiteShell() {
  useEffect(() => startBeam(), [])
  useEffect(() => startReveal(), [])
  const { pathname } = useLocation()
  return (
    <div className="flex min-h-screen flex-col bg-asphalt pb-[var(--tabbar-h)] text-line md:pb-0">
      <a
        href="#main"
        className="sr-only z-[70] rounded-md bg-blue px-4 py-3 font-display font-bold text-white focus:not-sr-only focus:fixed focus:left-3 focus:top-3"
      >
        Skip to content
      </a>
      <Ribbon />
      <Header />
      <main id="main" tabIndex={-1} className="flex-1 outline-none">
        {/* Each page fades in as it arrives; a hash on the same page keeps it. */}
        <div key={pathname} className="route-in">
          <Suspense fallback={<div className="min-h-[70vh] bg-asphalt" aria-busy="true" />}>
            <Outlet />
          </Suspense>
        </div>
      </main>
      <Footer />
      <TabBar />
    </div>
  )
}
