/**
 * The owner app's own shell: a slim black top bar with the logo and Sign out,
 * the screen, the logo once more (small) at the foot of the scroll, and a
 * bottom tab bar in thumb reach.
 * Owner: OWNER.
 */
import { useEffect, useRef, type ReactNode } from 'react'
import { NavLink, Outlet, useLocation } from 'react-router-dom'
import { Logo } from '../system/Logo'
import type { BookingRequest } from '../shared/types'
import { siteConfig } from '../site.config'
import { useOwnerData, type OwnerSnapshot } from './data'
import { Button } from '../system/Button'
import { cx, FOCUS, Glyph, Notice, type GlyphName } from './ui'

export const TABS: ReadonlyArray<{ to: string; label: string; glyph: GlyphName }> = [
  { to: '/owner', label: 'Requests', glyph: 'list' },
  { to: '/owner/calendar', label: 'Calendar', glyph: 'grid' },
  { to: '/owner/cars', label: 'Cars', glyph: 'sliders' },
  { to: '/owner/rules', label: 'Rules', glyph: 'percent' },
  { to: '/owner/reviews', label: 'Reviews', glyph: 'quote' },
  { to: '/owner/alerts', label: 'Alerts', glyph: 'signal' },
]

/** Room the fixed tab bar takes at the bottom, with a little to spare. */
export const NAV_CLEARANCE = 'calc(80px + env(safe-area-inset-bottom, 0px))'

export function Shell({ onSignOut, signingOut }: { onSignOut: () => void; signingOut: boolean }) {
  const { requests } = useOwnerData()
  const newCount = (requests ?? []).filter((r) => r.status === 'requested').length
  const { pathname } = useLocation()
  const firstPath = useRef(pathname)
  useEffect(() => {
    // A new tab moves focus to the screen, so screen readers start there.
    if (pathname !== firstPath.current) document.getElementById('owner-main')?.focus({ preventScroll: true })
  }, [pathname])
  useEffect(() => {
    // Keeps a focused control clear of the fixed tab bar when the page scrolls to it.
    const root = document.documentElement
    const before = root.style.scrollPaddingBottom
    root.style.scrollPaddingBottom = NAV_CLEARANCE
    return () => {
      root.style.scrollPaddingBottom = before
    }
  }, [])
  return (
    <div className="min-h-[100dvh] bg-asphalt font-sans text-line">
      <a
        href="#owner-main"
        className={cx('sr-only focus:not-sr-only focus:fixed focus:left-2 focus:top-2 focus:z-50 focus:bg-blue focus:p-3 focus:text-white', FOCUS)}
      >
        Skip to the screen
      </a>
      <header className="bg-black pt-[env(safe-area-inset-top)]">
        <div className="mx-auto flex h-14 max-w-3xl items-center justify-between gap-3 pl-4 pr-2">
          <div className="flex items-center gap-3">
            <Logo height={22} />
            <span className="font-display text-xs font-bold uppercase tracking-sign text-silver">Owner</span>
          </div>
          <Button variant="ghost" size="sm" onClick={onSignOut} busy={signingOut}>
            Sign out
          </Button>
        </div>
      </header>
      <main id="owner-main" tabIndex={-1} className="outline-none">
        <Outlet />
        <footer className="mx-auto flex max-w-3xl flex-col items-center gap-2 px-4 pb-[calc(96px+env(safe-area-inset-bottom))] pt-12">
          <Logo height={18} className="opacity-90" />
          <p className="text-xs text-silver-deep">{siteConfig.ownerAppName}</p>
        </footer>
      </main>
      <nav
        aria-label="Owner"
        className="fixed inset-x-0 bottom-0 z-30 border-t border-asphalt-600 bg-black pb-[env(safe-area-inset-bottom)]"
      >
        <ul className="mx-auto grid max-w-3xl grid-cols-6">
          {TABS.map((tab) => (
            <li key={tab.to}>
              <NavLink
                to={tab.to}
                end={tab.to === '/owner'}
                className={({ isActive }) =>
                  cx(
                    'relative flex min-h-[60px] flex-col items-center justify-center gap-1 px-1 pt-1 font-display text-[11px] font-bold tracking-plate',
                    'transition-colors duration-150 ease-metal motion-reduce:transition-none',
                    isActive ? 'text-line' : 'text-silver hover:text-line-dim',
                    FOCUS,
                    'focus-visible:outline-offset-[-4px]',
                  )
                }
              >
                {({ isActive }) => (
                  <>
                    <span
                      className={cx(
                        'absolute inset-x-3 top-0 h-[3px] rounded-b-full transition-colors duration-150',
                        isActive ? 'bg-blue-tint' : 'bg-transparent',
                      )}
                      aria-hidden="true"
                    />
                    <span className="relative">
                      <Glyph name={tab.glyph} size={22} />
                      {tab.to === '/owner' && newCount > 0 ? (
                        <span className="absolute -right-3 -top-1.5 min-w-[18px] rounded-full bg-sunset px-1 text-center text-[11px] leading-[18px] text-black">
                          {newCount}
                        </span>
                      ) : null}
                    </span>
                    <span>
                      {tab.label}
                      {tab.to === '/owner' && newCount > 0 ? <span className="sr-only">, {newCount} new</span> : null}
                    </span>
                  </>
                )}
              </NavLink>
            </li>
          ))}
        </ul>
      </nav>
    </div>
  )
}

/** The title row of a screen: big Overpass title, a line under it, and an optional action on the right. */
export function ScreenHeader({ title, sub, action }: { title: string; sub?: ReactNode; action?: ReactNode }) {
  return (
    <div className="mx-auto flex max-w-3xl items-end justify-between gap-3 px-4 pb-4 pt-6">
      <div className="min-w-0">
        <h1 className="font-display text-[2rem] font-extrabold leading-none tracking-tight">{title}</h1>
        {sub ? <p className="mt-2 text-sm text-silver">{sub}</p> : null}
      </div>
      {action ? <div className="shrink-0">{action}</div> : null}
    </div>
  )
}

/** Waits for the first load; shows a calm placeholder, or the failure with a way to try again. */
export function Loaded({ children }: { children: (snapshot: OwnerSnapshot, requests: BookingRequest[]) => ReactNode }) {
  const { snapshot, requests, error, refresh, refreshing } = useOwnerData()
  if (snapshot && requests) return <>{children(snapshot, requests)}</>
  if (error) {
    return (
      <div className="mx-auto max-w-3xl space-y-4 px-4">
        <Notice tone="error">{error}</Notice>
        <Button variant="secondary" onClick={() => void refresh()} busy={refreshing}>
          <Glyph name="refresh" /> Try again
        </Button>
      </div>
    )
  }
  return (
    <div className="mx-auto max-w-3xl space-y-3 px-4" aria-busy="true">
      <span className="sr-only">Loading</span>
      {[0, 1, 2].map((i) => (
        <div key={i} className="h-28 rounded-sign bg-asphalt-800" />
      ))}
    </div>
  )
}
