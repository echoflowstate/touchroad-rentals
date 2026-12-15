import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { FLEET } from '../data/fleet'
import { eachDay } from '../shared/dates'
import type { DaysBody } from '../shared/api'
import type { PublicState } from '../shared/types'
import { FREE_REQUEST_DAYS } from './Calendar'
import { makeRequest, mockApi, renderOwner, signedInRoutes, stateFor, TODAY, type Customer } from './test/kit'

const JO: Customer = { name: 'Jo Park', mobile: '(555) 010-0199', email: 'jo@example.com', note: '' }
const CAR = FLEET[0].id

afterEach(() => {
  vi.unstubAllGlobals()
})

/** The server's answer to a days call: her marks after the change. */
function daysServer(state: PublicState) {
  return (call: { body: unknown }) => {
    const body = call.body as DaysBody
    const car = state.cars[body.carId]
    const taken = new Set(car.taken)
    const prices = { ...car.prices }
    for (const d of body.dates) {
      if (body.action === 'taken') taken.add(d)
      if (body.action === 'free') taken.delete(d)
      if (body.action === 'price' && body.price !== undefined) prices[d] = body.price
      if (body.action === 'base') delete prices[d]
    }
    return { body: { carId: body.carId, taken: [...taken].sort(), prices } }
  }
}

async function openPlanner(state: PublicState, requests = [] as ReturnType<typeof makeRequest>[]) {
  const api = mockApi({ ...signedInRoutes(state, requests), 'POST /api/owner/days': daysServer(state) })
  const view = renderOwner('/owner/calendar')
  await screen.findByRole('grid', { name: /Planner/ })
  const cell = (row: number, col: number) => {
    const el = view.container.querySelector<HTMLElement>(`[data-r="${row}"][data-c="${col}"]`)
    if (!el) throw new Error(`no cell ${row},${col}`)
    return el
  }
  return { api, cell }
}

