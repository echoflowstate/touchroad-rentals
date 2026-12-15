import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { getCar } from '../data/fleet'
import { addDays } from '../shared/dates'
import { money } from '../shared/format'
import { quote } from '../shared/pricing'
import { DEFAULT_RULES } from '../shared/rules'
import type { DiscountRules } from '../shared/types'
import { mockApi, renderOwner, signedInRoutes, stateFor, TODAY } from './test/kit'

afterEach(() => {
  vi.unstubAllGlobals()
})

function rulesRoutes(rules: DiscountRules = DEFAULT_RULES) {
  const state = stateFor(TODAY, (s) => {
    s.rules = rules
  })
  return {
    ...signedInRoutes(state, []),
    'PUT /api/owner/rules': (call: { body: unknown }) => ({ body: { rules: call.body } }),
  }
}

function tier(name: string) {
  const item = screen.getByRole('heading', { level: 3, name }).closest('li')
  if (!item) throw new Error(name)
  return item
}

describe('rules', () => {
  it('shows each tier under its fixed name and the gap deal', async () => {
    mockApi(rulesRoutes())
    renderOwner('/owner/rules')
    await screen.findByRole('heading', { level: 1, name: 'Rules' })
    const names = screen.getAllByRole('heading', { level: 3 }).map((h) => h.textContent)
    expect(names).toEqual(['3+ day discount', 'Weekly discount', '2-week discount', '3-week discount', 'Monthly discount'])
    expect(within(tier('Weekly discount')).getByLabelText('From')).toHaveValue('7')
    expect(within(tier('Weekly discount')).getByLabelText('Off')).toHaveValue('15')
    expect(screen.getByRole('heading', { level: 2, name: 'Gap deal' })).toBeInTheDocument()
  })

  it('checks the numbers before saving and names the problem', async () => {
    const user = userEvent.setup()
    const api = mockApi(rulesRoutes())
    renderOwner('/owner/rules')
    await screen.findByRole('heading', { level: 1, name: 'Rules' })
    const from = within(tier('Weekly discount')).getByLabelText('From')
    await user.clear(from)
    await user.type(from, '2')
    await user.click(screen.getByRole('button', { name: 'Save rules' }))
    expect(await screen.findByText('Each tier needs more days than the one before.')).toBeInTheDocument()
    expect(from).toHaveAttribute('aria-invalid', 'true')
    expect(screen.getByText('Fix the numbers above to see the example.')).toBeInTheDocument()
    expect(api.sent('PUT', '/api/owner/rules')).toHaveLength(0)

    const gap = screen.getByRole('region', { name: 'Gap deal' })
    const pct = within(gap).getByLabelText('Off')
    await user.clear(pct)
    await user.type(pct, '95')
    await user.click(screen.getByRole('button', { name: 'Save rules' }))
    expect(await screen.findByText('Gap deal percent is 0 to 90.')).toBeInTheDocument()
    expect(api.sent('PUT', '/api/owner/rules')).toHaveLength(0)
  })

  it('saves good rules with PUT', async () => {
    const user = userEvent.setup()
    const api = mockApi(rulesRoutes())
    renderOwner('/owner/rules')
    await screen.findByRole('heading', { level: 1, name: 'Rules' })
    const gap = screen.getByRole('region', { name: 'Gap deal' })
    const pct = within(gap).getByLabelText('Off')
    await user.clear(pct)
    await user.type(pct, '25')
    await user.click(screen.getByRole('button', { name: 'Save rules' }))
    await waitFor(() => expect(api.sent('PUT', '/api/owner/rules')).toHaveLength(1))
    expect(api.sent('PUT', '/api/owner/rules')[0].body).toEqual({ ...DEFAULT_RULES, gap: { pct: 25, maxDays: 7 } })
    expect(await screen.findByText('Rules saved. The site prices with them now.')).toBeInTheDocument()
  })

  it('prices the live example with the shared quote', async () => {
    const user = userEvent.setup()
    mockApi(rulesRoutes())
    renderOwner('/owner/rules')
    const example = await screen.findByRole('region', { name: 'Example' })
    const car = getCar('explorer-2025')!
    const settings = stateFor().cars[car.id]
    const q = quote({
      carId: car.id,
      start: TODAY,
      end: addDays(TODAY, 7),
      settings,
      prices: {},
      taken: new Set(),
      rules: DEFAULT_RULES,
      addOns: [],
    })
    expect(example).toHaveTextContent(`A 7-day trip on the ${car.title}: ${money(q.total)} instead of ${money(q.subtotal)}`)

    const weekly = within(tier('Weekly discount')).getByLabelText('Off')
    await user.clear(weekly)
    await user.type(weekly, '20')
    const q20 = quote({
      carId: car.id,
      start: TODAY,
      end: addDays(TODAY, 7),
      settings,
      prices: {},
      taken: new Set(),
      rules: { ...DEFAULT_RULES, tiers: DEFAULT_RULES.tiers.map((t) => (t.id === 'd7' ? { ...t, pct: 20 } : t)) },
      addOns: [],
    })
    expect(example).toHaveTextContent(`${money(q20.total)} instead of ${money(q20.subtotal)}`)
    expect(q20.total).toBeLessThan(q.total)
  })

  it('Back to defaults fills the defaults and still needs Save', async () => {
    const user = userEvent.setup()
    const custom: DiscountRules = { ...DEFAULT_RULES, gap: { pct: 10, maxDays: 4 } }
    const api = mockApi(rulesRoutes(custom))
    renderOwner('/owner/rules')
    const gap = await screen.findByRole('region', { name: 'Gap deal' })
    expect(within(gap).getByLabelText('Off')).toHaveValue('10')
    await user.click(screen.getByRole('button', { name: 'Back to defaults' }))
    expect(within(gap).getByLabelText('Off')).toHaveValue('30')
    expect(within(gap).getByLabelText('Gaps up to')).toHaveValue('7')
    expect(api.sent('PUT', '/api/owner/rules')).toHaveLength(0)
    expect(screen.getByRole('button', { name: 'Save rules' })).toBeEnabled()
  })
})
