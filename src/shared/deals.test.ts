import { addDays, diffDays, eachDay } from './dates'
import { dealDays, hasUpcomingDeal, isDealQuote, type DealReason } from './deals'
import { copyRules } from './rules'
import { defaultState, quoteTrip } from './state'
import type { CarId, DiscountRules, ISODate, PublicCarState, PublicState } from './types'

const TODAY = '2027-03-01'
const CAR: CarId = 'explorer-2024' // $54 base, $24.30 floor

function stateWith(patch: Partial<PublicCarState>, change?: (rules: DiscountRules) => void, carId: CarId = CAR): PublicState {
  const state = defaultState(TODAY)
  state.cars[carId] = { ...state.cars[carId], ...patch }
  if (change) {
    const rules = copyRules(state.rules)
    change(rules)
    state.rules = rules
  }
  return state
}

const entries = (m: Map<ISODate, DealReason>) => [...m.entries()].sort(([a], [b]) => (a < b ? -1 : 1))

describe('deal days', () => {
  it('mark every free day of a gap of 7, and never the taken days around it', () => {
    const state = stateWith({ taken: ['2027-03-04', '2027-03-12'] })
    const days = dealDays(state, CAR, TODAY, '2027-03-20')
    expect(entries(days)).toEqual(eachDay('2027-03-05', '2027-03-11').map((d) => [d, 'gap']))
  })

  it('mark nothing in a free run of 8, or with a taken day on one side only', () => {
    expect(dealDays(stateWith({ taken: ['2027-03-04', '2027-03-13'] }), CAR, TODAY, '2027-03-31').size).toBe(0)
    expect(dealDays(stateWith({ taken: ['2027-03-04'] }), CAR, TODAY, '2027-03-31').size).toBe(0)
    expect(dealDays(stateWith({ taken: ['2027-03-12'] }), CAR, TODAY, '2027-03-31').size).toBe(0)
  })

  it('mark an owner price below base, and not one at or above base', () => {
    const state = stateWith({ prices: { '2027-03-15': 5000, '2027-03-16': 5400, '2027-03-17': 6000 } })
    expect(entries(dealDays(state, CAR, TODAY, '2027-03-31'))).toEqual([['2027-03-15', 'price']])
  })

  it('call a gap day with a lowered price a gap day', () => {
    const state = stateWith({ taken: ['2027-03-04', '2027-03-06'], prices: { '2027-03-05': 5000 } })
    expect(entries(dealDays(state, CAR, TODAY, '2027-03-10'))).toEqual([['2027-03-05', 'gap']])
  })

  it('never mark a taken day, even with a lowered price', () => {
    const state = stateWith({ taken: ['2027-03-15'], prices: { '2027-03-15': 1000 } })
    expect(dealDays(state, CAR, TODAY, '2027-03-31').size).toBe(0)
  })

  it('never mark a day before today', () => {
    const state = stateWith({ taken: ['2027-02-24', '2027-03-03'], prices: { '2027-02-26': 1000 } })
    expect(entries(dealDays(state, CAR, '2027-02-20', '2027-03-10'))).toEqual([
      ['2027-03-01', 'gap'],
      ['2027-03-02', 'gap'],
    ])
  })

  it('mark nothing on a paused car', () => {
    const state = stateWith({ paused: true, taken: ['2027-03-04', '2027-03-12'], prices: { '2027-03-20': 1000 } })
    expect(dealDays(state, CAR, TODAY, '2027-03-31').size).toBe(0)
  })

  it('mark no gap days while the gap deal is at 0%', () => {
    const state = stateWith({ taken: ['2027-03-04', '2027-03-12'] }, (r) => {
      r.gap.pct = 0
    })
    expect(dealDays(state, CAR, TODAY, '2027-03-31').size).toBe(0)
  })

  it('follow the owner gap length', () => {
    const state = stateWith({ taken: ['2027-03-04', '2027-03-13'] }, (r) => {
      r.gap.maxDays = 8
    })
    expect(dealDays(state, CAR, TODAY, '2027-03-31').size).toBe(8)
  })

  it('mark only real deals: no gap day when the floor leaves no room for the gap deal', () => {
    const taken = ['2027-03-04', '2027-03-12']
    expect(dealDays(stateWith({ taken, floor: 5400 }), CAR, TODAY, '2027-03-31').size).toBe(0)
    const partly = dealDays(stateWith({ taken, floor: 4000 }), CAR, TODAY, '2027-03-31')
    expect(partly.size).toBe(7)
    expect(quoteTrip(stateWith({ taken, floor: 4000 }), CAR, '2027-03-05', '2027-03-05').quote.discount).toMatchObject({
      kind: 'gap',
      amount: 1400,
      floored: true,
    })
  })

  it('mark only real deals: no gap day when a bigger tier wins a one-day trip', () => {
    const state = stateWith({ taken: ['2027-03-04', '2027-03-12'] }, (r) => {
      r.tiers[0] = { id: 'd3', minDays: 1, pct: 40 }
    })
    expect(dealDays(state, CAR, TODAY, '2027-03-31').size).toBe(0)
  })

  it('give nothing for a reversed or broken range', () => {
    const state = stateWith({ taken: ['2027-03-04', '2027-03-12'] })
    expect(dealDays(state, CAR, '2027-03-20', '2027-03-10').size).toBe(0)
    expect(dealDays(state, CAR, '', '2027-03-10').size).toBe(0)
    expect(dealDays(state, CAR, TODAY, '2027-02-31').size).toBe(0)
  })

  it('agree with every one-day quote', () => {
    const state = stateWith({ taken: ['2027-03-04', '2027-03-12', '2027-03-20'], prices: { '2027-03-25': 3000, '2027-03-26': 9000 } })
    const days = dealDays(state, CAR, TODAY, '2027-04-10')
    for (const day of eachDay(TODAY, '2027-04-10')) {
      const { quote, problem } = quoteTrip(state, CAR, day, day)
      expect(days.has(day)).toBe(problem === null && isDealQuote(quote, state.cars[CAR]))
    }
  })
})

