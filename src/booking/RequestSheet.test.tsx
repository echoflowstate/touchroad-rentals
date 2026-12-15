import { act, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { ALERT_FIELDS } from '../shared/alert'
import { addDays } from '../shared/dates'
import { money } from '../shared/format'
import { quoteTrip, RANGE_PROBLEM_TEXT } from '../shared/state'
import type { PublicState } from '../shared/types'
import { siteConfig } from '../site.config'
import {
  apiError,
  baseState,
  findSent,
  CAR,
  createdFor,
  END,
  json,
  mockFetch,
  planTrip,
  REF,
  REQUEST_ID,
  renderSheet,
  START,
} from './testkit'

const DETAILS = { name: 'Sam Rivers', mobile: '2025550134', email: 'sam@example.com', note: 'Flight 123' }

type User = ReturnType<typeof userEvent.setup>

async function toYou(user: User) {
  await user.click(screen.getByRole('button', { name: 'Next' }))
  expect(screen.getByRole('heading', { name: 'Your details' })).toBeInTheDocument()
}

async function fillYou(user: User) {
  await user.type(screen.getByLabelText('Name'), DETAILS.name)
  await user.type(screen.getByLabelText('Mobile'), DETAILS.mobile)
  await user.type(screen.getByLabelText('Email'), DETAILS.email)
  await user.click(screen.getByRole('radio', { name: 'Venmo' }))
  await user.type(screen.getByLabelText('Note (optional)'), DETAILS.note)
}

async function toSend(user: User) {
  await toYou(user)
  await fillYou(user)
  await user.click(screen.getByRole('button', { name: 'Next' }))
  expect(screen.getByRole('heading', { name: 'Check and send' })).toBeInTheDocument()
}

function expectNotSent() {
  expect(screen.queryByRole('heading', { name: siteConfig.copy.sent })).toBeNull()
  expect(document.body.textContent).not.toContain(siteConfig.copy.sent)
  expect(screen.queryByText(/request sent/i)).toBeNull()
  expect(screen.queryByText(REF)).toBeNull()
}

function expectPlainFailure() {
  expect(screen.getByRole('heading', { name: 'Your request was not sent.' })).toBeInTheDocument()
  for (const phone of siteConfig.phones) {
    expect(screen.getByRole('link', { name: `Call ${phone.display}` })).toHaveAttribute('href', `tel:${phone.e164}`)
    expect(screen.getByRole('link', { name: `Text ${phone.display}` }).getAttribute('href')).toMatch(new RegExp(`^sms:\\${phone.e164}`))
  }
  expect(screen.getByRole('button', { name: 'Try again' })).toBeInTheDocument()
}

beforeEach(() => {
  planTrip()
})

afterEach(() => {
  vi.unstubAllGlobals()
  window.localStorage.clear()
  window.sessionStorage.clear()
})

describe('a successful send', () => {
  it('shows the sent copy and the reference, keeps the trip on this device, and posts the alert form', async () => {
    const api = mockFetch({})
    const user = userEvent.setup()
    renderSheet()
    await toSend(user)
    await user.click(screen.getByRole('button', { name: 'Send request' }))

    expect(await findSent()).toBeInTheDocument()
    expect(screen.getByText(REF)).toBeInTheDocument()

    const sentBody = JSON.parse(api.creates()[0].body)
    const quote = quoteTrip(baseState(), CAR, START, END, []).quote
    expect(sentBody).toMatchObject({ carId: CAR, start: START, end: END, spot: 'vps', payRest: 'venmo', shownTotal: quote.total, website: '' })

    const trips = JSON.parse(window.localStorage.getItem(siteConfig.storageKeys.trips) ?? '[]')
    expect(trips).toHaveLength(1)
    expect(Object.keys(trips[0]).sort()).toEqual(['carId', 'createdAt', 'deposit', 'email', 'end', 'id', 'ref', 'spot', 'start', 'total'])
    expect(trips[0]).toMatchObject({ id: REQUEST_ID, ref: REF, carId: CAR, start: START, end: END, spot: 'vps', total: quote.total, deposit: quote.deposit, email: DETAILS.email })

    expect(api.alerts()).toHaveLength(1)
    const form = new URLSearchParams(api.alerts()[0].body)
    expect(Array.from(form.keys())).toEqual([...ALERT_FIELDS])
    expect(form.get('form-name')).toBe(siteConfig.alertForm.name)
    expect(form.get('ref')).toBe(REF)
    expect(form.get('total')).toBe(money(quote.total))
    expect(form.get('note')).toBe(DETAILS.note)
    const alertInit = api.fn.mock.calls.find(([url]) => url === '/')?.[1]
    expect(alertInit?.headers).toEqual({ 'Content-Type': 'application/x-www-form-urlencoded' })
  })

  it('offers "Text us too" to the first phone with the ready-made text, and a link to Trips', async () => {
    mockFetch({})
    const user = userEvent.setup()
    renderSheet()
    await toSend(user)
    await user.click(screen.getByRole('button', { name: 'Send request' }))
    const text = await screen.findByRole('link', { name: 'Text us too' })
    const href = text.getAttribute('href') ?? ''
    expect(href.startsWith(`sms:${siteConfig.phones[0].e164}?&body=`)).toBe(true)
    expect(decodeURIComponent(href)).toContain(`Ref ${REF}`)
    expect(screen.getByRole('link', { name: 'See your trips' })).toHaveAttribute('href', '/trips')
    for (const step of siteConfig.copy.steps.filter((s) => s.n >= 2)) expect(screen.getByText(step.title)).toBeInTheDocument()
  })

  it('still shows sent when the alert form post fails', async () => {
    const api = mockFetch({ alert: () => Promise.reject(new TypeError('offline')) })
    const user = userEvent.setup()
    renderSheet()
    await toSend(user)
    await user.click(screen.getByRole('button', { name: 'Send request' }))
    expect(await findSent()).toBeInTheDocument()
    expect(api.alerts()).toHaveLength(1)
    expect(window.localStorage.getItem(siteConfig.storageKeys.trips)).toContain(REQUEST_ID)
  })

  it('still shows sent when the alert form answers with an error status', async () => {
    mockFetch({ alert: () => new Response('', { status: 500 }) })
    const user = userEvent.setup()
    renderSheet()
    await toSend(user)
    await user.click(screen.getByRole('button', { name: 'Send request' }))
    expect(await findSent()).toBeInTheDocument()
  })
})

describe('a failed send', () => {
  const cases: [string, () => Response | Promise<Response>][] = [
    ['a network error', () => Promise.reject(new TypeError('Failed to fetch'))],
    ['409 DATES_TAKEN', () => apiError('DATES_TAKEN', 409)],
    ['409 TOTAL_MISMATCH', () => apiError('TOTAL_MISMATCH', 409)],
    ['500', () => new Response('oops', { status: 500 })],
    ['a 201 without a reference', () => json({ status: 'requested' }, 201)],
  ]

  it.each(cases)('never shows sent after %s, and says so plainly with call and text links', async (_label, create) => {
    const api = mockFetch({ create: () => create() })
    const user = userEvent.setup()
    renderSheet()
    await toSend(user)
    await user.click(screen.getByRole('button', { name: 'Send request' }))
    expect(await screen.findByRole('heading', { name: 'Your request was not sent.' })).toBeInTheDocument()
    expectPlainFailure()
    expectNotSent()
    expect(api.alerts()).toHaveLength(0)
    expect(window.localStorage.getItem(siteConfig.storageKeys.trips)).toBeNull()
  })

  it('says why in plain words', async () => {
    mockFetch({ create: () => apiError('DATES_TAKEN', 409) })
    const user = userEvent.setup()
    renderSheet()
    await toSend(user)
    await user.click(screen.getByRole('button', { name: 'Send request' }))
    expect(await screen.findByText(/just taken on some of these dates/)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Change dates' })).toBeInTheDocument()
  })

  it('keeps the typed details for Try again', async () => {
    let fail = true
    const api = mockFetch({ create: () => (fail ? apiError('SERVER', 500) : json(createdFor(baseState()), 201)) })
    const user = userEvent.setup()
    renderSheet()
    await toSend(user)
    await user.click(screen.getByRole('button', { name: 'Send request' }))
    await screen.findByRole('heading', { name: 'Your request was not sent.' })
    await user.click(screen.getByRole('button', { name: 'Try again' }))
    expect(screen.getByRole('heading', { name: 'Check and send' })).toBeInTheDocument()
    expect(screen.getByText(DETAILS.name)).toBeInTheDocument()
    expect(screen.getByText(DETAILS.email)).toBeInTheDocument()
    fail = false
    await user.click(screen.getByRole('button', { name: 'Send request' }))
    expect(await findSent()).toBeInTheDocument()
    expect(api.creates()).toHaveLength(2)
  })

  it('takes an INVALID field back to its step and shows the reason there', async () => {
    let fail = true
    mockFetch({ create: () => (fail ? apiError('INVALID', 400, 'Enter a mobile number we can text.', 'mobile') : json(createdFor(baseState()), 201)) })
    const user = userEvent.setup()
    renderSheet()
    await toSend(user)
    await user.click(screen.getByRole('button', { name: 'Send request' }))
    expect(await screen.findByText(/Check your mobile number/)).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Try again' }))
    expect(screen.getByRole('heading', { name: 'Your details' })).toBeInTheDocument()
    expect(screen.getByLabelText('Mobile')).toHaveAttribute('aria-invalid', 'true')
    fail = false
  })
})

describe('the check before sending', () => {
  it('stops and shows the new total when the price moved since it was shown', async () => {
    const before = baseState()
    const after: PublicState = structuredClone(before)
    after.cars[CAR].basePrice += 1_000
    const api = mockFetch({ state: (n) => (n === 0 ? before : after) })
    const user = userEvent.setup()
    renderSheet()
    await toSend(user)
    await user.click(screen.getByRole('button', { name: 'Send request' }))
    const from = quoteTrip(before, CAR, START, END).quote.total
    const to = quoteTrip(after, CAR, START, END).quote.total
    expect(await screen.findByText(`The total changed from ${money(from)} to ${money(to)}.`)).toBeInTheDocument()
    expect(api.creates()).toHaveLength(0)
    expectNotSent()

    await user.click(screen.getByRole('button', { name: 'Send request' }))
    expect(await findSent()).toBeInTheDocument()
    expect(JSON.parse(api.creates()[0].body).shownTotal).toBe(to)
  })

  it('stops when the dates were taken meanwhile', async () => {
    const before = baseState()
    const after: PublicState = structuredClone(before)
    after.cars[CAR].taken = [START]
    const api = mockFetch({ state: (n) => (n === 0 ? before : after) })
    const user = userEvent.setup()
    renderSheet()
    await toSend(user)
    await user.click(screen.getByRole('button', { name: 'Send request' }))
    expect(await screen.findByText(RANGE_PROBLEM_TEXT.DATES_TAKEN)).toBeInTheDocument()
    expect(api.creates()).toHaveLength(0)
    expect(screen.getByRole('button', { name: 'Send request' })).toBeDisabled()
  })
})

describe('validation on the You step', () => {
  it('blocks Next and announces every error', async () => {
    mockFetch({})
    const user = userEvent.setup()
    renderSheet()
    await toYou(user)
    await user.click(screen.getByRole('button', { name: 'Next' }))
    expect(screen.getByRole('heading', { name: 'Your details' })).toBeInTheDocument()
    const alerts = screen.getAllByRole('alert').map((a) => a.textContent)
    expect(alerts).toEqual(
      expect.arrayContaining(['Enter your name.', 'Enter a mobile number we can text.', 'Enter an email address.', 'Choose how you will pay the rest.']),
    )
    expect(screen.getByLabelText('Name')).toHaveFocus()
    expect(screen.getByLabelText('Email')).toHaveAttribute('aria-invalid', 'true')
  })

  it('shows a field error on blur, and clears it once the field is right', async () => {
    mockFetch({})
    const user = userEvent.setup()
    renderSheet()
    await toYou(user)
    await user.type(screen.getByLabelText('Email'), 'sam@')
    expect(screen.queryByText('Enter an email address.')).toBeNull()
    await user.tab()
    expect(screen.getByRole('alert')).toHaveTextContent('Enter an email address.')
    await user.type(screen.getByLabelText('Email'), 'example.com')
    expect(screen.queryByText('Enter an email address.')).toBeNull()
  })

  it('lets valid details through to the Send step', async () => {
    mockFetch({})
    const user = userEvent.setup()
    renderSheet()
    await toSend(user)
    expect(screen.queryAllByRole('alert')).toHaveLength(0)
  })
})

describe('remembered details', () => {
  it('keeps name, mobile, email and payRest on this device, never the note', async () => {
    mockFetch({})
    const user = userEvent.setup()
    renderSheet()
    await toSend(user)
    const raw = window.localStorage.getItem(siteConfig.storageKeys.details) ?? ''
    expect(JSON.parse(raw)).toEqual({ name: DETAILS.name, mobile: DETAILS.mobile, email: DETAILS.email, payRest: 'venmo' })
    expect(raw).not.toContain(DETAILS.note)
  })

  it('fills the form from this device, and "Clear my details" wipes them', async () => {
    window.localStorage.setItem(
      siteConfig.storageKeys.details,
      JSON.stringify({ name: DETAILS.name, mobile: DETAILS.mobile, email: DETAILS.email, payRest: 'zelle' }),
    )
    mockFetch({})
    const user = userEvent.setup()
    renderSheet()
    await toYou(user)
    expect(screen.getByLabelText('Name')).toHaveValue(DETAILS.name)
    expect(screen.getByLabelText('Email')).toHaveValue(DETAILS.email)
    expect(screen.getByRole('radio', { name: 'Zelle' })).toBeChecked()

    await user.click(screen.getByRole('button', { name: 'Clear my details' }))
    expect(window.localStorage.getItem(siteConfig.storageKeys.details)).toBeNull()
    expect(screen.getByLabelText('Name')).toHaveValue('')
    expect(screen.getByLabelText('Email')).toHaveValue('')
    expect(screen.getByRole('radio', { name: 'Zelle' })).not.toBeChecked()
    expect(screen.getByRole('status')).toHaveTextContent('cleared')
    expect(screen.queryByRole('button', { name: 'Clear my details' })).toBeNull()
  })
})

describe('keyboard and the honeypot', () => {
  it('moves on with Enter and focuses each step heading', async () => {
    mockFetch({})
    const user = userEvent.setup()
    renderSheet()
    await toYou(user)
    expect(screen.getByRole('heading', { name: 'Your details' })).toHaveFocus()
    await user.click(screen.getByLabelText('Name'))
    await user.keyboard('Sam{Enter}')
    expect(screen.getByLabelText('Mobile')).toHaveFocus()
    await user.keyboard('2025550134{Enter}')
    expect(screen.getByLabelText('Email')).toHaveFocus()
  })

  it('carries a hidden website field that is sent as website', async () => {
    const api = mockFetch({})
    const user = userEvent.setup()
    const { baseElement } = renderSheet()
    await toYou(user)
    const trap = baseElement.querySelector('input[name="website"]') as HTMLInputElement
    expect(trap).toHaveAttribute('tabindex', '-1')
    expect(trap).toHaveAttribute('autocomplete', 'off')
    expect(trap).toHaveAttribute('aria-hidden', 'true')
    await act(async () => {
      trap.focus()
    })
    await user.type(trap, 'x')
    await fillYou(user)
    await user.click(screen.getByRole('button', { name: 'Next' }))
    await user.click(screen.getByRole('button', { name: 'Send request' }))
    await findSent()
    expect(JSON.parse(api.creates()[0]?.body ?? '{}').website).toBe('x')
  })
})

describe('the Trip step', () => {
  it('shows the car, both spots with the Palm Street note, and only the add-ons this car offers', async () => {
    mockFetch({})
    renderSheet()
    const sheet = screen.getByRole('dialog')
    expect(within(sheet).getAllByText('2024 Ford Explorer ST-Line').length).toBeGreaterThan(0)
    for (const spot of siteConfig.spots) expect(within(sheet).getByRole('radio', { name: new RegExp(spot.name.replace(/[()]/g, '\\$&')) })).toBeInTheDocument()
    expect(within(sheet).getByText(siteConfig.spots[1].note as string)).toBeInTheDocument()
    expect(within(sheet).queryByRole('checkbox', { name: /Prepaid refuel/ })).toBeNull()
    expect(within(sheet).getByText(siteConfig.copy.addOnsNote)).toBeInTheDocument()
  })

  it('shows the problem in words and never a $0 total when the dates are not a trip', async () => {
    window.sessionStorage.setItem(siteConfig.storageKeys.trip, JSON.stringify({ start: START, end: addDays(START, 120), spot: 'vps', addOns: [] }))
    mockFetch({})
    renderSheet()
    const sheet = screen.getByRole('dialog')
    expect(within(sheet).getByRole('alert')).toHaveTextContent(RANGE_PROBLEM_TEXT.TOO_LONG)
    expect(sheet.textContent).not.toMatch(/\$0\b/)
    expect(sheet.textContent).not.toMatch(/\b0 days\b/)
    expect(within(sheet).getByText('Change dates to see a total')).toBeInTheDocument()
    expect(within(sheet).getByRole('button', { name: 'Next' })).toBeDisabled()
  })

  it('asks the car page to change dates', async () => {
    mockFetch({})
    const onChangeDates = vi.fn()
    const user = userEvent.setup()
    renderSheet({ onChangeDates })
    await user.click(screen.getByRole('button', { name: 'Change dates' }))
    expect(onChangeDates).toHaveBeenCalledTimes(1)
  })
})
