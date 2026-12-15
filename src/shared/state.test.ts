import { CAR_IDS, defaultCarSettings, FLEET } from '../data/fleet'
import { DEFAULT_RULES, MAX_TRIP_DAYS } from './rules'
import { carView, defaultState, quoteTrip, RANGE_PROBLEM_TEXT } from './state'
import type { CarId, PublicCarState } from './types'

const TODAY = '2027-03-01'

describe('the default state', () => {
  it('carries every car at its starting settings, nothing taken, nothing hidden', () => {
    const state = defaultState(TODAY)
    expect(state.today).toBe(TODAY)
    expect(Object.keys(state.cars)).toEqual([...CAR_IDS])
    for (const car of FLEET) {
      expect(state.cars[car.id]).toEqual({ ...defaultCarSettings(car), prices: {}, taken: [] })
    }
    expect(state.rules).toEqual(DEFAULT_RULES)
    expect(state.hiddenReviews).toEqual([])
  })

  it('gives every state its own rules, so changing one leaves the defaults alone', () => {
    const state = defaultState(TODAY)
    expect(state.rules).not.toBe(DEFAULT_RULES)
    state.rules.tiers[0].pct = 77
    state.rules.gap.pct = 0
    expect(DEFAULT_RULES.tiers[0].pct).toBe(10)
    expect(DEFAULT_RULES.gap.pct).toBe(30)
    expect(defaultState(TODAY).rules).toEqual(DEFAULT_RULES)
  })
})

describe('quoting a trip against a state', () => {
  it('prices with the live car and says the dates can be requested', () => {
    const state = defaultState(TODAY)
    state.cars['mustang-2021'] = { ...state.cars['mustang-2021'], basePrice: 7000, prices: { '2027-03-03': 6000 } }
    const { quote, problem } = quoteTrip(state, 'mustang-2021', '2027-03-02', '2027-03-05', ['refuel'])
    expect(problem).toBeNull()
    expect(quote.dayLines.map((l) => l.price)).toEqual([7000, 6000, 7000])
    expect(quote.subtotal).toBe(20000)
    expect(quote.discount).toMatchObject({ kind: 'd3', amount: 2000 })
    expect(quote.total).toBe(18000 + 5000)
    expect(quote.deposit).toBe(15000)
  })

  it('uses the live taken days for the gap deal and for clashes', () => {
    const state = defaultState(TODAY)
    state.cars['mirage-2023'] = { ...state.cars['mirage-2023'], taken: ['2027-03-04', '2027-03-08'] }
    const inGap = quoteTrip(state, 'mirage-2023', '2027-03-05', '2027-03-07')
    expect(inGap.problem).toBeNull()
    expect(inGap.quote.discount).toMatchObject({ kind: 'gap', amount: 1920 })
    expect(quoteTrip(state, 'mirage-2023', '2027-03-05', '2027-03-08').problem).toBe('DATES_TAKEN')
  })

  it('never throws on unset or broken dates: an empty quote and BAD_DATES', () => {
    const state = defaultState(TODAY)
    for (const [start, end] of [
      ['', ''],
      ['2027-03-05', ''],
      ['2027-02-30', '2027-03-02'],
    ]) {
      const { quote, problem } = quoteTrip(state, 'explorer-2025', start, end, ['cooler-12'])
      expect(problem).toBe('BAD_DATES')
      expect(quote).toMatchObject({ days: 0, dayLines: [], total: 0, addOns: [], deposit: 15000 })
    }
  })

  it('reports each problem with the dates', () => {
    const state = defaultState(TODAY)
    state.cars['gladiator-2023'] = { ...state.cars['gladiator-2023'], paused: true }
    expect(quoteTrip(state, 'gladiator-2023', '2027-03-05', '2027-03-06').problem).toBe('CAR_PAUSED')
    expect(quoteTrip(state, 'explorer-2024', '2027-02-28', '2027-03-02').problem).toBe('START_IN_PAST')
    expect(quoteTrip(state, 'explorer-2024', '2027-03-05', '2027-03-04').problem).toBe('END_BEFORE_START')
    const tooLong = quoteTrip(state, 'explorer-2024', TODAY, '2027-06-01')
    expect(tooLong.problem).toBe('TOO_LONG')
    expect(tooLong.quote.days).toBe(0)
  })

  it('shows a car the live state does not carry at its defaults, not offered', () => {
    const state = defaultState(TODAY)
    const cars = state.cars as Partial<Record<CarId, PublicCarState>>
    delete cars['mirage-2023']
    const view = carView(state, 'mirage-2023')
    expect(view.state).toMatchObject({ basePrice: 3200, deposit: 100, paused: true })
    const { quote, problem } = quoteTrip(state, 'mirage-2023', '2027-03-05', '2027-03-06')
    expect(problem).toBe('CAR_PAUSED')
    expect(quote.total).toBe(3200)
  })
})

describe('problem words', () => {
  it('name the longest trip from the rule', () => {
    expect(RANGE_PROBLEM_TEXT.TOO_LONG).toBe(`A trip can be up to ${MAX_TRIP_DAYS} days.`)
    expect(RANGE_PROBLEM_TEXT.TOO_LONG).toBe('A trip can be up to 90 days.')
    expect(Object.keys(RANGE_PROBLEM_TEXT).sort()).toEqual(
      ['BAD_DATES', 'CAR_PAUSED', 'DATES_TAKEN', 'END_BEFORE_START', 'START_IN_PAST', 'TOO_LONG'],
    )
  })
})
