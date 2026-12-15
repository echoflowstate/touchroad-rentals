import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { FLEET, FLOOR_DEFAULT_PCT } from '../data/fleet'
import { money } from '../shared/format'
import type { CarPatch } from '../shared/api'
import { PAUSED_HINT } from './Cars'
import { mockApi, renderOwner, signedInRoutes, stateFor } from './test/kit'

afterEach(() => {
  vi.unstubAllGlobals()
})

const MIRAGE = FLEET.find((c) => c.id === 'mirage-2023')!

function carRoutes() {
  const state = stateFor()
  return {
    ...signedInRoutes(state, []),
    [`PATCH /api/owner/cars/${MIRAGE.id}`]: (call: { body: unknown }) => ({
      body: { car: { ...state.cars[MIRAGE.id], ...(call.body as CarPatch) } },
    }),
  }
}

describe('cars', () => {
  it('lists every car with its live settings', async () => {
    mockApi(carRoutes())
    renderOwner('/owner/cars')
    for (const car of FLEET) expect(await screen.findByRole('form', { name: car.title })).toBeInTheDocument()
    const form = screen.getByRole('form', { name: MIRAGE.title })
    expect(within(form).getByLabelText('Base price a day')).toHaveValue(String(MIRAGE.basePriceDollars))
    expect(within(form).getByText(new RegExp(`Default ${FLOOR_DEFAULT_PCT}% of base: \\${money(Math.round(MIRAGE.basePriceDollars * FLOOR_DEFAULT_PCT))}`))).toBeInTheDocument()
    expect(within(form).getAllByRole('radio').map((r) => r.parentElement?.textContent)).toEqual(['$100', '$150'])
    expect(within(form).getByRole('switch', { name: 'Paused' })).toHaveAccessibleDescription(PAUSED_HINT)
  })

  it('sends prices in cents and the deposit as 100 or 150', async () => {
    const user = userEvent.setup()
    const api = mockApi(carRoutes())
    renderOwner('/owner/cars')
    const form = await screen.findByRole('form', { name: MIRAGE.title })
    const save = within(form).getByRole('button', { name: 'No changes' })
    expect(save).toBeDisabled()

    const base = within(form).getByLabelText('Base price a day')
    await user.clear(base)
    await user.type(base, '35')
    const floor = within(form).getByLabelText('Floor a day')
    await user.clear(floor)
    await user.type(floor, '15.75')
    await user.click(within(form).getByLabelText('$150'))
    await user.click(within(form).getByRole('switch', { name: 'Paused' }))
    await user.click(within(form).getByRole('button', { name: 'Save' }))

    await waitFor(() => expect(api.sent('PATCH', `/api/owner/cars/${MIRAGE.id}`)).toHaveLength(1))
    expect(api.sent('PATCH', `/api/owner/cars/${MIRAGE.id}`)[0].body).toEqual({
      basePrice: 3500,
      floor: 1575,
      deposit: 150,
      paused: true,
    })
    expect(await within(form).findByRole('button', { name: 'Saved' })).toBeDisabled()
    expect(within(form).getByText('Paused', { selector: 'p' })).toBeInTheDocument()
  })

  it('refuses a price that is not in dollars and sends nothing', async () => {
    const user = userEvent.setup()
    const api = mockApi(carRoutes())
    renderOwner('/owner/cars')
    const form = await screen.findByRole('form', { name: MIRAGE.title })
    const base = within(form).getByLabelText('Base price a day')
    await user.clear(base)
    await user.type(base, '3x')
    await user.click(within(form).getByRole('button', { name: 'Save' }))
    expect(await within(form).findByText('Enter a price in dollars.')).toBeInTheDocument()
    expect(base).toHaveAttribute('aria-invalid', 'true')
    expect(api.sent('PATCH', `/api/owner/cars/${MIRAGE.id}`)).toHaveLength(0)
  })

  it('fills the default floor on Use it', async () => {
    const user = userEvent.setup()
    mockApi(carRoutes())
    renderOwner('/owner/cars')
    const form = await screen.findByRole('form', { name: MIRAGE.title })
    const base = within(form).getByLabelText('Base price a day')
    await user.clear(base)
    await user.type(base, '40')
    await user.click(within(form).getByRole('button', { name: 'Use it' }))
    expect(within(form).getByLabelText('Floor a day')).toHaveValue('18')
  })
})
