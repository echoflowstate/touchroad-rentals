import { act, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import Trips from '../pages/Trips'
import { depositLink } from '../shared/messages'
import { siteConfig } from '../site.config'
import type { StoredTrip } from './device'
import { apiError, CAR, END, idOf, json, mockFetch, START, statusOf } from './testkit'
import { FAST_POLL_MS } from './tripStatus'

const EMAIL = 'sam@example.com'

function stored(id: string, ref: string, deposit = 15_000, createdAt = '2026-12-01T10:00:00.000Z'): StoredTrip {
  return { id, ref, carId: CAR, start: START, end: END, spot: 'vps', total: 16_200, deposit, email: EMAIL, createdAt }
}

function seed(trips: StoredTrip[]) {
  window.localStorage.setItem(siteConfig.storageKeys.trips, JSON.stringify(trips))
}

function renderTrips(path = '/trips') {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/trips" element={<Trips />} />
      </Routes>
    </MemoryRouter>,
  )
}

function card(ref: string): HTMLElement {
  const el = screen.getByText(ref).closest('article')
  if (!el) throw new Error(`no card for ${ref}`)
  return el
}

afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
  window.localStorage.clear()
})

describe('Trips', () => {
  const ids = { requested: idOf('a'), confirmed: idOf('b'), paid: idOf('c'), declined: idOf('d'), gone: idOf('e'), small: idOf('f') }

  it('shows each status as it stands on the server', async () => {
    seed([
      stored(ids.requested, 'TR-AAAAA'),
      stored(ids.confirmed, 'TR-BBBBB'),
      stored(ids.paid, 'TR-CCCCC'),
      stored(ids.declined, 'TR-DDDDD'),
      stored(ids.gone, 'TR-EEEEE'),
    ])
    mockFetch({
      status: (id) => {
        if (id === ids.requested) return json(statusOf(id, 'requested'))
        if (id === ids.confirmed) return json(statusOf(id, 'confirmed'))
        if (id === ids.paid) return json(statusOf(id, 'paid'))
        if (id === ids.declined) return json(statusOf(id, 'declined'))
        return apiError('NOT_FOUND', 404)
      },
    })
    renderTrips()

    expect(await within(card('TR-AAAAA')).findByText('Requested')).toBeInTheDocument()
    expect(within(card('TR-AAAAA')).queryByRole('link', { name: /Pay deposit/ })).toBeNull()

    expect(await within(card('TR-BBBBB')).findByText('Confirmed')).toBeInTheDocument()
    expect(within(card('TR-BBBBB')).getByRole('link', { name: /Pay deposit/ })).toBeInTheDocument()
    expect(within(card('TR-BBBBB')).getByText(siteConfig.copy.paying)).toBeInTheDocument()

    expect(await within(card('TR-CCCCC')).findByText('Deposit paid')).toBeInTheDocument()
    expect(within(card('TR-CCCCC')).queryByRole('link', { name: /Pay deposit/ })).toBeNull()

    const declined = card('TR-DDDDD')
    expect(await within(declined).findByText('Declined')).toBeInTheDocument()
    for (const phone of siteConfig.phones) {
      expect(within(declined).getByRole('link', { name: `Call ${phone.display}` })).toHaveAttribute('href', `tel:${phone.e164}`)
      expect(within(declined).getByRole('link', { name: `Text ${phone.display}` })).toHaveAttribute('href', `sms:${phone.e164}`)
    }

    expect(await within(card('TR-EEEEE')).findByText('This request is no longer on file')).toBeInTheDocument()
  })

  it('links Pay deposit to the payment link for that amount, with the request id and email', async () => {
    seed([stored(ids.confirmed, 'TR-BBBBB', 15_000), stored(ids.small, 'TR-FFFFF', 10_000, '2026-12-02T10:00:00.000Z')])
    mockFetch({ status: (id) => json(statusOf(id, 'confirmed', id === ids.small ? 10_000 : 15_000)) })
    renderTrips()

    const big = await within(card('TR-BBBBB')).findByRole('link', { name: 'Pay deposit $150' })
    expect(big).toHaveAttribute('href', depositLink(150, ids.confirmed, EMAIL))
    const url = new URL(big.getAttribute('href') ?? '')
    expect(`${url.origin}${url.pathname}`).toBe(siteConfig.depositLinks[150])
    expect(url.searchParams.get('client_reference_id')).toBe(ids.confirmed)
    expect(url.searchParams.get('prefilled_email')).toBe(EMAIL)

    const small = await within(card('TR-FFFFF')).findByRole('link', { name: 'Pay deposit $100' })
    const smallUrl = new URL(small.getAttribute('href') ?? '')
    expect(`${smallUrl.origin}${smallUrl.pathname}`).toBe(siteConfig.depositLinks[100])
    expect(smallUrl.searchParams.get('client_reference_id')).toBe(ids.small)
  })

  it('removes a request that is no longer on file', async () => {
    seed([stored(ids.gone, 'TR-EEEEE')])
    mockFetch({ status: () => apiError('NOT_FOUND', 404) })
    const user = userEvent.setup()
    renderTrips()
    await screen.findByText('This request is no longer on file')
    await user.click(screen.getByRole('button', { name: 'Remove' }))
    expect(screen.queryByText('TR-EEEEE')).toBeNull()
    expect(window.localStorage.getItem(siteConfig.storageKeys.trips)).toBeNull()
  })

  it('shows the checking message after the payment page until the confirmed trip turns paid', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true })
    seed([stored(ids.confirmed, 'TR-BBBBB')])
    let state: 'confirmed' | 'paid' = 'confirmed'
    const api = mockFetch({ status: (id) => json(statusOf(id, state)) })
    renderTrips('/trips?deposit=done')

    expect(screen.getByText(siteConfig.copy.tripsDepositReturn)).toBeInTheDocument()
    await screen.findByText('Confirmed')
    const before = api.calls.length

    await act(async () => {
      await vi.advanceTimersByTimeAsync(FAST_POLL_MS)
    })
    expect(api.calls.length).toBeGreaterThan(before)
    expect(screen.getByText(siteConfig.copy.tripsDepositReturn)).toBeInTheDocument()

    state = 'paid'
    await act(async () => {
      await vi.advanceTimersByTimeAsync(FAST_POLL_MS)
    })
    expect(await screen.findByText('Deposit paid')).toBeInTheDocument()
    expect(screen.queryByText(siteConfig.copy.tripsDepositReturn)).toBeNull()
  })

  it('does not show the checking message without ?deposit=done', async () => {
    seed([stored(ids.confirmed, 'TR-BBBBB')])
    mockFetch({ status: (id) => json(statusOf(id, 'confirmed')) })
    renderTrips()
    await screen.findByText('Confirmed')
    expect(screen.queryByText(siteConfig.copy.tripsDepositReturn)).toBeNull()
  })

  it('shows a guide sign to the cars when this device has no trips', () => {
    mockFetch({})
    renderTrips()
    expect(screen.getByText('See the cars')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Clear this device' })).toBeNull()
  })

  it('clears this device only after a confirm step', async () => {
    seed([stored(ids.requested, 'TR-AAAAA')])
    window.localStorage.setItem(siteConfig.storageKeys.details, JSON.stringify({ name: 'Sam', mobile: '', email: '', payRest: '' }))
    mockFetch({ status: (id) => json(statusOf(id, 'requested')) })
    const user = userEvent.setup()
    renderTrips()
    await screen.findByText('Requested')

    await user.click(screen.getByRole('button', { name: 'Clear this device' }))
    expect(window.localStorage.getItem(siteConfig.storageKeys.trips)).not.toBeNull()
    const ask = screen.getByRole('group')
    await user.click(within(ask).getByRole('button', { name: 'Keep them' }))
    expect(window.localStorage.getItem(siteConfig.storageKeys.trips)).not.toBeNull()

    await user.click(screen.getByRole('button', { name: 'Clear this device' }))
    await user.click(within(screen.getByRole('group')).getByRole('button', { name: 'Clear this device' }))
    expect(window.localStorage.getItem(siteConfig.storageKeys.trips)).toBeNull()
    expect(window.localStorage.getItem(siteConfig.storageKeys.details)).toBeNull()
    expect(screen.queryByText('TR-AAAAA')).toBeNull()
    expect(screen.getByText('See the cars')).toBeInTheDocument()
  })
})