describe('the planner', () => {
  it('starts today and shows each day with its price', async () => {
    const state = stateFor(TODAY, (s) => {
      s.cars[CAR].prices['2027-03-02'] = 7000
    })
    const { cell } = await openPlanner(state)
    expect(screen.getByRole('columnheader', { name: 'Today, Mon, Mar 1' })).toBeInTheDocument()
    expect(cell(0, 0)).toHaveTextContent('$54')
    expect(cell(0, 0)).toHaveAccessibleName('Mon, Mar 1, $54, free')
    expect(cell(0, 1)).toHaveAccessibleName('Tue, Mar 2, $70 your price, free')
  })

  it('tells her marks from request days and request-only days', async () => {
    const held = makeRequest(JO, { carId: CAR, status: 'confirmed', start: '2027-03-05', end: '2027-03-06' })
    const asked = makeRequest(JO, { carId: CAR, status: 'requested', start: '2027-03-09', end: '2027-03-09' })
    const state = stateFor(TODAY, (s) => {
      s.cars[CAR].taken = ['2027-03-03', ...eachDay(held.start, held.end)]
    })
    const { cell } = await openPlanner(state, [held, asked])
    expect(cell(0, 2)).toHaveAccessibleName(/taken, your mark$/)
    expect(cell(0, 4)).toHaveAccessibleName(new RegExp(`taken by ${held.ref}, confirmed$`))
    expect(cell(0, 4)).toHaveAttribute('title', `${held.ref}, confirmed`)
    expect(cell(0, 8)).toHaveAccessibleName(new RegExp(`free, requested in ${asked.ref}$`))
  })

  it('selects days by tap and marks them taken with the right body', async () => {
    const user = userEvent.setup()
    const state = stateFor()
    const { api, cell } = await openPlanner(state)
    await user.click(cell(0, 2))
    await user.click(cell(0, 3))
    await user.click(cell(0, 4))
    expect(cell(0, 3)).toHaveAttribute('aria-selected', 'true')
    expect(screen.getByRole('region', { name: 'Selected days' })).toHaveTextContent('3 days, Mar 3 to Mar 5')
    await user.click(screen.getByRole('button', { name: 'Taken' }))
    await waitFor(() => expect(api.sent('POST', '/api/owner/days')).toHaveLength(1))
    expect(api.sent('POST', '/api/owner/days')[0].body).toEqual({
      carId: CAR,
      dates: ['2027-03-03', '2027-03-04', '2027-03-05'],
      action: 'taken',
    })
    await waitFor(() => expect(cell(0, 3)).toHaveAccessibleName(/taken, your mark$/))
    expect(screen.queryByRole('region', { name: 'Selected days' })).toBeNull()
  })

  it('shows the tapped day in the action bar, where the bar cannot hide it', async () => {
    const user = userEvent.setup()
    const held = makeRequest(JO, { carId: CAR, status: 'confirmed', start: '2027-03-05', end: '2027-03-06' })
    const { cell } = await openPlanner(stateFor(TODAY, (s) => (s.cars[CAR].taken = ['2027-03-05', '2027-03-06'])), [held])
    expect(screen.getByText(/Tap a day to see it here/)).toBeInTheDocument()
    await user.click(cell(0, 4))
    const bar = screen.getByRole('region', { name: 'Selected days' })
    expect(bar).toHaveTextContent(`Fri, Mar 5: $54, taken by ${held.ref}, confirmed.`)
    expect(screen.queryByText(/Tap a day to see it here/)).toBeNull()
  })

  it('keeps the selection to one car: a tap on another row starts over', async () => {
    const user = userEvent.setup()
    const { cell } = await openPlanner(stateFor())
    await user.click(cell(0, 1))
    await user.click(cell(2, 5))
    expect(cell(0, 1)).toHaveAttribute('aria-selected', 'false')
    expect(cell(2, 5)).toHaveAttribute('aria-selected', 'true')
    await user.click(cell(2, 5))
    expect(screen.queryByRole('region', { name: 'Selected days' })).toBeNull()
  })

  it('selects a range with shift-click', async () => {
    const user = userEvent.setup()
    const { api, cell } = await openPlanner(stateFor())
    await user.click(cell(1, 2))
    await user.keyboard('{Shift>}')
    await user.click(cell(1, 6))
    await user.keyboard('{/Shift}')
    await user.click(screen.getByRole('button', { name: 'Free' }))
    await waitFor(() => expect(api.sent('POST', '/api/owner/days')).toHaveLength(1))
    expect(api.sent('POST', '/api/owner/days')[0].body).toEqual({
      carId: FLEET[1].id,
      dates: eachDay('2027-03-03', '2027-03-07'),
      action: 'free',
    })
  })

  it('selects with the arrow keys and Space', async () => {
    const user = userEvent.setup()
    const { api, cell } = await openPlanner(stateFor())
    cell(0, 0).focus()
    await user.keyboard('{ArrowDown}{ArrowRight}{ArrowRight} ')
    expect(cell(1, 2)).toHaveFocus()
    expect(cell(1, 2)).toHaveAttribute('aria-selected', 'true')
    await user.keyboard('{Shift>}{ArrowRight}{/Shift}')
    await user.click(screen.getByRole('button', { name: 'Base price' }))
    await waitFor(() => expect(api.sent('POST', '/api/owner/days')).toHaveLength(1))
    expect(api.sent('POST', '/api/owner/days')[0].body).toEqual({
      carId: FLEET[1].id,
      dates: ['2027-03-03', '2027-03-04'],
      action: 'base',
    })
  })

  it('sets a price in dollars and sends cents', async () => {
    const user = userEvent.setup()
    const { api, cell } = await openPlanner(stateFor())
    await user.click(cell(3, 10))
    await user.click(cell(3, 11))
    await user.click(screen.getByRole('button', { name: 'Set price' }))
    const field = screen.getByLabelText('Day price')
    expect(field).toHaveValue('32')
    await user.clear(field)
    await user.type(field, '41.50')
    await user.click(screen.getByRole('button', { name: 'Set' }))
    await waitFor(() => expect(api.sent('POST', '/api/owner/days')).toHaveLength(1))
    expect(api.sent('POST', '/api/owner/days')[0].body).toEqual({
      carId: FLEET[3].id,
      dates: ['2027-03-11', '2027-03-12'],
      action: 'price',
      price: 4150,
    })
    await waitFor(() => expect(cell(3, 10)).toHaveAccessibleName(/\$41\.50 your price/))
  })

  it('refuses a price outside the limits and sends nothing', async () => {
    const user = userEvent.setup()
    const { api, cell } = await openPlanner(stateFor())
    await user.click(cell(0, 1))
    await user.click(screen.getByRole('button', { name: 'Set price' }))
    const field = screen.getByLabelText('Day price')
    await user.clear(field)
    await user.type(field, '0')
    await user.click(screen.getByRole('button', { name: 'Set' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Enter a price from $1 to $1,000.')
    expect(api.sent('POST', '/api/owner/days')).toHaveLength(0)
  })

  it('cannot free request days: it says how, and sends nothing for them', async () => {
    const user = userEvent.setup()
    const held = makeRequest(JO, { carId: CAR, status: 'paid', start: '2027-03-05', end: '2027-03-07' })
    const state = stateFor(TODAY, (s) => {
      s.cars[CAR].taken = eachDay(held.start, held.end)
    })
    const { api, cell } = await openPlanner(state, [held])
    await user.click(cell(0, 5))
    await user.click(screen.getByRole('button', { name: 'Free' }))
    expect(await screen.findByRole('alert')).toHaveTextContent(FREE_REQUEST_DAYS)
    expect(FREE_REQUEST_DAYS).toBe('Decline or delete the request to free these days.')
    expect(api.sent('POST', '/api/owner/days')).toHaveLength(0)
  })

  it('frees her own marks in a mixed selection and keeps the request days', async () => {
    const user = userEvent.setup()
    const held = makeRequest(JO, { carId: CAR, status: 'confirmed', start: '2027-03-05', end: '2027-03-05' })
    const state = stateFor(TODAY, (s) => {
      s.cars[CAR].taken = ['2027-03-03', '2027-03-05']
    })
    const { api, cell } = await openPlanner(state, [held])
    await user.click(cell(0, 2))
    await user.click(cell(0, 4))
    await user.click(screen.getByRole('button', { name: 'Free' }))
    await waitFor(() => expect(api.sent('POST', '/api/owner/days')).toHaveLength(1))
    expect(api.sent('POST', '/api/owner/days')[0].body).toEqual({ carId: CAR, dates: ['2027-03-03'], action: 'free' })
    expect(await screen.findByRole('alert')).toHaveTextContent(FREE_REQUEST_DAYS)
    expect(cell(0, 4)).toHaveAttribute('aria-selected', 'true')
    expect(cell(0, 2)).toHaveAccessibleName(/, free$/)
  })

  it('keeps the page light: only the days near the screen are drawn', async () => {
    const { cell } = await openPlanner(stateFor())
    expect(cell(0, 0)).toBeInTheDocument()
    expect(document.querySelectorAll('[role="gridcell"]').length).toBeLessThan(FLEET.length * 60)
    expect(screen.getByRole('grid')).toHaveAttribute('aria-colcount', '367')
  })
})
