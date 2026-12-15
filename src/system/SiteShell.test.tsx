import { render, screen, within } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { siteConfig } from '../site.config'
import { telHref } from '../shared/messages'
import { isCurrent, NAV, SiteShell } from './SiteShell'

function renderShell(path = '/how-it-works') {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route element={<SiteShell />}>
          <Route path="*" element={<p>Page body</p>} />
        </Route>
      </Routes>
    </MemoryRouter>,
  )
}

const config = siteConfig as { preview: boolean }

describe('SiteShell', () => {
  afterEach(() => {
    config.preview = true
  })

  it('shows the logo exactly twice: header and footer', () => {
    renderShell()
    const logos = screen.getAllByRole('img', { name: siteConfig.name })
    expect(logos).toHaveLength(2)
    expect(logos[0].closest('header')).not.toBeNull()
    expect(logos[1].closest('footer')).not.toBeNull()
  })

  it('sets width and height on both logos, in the logo ratio', () => {
    renderShell()
    for (const img of screen.getAllByRole('img', { name: siteConfig.name })) {
      const w = Number(img.getAttribute('width'))
      const h = Number(img.getAttribute('height'))
      expect(w).toBeGreaterThan(0)
      expect(Math.abs(w / h - 1548 / 472)).toBeLessThan(0.05)
    }
  })

  it('has the four tabs in order: Cars, How it works, Trips, Contact', () => {
    renderShell()
    const tabs = within(screen.getByRole('navigation', { name: 'Tabs' })).getAllByRole('link')
    expect(tabs.map((t) => t.textContent)).toEqual(['Cars', 'How it works', 'Trips', 'Contact'])
    expect(tabs.map((t) => t.getAttribute('href'))).toEqual(NAV.map((n) => n.to))
  })

  it('marks the current tab and only that one', () => {
    renderShell('/trips')
    const tabs = within(screen.getByRole('navigation', { name: 'Tabs' })).getAllByRole('link')
    expect(tabs.filter((t) => t.getAttribute('aria-current') === 'page').map((t) => t.textContent)).toEqual(['Trips'])
  })

  it('treats Cars as current on the home page and on a car page, and not elsewhere', () => {
    expect(isCurrent('/#cars', '/')).toBe(true)
    expect(isCurrent('/#cars', '/car/mirage-2023')).toBe(true)
    expect(isCurrent('/#cars', '/contact')).toBe(false)
    expect(isCurrent('/contact', '/contact')).toBe(true)
    expect(isCurrent('/contact', '/how-it-works')).toBe(false)
  })

  it('shows the preview ribbon while preview is on', () => {
    config.preview = true
    renderShell()
    expect(screen.getByRole('note')).toHaveTextContent(siteConfig.copy.ribbon)
  })

  it('hides the preview ribbon when preview is off', () => {
    config.preview = false
    renderShell()
    expect(screen.queryByRole('note')).toBeNull()
    expect(screen.queryByText(siteConfig.copy.ribbon)).toBeNull()
  })

  it('has a call button in the header for the first phone', () => {
    renderShell()
    const header = screen.getByRole('banner')
    const call = within(header).getByRole('link', { name: `Call ${siteConfig.phones[0].display}` })
    expect(call).toHaveAttribute('href', telHref(siteConfig.phones[0].e164))
    expect(call).toHaveTextContent('Call')
  })

  it('puts both phones, the email, both spots, the links and the owner link in the footer', () => {
    renderShell()
    const footer = screen.getByRole('contentinfo')
    for (const phone of siteConfig.phones) expect(footer).toHaveTextContent(phone.display)
    expect(footer).toHaveTextContent(siteConfig.email)
    for (const spot of siteConfig.spots) expect(footer).toHaveTextContent(spot.name)
    const links = within(within(footer).getByRole('navigation', { name: 'Footer' })).getAllByRole('link')
    expect(links.map((l) => l.textContent)).toEqual(['Cars', 'How it works', 'Trips', 'Contact', 'Privacy'])
    expect(within(footer).getByRole('link', { name: 'Owner' })).toHaveAttribute('href', '/owner')
  })

  it('renders the page inside main, after a skip link to it', () => {
    renderShell()
    expect(screen.getByRole('main')).toHaveTextContent('Page body')
    expect(screen.getByRole('link', { name: 'Skip to content' })).toHaveAttribute('href', '#main')
  })
})