describe('deal quotes', () => {
  const state = stateWith({ taken: ['2027-03-04', '2027-03-12'], prices: { '2027-03-20': 5000 } })
  const settings = state.cars[CAR]

  it('count a quote with the gap deal', () => {
    const { quote } = quoteTrip(state, CAR, '2027-03-05', '2027-03-09')
    expect(quote.discount?.kind).toBe('gap')
    expect(isDealQuote(quote, settings)).toBe(true)
  })

  it('count a quote with any day below the base price', () => {
    const { quote } = quoteTrip(state, CAR, '2027-03-18', '2027-03-22')
    expect(quote.discount?.kind).toBe('d3')
    expect(isDealQuote(quote, settings)).toBe(true)
  })

  it('do not count a length tier alone, or base prices with no discount', () => {
    const weekly = quoteTrip(state, CAR, '2027-04-01', '2027-04-08').quote
    expect(weekly.discount?.kind).toBe('d7')
    expect(isDealQuote(weekly, settings)).toBe(false)
    expect(isDealQuote(quoteTrip(state, CAR, '2027-04-01', '2027-04-02').quote, settings)).toBe(false)
  })

  it('count a day above base as no deal', () => {
    const higher = stateWith({ prices: { '2027-04-01': 7000 } })
    expect(isDealQuote(quoteTrip(higher, CAR, '2027-04-01', '2027-04-02').quote, higher.cars[CAR])).toBe(false)
  })
})

