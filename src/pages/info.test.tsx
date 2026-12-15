import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { FLEET } from '../data/fleet'
import { money } from '../shared/format'
import { defaultState } from '../shared/state'
import { siteConfig } from '../site.config'
import { LiveStateProvider } from '../state/live'
import Contact from './Contact'
import HowItWorks from './HowItWorks'
import NotFound from './NotFound'
import Privacy from './Privacy'

function show(page: JSX.Element, path = '/') {
  return render(
    <LiveStateProvider initial={defaultState('2026-12-15')}>
      <MemoryRouter initialEntries={[path]}>{page}</MemoryRouter>
    </LiveStateProvider>,
  )
}

describe('info pages', () => {
  it('How it works: one h1, the steps, and each car deposit from the fleet', () => {
    show(<HowItWorks />)
    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1)
    expect(screen.getByRole('heading', { level: 1, name: /How it works/ })).toBeInTheDocument()
    for (const step of siteConfig.copy.steps) expect(screen.getByText(step.title)).toBeInTheDocument()
    for (const car of FLEET) {
      const row = screen.getByText(car.title).closest('div')
      expect(row).toHaveTextContent(money(car.depositDollars * 100))
    }
    expect(document.title).toContain('How it works')
  })

  it('Contact: one h1 and both numbers to call', () => {
    show(<Contact />)
    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1)
    for (const phone of siteConfig.phones) {
      expect(screen.getByRole('link', { name: `Call ${phone.display}` })).toBeInTheDocument()
    }
  })

  it('Privacy: clears what this device keeps, and says so', async () => {
    const user = userEvent.setup()
    const keys = [siteConfig.storageKeys.trips, siteConfig.storageKeys.details, siteConfig.storageKeys.trip]
    for (const key of keys) {
      window.localStorage.setItem(key, '[]')
      window.sessionStorage.setItem(key, '[]')
    }
    window.localStorage.setItem('unrelated', 'kept')
    show(<Privacy />)
    expect(screen.getByRole('status')).toHaveTextContent('')
    await user.click(screen.getByRole('button', { name: 'Clear this device' }))
    for (const key of keys) {
      expect(window.localStorage.getItem(key)).toBeNull()
      expect(window.sessionStorage.getItem(key)).toBeNull()
    }
    expect(window.localStorage.getItem('unrelated')).toBe('kept')
    expect(screen.getByRole('status')).toHaveTextContent('Cleared from this device.')
    window.localStorage.clear()
  })

  it('Not found: shows the address and the way back', () => {
    show(<NotFound />, '/nowhere-here')
    expect(screen.getByRole('heading', { level: 1 })).toBeInTheDocument()
    expect(screen.getByText('/nowhere-here')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /Cars/ })).toHaveAttribute('href', '/#cars')
  })
})
