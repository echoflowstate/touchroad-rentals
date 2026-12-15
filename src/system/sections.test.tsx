import { render, screen, within } from '@testing-library/react'
import { mailtoHref, smsHref, telHref } from '../shared/messages'
import { siteConfig } from '../site.config'
import { AreaExits, ContactBand, PageHead, PayingNote, PickupSpots, Steps } from './sections'

describe('Steps', () => {
  it('shows every step from the config, in order, as a numbered list', () => {
    render(<Steps />)
    const items = within(screen.getByRole('list')).getAllByRole('listitem')
    expect(items).toHaveLength(siteConfig.copy.steps.length)
    const titles = screen.getAllByRole('heading', { level: 3 }).map((h) => h.textContent)
    expect(titles).toEqual(siteConfig.copy.steps.map((s) => s.title))
    siteConfig.copy.steps.forEach((step, i) => {
      expect(items[i]).toHaveTextContent(step.body)
    })
  })

  it('takes the heading level it is given', () => {
    render(<Steps titleAs="h2" />)
    expect(screen.getAllByRole('heading', { level: 2 })).toHaveLength(siteConfig.copy.steps.length)
  })
})

describe('PickupSpots', () => {
  it('shows each spot as a heading, with its note when it has one', () => {
    render(<PickupSpots />)
    const names = screen.getAllByRole('heading', { level: 3 }).map((h) => h.textContent)
    expect(names).toEqual(siteConfig.spots.map((s) => s.name))
    for (const spot of siteConfig.spots) {
      if (spot.note) expect(screen.getByText(spot.note)).toBeInTheDocument()
    }
  })
})

describe('AreaExits', () => {
  it('lists every area, in config order, under its label', () => {
    render(<AreaExits />)
    const list = screen.getByRole('list', { name: 'Areas' })
    const names = within(list)
      .getAllByRole('listitem')
      .map((li) => li.querySelector('.sign-title')?.textContent)
    expect(names).toEqual([...siteConfig.areas])
  })
})

describe('ContactBand', () => {
  it('offers call and text for both numbers, in order, and email', () => {
    render(<ContactBand />)
    const calls = siteConfig.phones.map((p) => screen.getByRole('link', { name: `Call ${p.display}` }))
    const texts = siteConfig.phones.map((p) => screen.getByRole('link', { name: `Text ${p.display}` }))
    siteConfig.phones.forEach((p, i) => {
      expect(calls[i]).toHaveAttribute('href', telHref(p.e164))
      expect(texts[i]).toHaveAttribute('href', smsHref(p.e164))
    })
    const links = screen.getAllByRole('link')
    expect(links.indexOf(calls[0])).toBeLessThan(links.indexOf(calls[1]))
    expect(screen.getByRole('link', { name: `Email ${siteConfig.email}` })).toHaveAttribute(
      'href',
      mailtoHref(siteConfig.email),
    )
  })
})

describe('PayingNote', () => {
  it('says how paying works, from the config', () => {
    render(<PayingNote />)
    expect(screen.getByText(siteConfig.copy.paying)).toBeInTheDocument()
  })
})

describe('PageHead', () => {
  it('sets the title as the page heading, with its lede', () => {
    render(<PageHead title="Contact" sub="Call, text or email" lede="A line under the sign" />)
    expect(screen.getByRole('heading', { level: 1, name: 'Contact' })).toBeInTheDocument()
    expect(screen.getByText('A line under the sign')).toBeInTheDocument()
  })
})