describe('upcoming deals', () => {
  it('look at the next 60 days by default, today counted as the first', () => {
    const day59 = addDays(TODAY, 59)
    const day60 = addDays(TODAY, 60)
    expect(hasUpcomingDeal(stateWith({ prices: { [day59]: 5000 } }), CAR)).toBe(true)
    expect(hasUpcomingDeal(stateWith({ prices: { [day60]: 5000 } }), CAR)).toBe(false)
    expect(hasUpcomingDeal(stateWith({ prices: { [TODAY]: 5000 } }), CAR)).toBe(true)
  })

  it('take a number of days', () => {
    const state = stateWith({ prices: { [addDays(TODAY, 12)]: 5000 } })
    expect(hasUpcomingDeal(state, CAR, 12)).toBe(false)
    expect(hasUpcomingDeal(state, CAR, 13)).toBe(true)
    expect(hasUpcomingDeal(state, CAR, 0)).toBe(false)
  })

  it('are false with no deals, on a paused car, and for a past deal', () => {
    expect(hasUpcomingDeal(defaultState(TODAY), CAR)).toBe(false)
    expect(hasUpcomingDeal(stateWith({ paused: true, prices: { '2027-03-05': 5000 } }), CAR)).toBe(false)
    expect(hasUpcomingDeal(stateWith({ prices: { '2027-02-27': 5000 } }), CAR)).toBe(false)
  })

  it('see a gap deal', () => {
    expect(hasUpcomingDeal(stateWith({ taken: ['2027-03-20', '2027-03-23'] }), CAR)).toBe(true)
  })
})

describe('deal days on random calendars', () => {
  /** The definition in the brief, read plainly, for the default rules and floor. */
  function plainDealDays(state: PublicState, carId: CarId, from: ISODate, to: ISODate): Map<ISODate, DealReason> {
    const car = state.cars[carId]
    const taken = new Set(car.taken)
    const out = new Map<ISODate, DealReason>()
    for (const day of eachDay(from, to)) {
      if (taken.has(day) || day < state.today) continue
      let first = day
      let last = day
      while (!taken.has(addDays(first, -1)) && diffDays(first, day) < 400) first = addDays(first, -1)
      while (!taken.has(addDays(last, 1)) && diffDays(day, last) < 400) last = addDays(last, 1)
      const walled = taken.has(addDays(first, -1)) && taken.has(addDays(last, 1))
      if (walled && diffDays(first, last) + 1 <= state.rules.gap.maxDays) out.set(day, 'gap')
      else if (day in car.prices && car.prices[day] < car.basePrice) out.set(day, 'price')
    }
    return out
  }

  it('match the plain definition on 200 random calendars', () => {
    let a = 7
    const rand = () => {
      a = (a * 16807) % 2147483647
      return a / 2147483647
    }
    let gapSeen = 0
    let priceSeen = 0
    for (let n = 0; n < 200; n++) {
      const carId = (['explorer-2024', 'explorer-2025', 'mustang-2021', 'mirage-2023', 'gladiator-2023'] as const)[n % 5]
      const base = defaultState(TODAY).cars[carId].basePrice
      const taken: ISODate[] = []
      const prices: Record<ISODate, number> = {}
      const rate = 0.05 + rand() * 0.3
      for (const day of eachDay(addDays(TODAY, -31), addDays(TODAY, 120))) {
        if (rand() < rate) taken.push(day)
        // Owner prices above the floor: the default gap deal always has room, so the plain reading holds.
        if (rand() < 0.15) prices[day] = Math.round(base * (0.5 + rand()))
      }
      const state = stateWith({ taken, prices }, undefined, carId)
      const ours = dealDays(state, carId, addDays(TODAY, -10), addDays(TODAY, 90))
      expect(entries(ours)).toEqual(entries(plainDealDays(state, carId, addDays(TODAY, -10), addDays(TODAY, 90))))
      for (const reason of ours.values()) {
        if (reason === 'gap') gapSeen++
        else priceSeen++
      }
    }
    expect(gapSeen).toBeGreaterThan(100)
    expect(priceSeen).toBeGreaterThan(100)
  })
})
