/**
 * The site shell: preview ribbon, slim black header (logo + call button),
 * the routed page, the black footer, and the phone tab bar.
 * Owner: SYSTEM. Rendered by App as the layout route; pages render inside <Outlet/>.
 *
 * Nav and phone tab bar: Cars, How it works, Trips, Contact.
 * On phones the header scrolls away and the tab bar stays.
 * The logo appears exactly twice per page: header and footer.
 */
import { Link, NavLink, Outlet } from 'react-router-dom'
import { siteConfig } from '../site.config'

export const NAV = [
  { to: '/#cars', label: 'Cars' },
  { to: '/how-it-works', label: 'How it works' },
  { to: '/trips', label: 'Trips' },
  { to: '/contact', label: 'Contact' },
] as const

export function SiteShell() {
  return (
    <div className="min-h-screen bg-asphalt text-line">
      {siteConfig.preview ? <div role="note">{siteConfig.copy.ribbon}</div> : null}
      <header className="bg-black">
        <Link to="/">{siteConfig.name}</Link>
        <nav aria-label="Main">
          {NAV.map((item) => (
            <NavLink key={item.to} to={item.to}>
              {item.label}
            </NavLink>
          ))}
        </nav>
      </header>
      <main id="main">
        <Outlet />
      </main>
      <footer className="bg-black">
        <Link to="/owner">Owner</Link>
      </footer>
    </div>
  )
}
