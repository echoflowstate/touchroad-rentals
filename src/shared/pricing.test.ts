import { ADD_ONS, defaultCarSettings, FLEET, getCar } from '../data/fleet'
import { siteConfig } from '../site.config'
import { rangeProblem } from './availability'
import { addDays, diffDays, eachDay } from './dates'
import {
  candidateDiscounts,
  dayPrice,
  depositLine,
  emptyQuote,
  isPriceableRange,
  ownerPrice,
  pricedDates,
  quote,
  tierReason,
  totalMatches,
  tripLength,
  type QuoteInput,
} from './pricing'
import { copyRules, DEFAULT_RULES, LIMITS, MAX_TRIP_DAYS } from './rules'
import type { AddOnId, CarId, CarSettings, DiscountKind, DiscountRules, ISODate, Quote } from './types'

const TODAY = '2027-03-01'
const START = '2027-03-02'

function settingsOf(carId: CarId, patch: Partial<CarSettings> = {}): CarSettings {
  const car = getCar(carId)
  if (!car) throw new Error(`no car ${carId}`)
  return { ...defaultCarSettings(car), ...patch }
}

type Input = Partial<QuoteInput> & { start: ISODate; end: ISODate }

/** A quote on the 2024 Explorer ($54 base, $24.30 floor, $150 deposit) unless the input says otherwise. */
function q(input: Input): Quote {
  const carId = input.carId ?? 'explorer-2024'
  return quote({
    carId,
    settings: settingsOf(carId),
    prices: {},
    taken: new Set(),
    rules: DEFAULT_RULES,
    addOns: [],
    ...input,
  })
}

function rulesWith(change: (rules: DiscountRules) => void): DiscountRules {
  const rules = copyRules(DEFAULT_RULES)
  change(rules)
  return rules
}

function tier(rules: DiscountRules, id: string) {
  const found = rules.tiers.find((t) => t.id === id)
  if (!found) throw new Error(`no tier ${id}`)
  return found
}

describe('trip days', () => {
  it('counts end minus start and prices start through the day before end', () => {
    expect(tripLength(START, '2027-03-05')).toBe(3)
    expect(pricedDates(START, '2027-03-05')).toEqual(['2027-03-02', '2027-03-03', '2027-03-04'])
    const x = q({ start: START, end: '2027-03-05' })
    expect(x.days).toBe(3)
    expect(x.dayLines.map((l) => l.date)).toEqual(['2027-03-02', '2027-03-03', '2027-03-04'])
  })

  it('prices a same-day trip as 1 day at start', () => {
    expect(tripLength(START, START)).toBe(1)
    const x = q({ start: START, end: START })
    expect(x.days).toBe(1)
    expect(x.dayLines).toEqual([{ date: START, price: 5400, custom: false }])
    expect(x.subtotal).toBe(5400)
    expect(x.total).toBe(5400)
  })

  it('prices up to the longest trip and nothing for a range that is not a trip', () => {
    const longest = q({ start: START, end: addDays(START, MAX_TRIP_DAYS) })
    expect(longest.days).toBe(MAX_TRIP_DAYS)
    expect(longest.dayLines).toHaveLength(MAX_TRIP_DAYS)
    expect(isPriceableRange(START, addDays(START, MAX_TRIP_DAYS))).toBe(true)

    const notTrips: [ISODate, ISODate][] = [
      ['', ''],
      [START, ''],
      ['2027-02-30', '2027-03-04'],
      ['2027-3-2', '2027-03-04'],
      [START, '2027-03-01'],
      [START, addDays(START, MAX_TRIP_DAYS + 1)],
      [START, '9999-12-31'],
    ]
    for (const [start, end] of notTrips) {
      expect(isPriceableRange(start, end)).toBe(false)
      const x = q({ start, end, addOns: ['cooler-38'] })
      expect(x).toEqual(emptyQuote('explorer-2024', start, end, settingsOf('explorer-2024')))
      expect(x).toMatchObject({ days: 0, dayLines: [], subtotal: 0, discount: null, addOns: [], total: 0, deposit: 15000 })
    }
  })
})

describe('length tiers, at each edge and one day below it', () => {
  const rows: [days: number, kind: DiscountKind | null, name: string | null, subtotal: number, amount: number, after: number][] = [
    [2, null, null, 10800, 0, 10800],
    [3, 'd3', '3+ day discount', 16200, 1620, 14580],
    [6, 'd3', '3+ day discount', 32400, 3240, 29160],
    [7, 'd7', 'Weekly discount', 37800, 5670, 32130],
    [13, 'd7', 'Weekly discount', 70200, 10530, 59670],
    [14, 'd14', '2-week discount', 75600, 15120, 60480],
    [20, 'd14', '2-week discount', 108000, 21600, 86400],
    [21, 'd21', '3-week discount', 113400, 28350, 85050],
    [29, 'd21', '3-week discount', 156600, 39150, 117450],
    [30, 'd30', 'Monthly discount', 162000, 81000, 81000],
  ]

  it.each(rows)('%i days on a $54 car: %s', (days, kind, name, subtotal, amount, after) => {
    const x = q({ start: START, end: addDays(START, days) })
    expect(x.days).toBe(days)
    expect(x.subtotal).toBe(subtotal)
    expect(x.discount?.kind ?? null).toBe(kind)
    expect(x.discount?.name ?? null).toBe(name)
    expect(x.discount?.amount ?? 0).toBe(amount)
    expect(x.afterDiscount).toBe(after)
    expect(x.total).toBe(after)
    if (x.discount) expect(x.discount.floored).toBe(false)
  })

  it('gives each tier its derived reason line', () => {
    expect(q({ start: START, end: addDays(START, 7) }).discount?.reason).toBe('15% off trips of 7 days or more.')
    expect(q({ start: START, end: addDays(START, 3) }).discount?.reason).toBe('10% off trips of 3 days or more.')
    expect(tierReason(30, 50)).toBe('50% off trips of 30 days or more.')
    expect(tierReason(1, 5)).toBe('5% off trips of 1 day or more.')
  })

  it('leaves 50% of base per day after 30 days on every car, above the default floor, to the cent', () => {
    const expected: Record<CarId, [subtotal: number, amount: number]> = {
      'explorer-2024': [162000, 81000],
      'explorer-2025': [174000, 87000],
      'mustang-2021': [201000, 100500],
      'mirage-2023': [96000, 48000],
      'gladiator-2023': [228000, 114000],
    }
    for (const car of FLEET) {
      const x = q({ carId: car.id, start: START, end: addDays(START, 30) })
      const [subtotal, amount] = expected[car.id]
      expect(x.subtotal).toBe(subtotal)
      expect(x.discount).toMatchObject({ kind: 'd30', pct: 50, amount, floored: false })
      expect(x.afterDiscount).toBe(subtotal - amount)
      expect(x.afterDiscount / 30).toBeGreaterThan(settingsOf(car.id).floor)
    }
  })

  it('treats a tier at 0% as no discount', () => {
    const rules = rulesWith((r) => {
      tier(r, 'd3').pct = 0
    })
    expect(q({ start: START, end: addDays(START, 3), rules }).discount).toBeNull()
    expect(candidateDiscounts({ days: 7, start: START, end: addDays(START, 7), taken: new Set(), rules }).map((c) => c.kind)).toEqual([
      'd7',
    ])
  })
})

describe('the gap deal', () => {
  // Taken on Mar 4 and Mar 12: Mar 5 through Mar 11 is a free run of exactly 7.
  const seven = new Set(['2027-03-04', '2027-03-12'])
  // Taken on Mar 4 and Mar 13: Mar 5 through Mar 12 is a free run of 8.
  const eight = new Set(['2027-03-04', '2027-03-13'])

  it('applies when every day of the trip lies in a free run of exactly 7 between two taken days', () => {
    const whole = q({ start: '2027-03-05', end: '2027-03-11', taken: seven })
    expect(whole.days).toBe(6)
    expect(whole.discount).toEqual({
      kind: 'gap',
      name: 'Gap deal',
      reason: siteConfig.copy.gapReason,
      pct: 30,
      amount: 9720,
      floored: false,
    })
    expect(whole.total).toBe(32400 - 9720)

    const inside = q({ start: '2027-03-07', end: '2027-03-08', taken: seven })
    expect(inside.discount).toMatchObject({ kind: 'gap', amount: 1620 })
    const sameDay = q({ start: '2027-03-11', end: '2027-03-11', taken: seven })
    expect(sameDay.discount).toMatchObject({ kind: 'gap', amount: 1620 })
  })

  it('does not apply in a free run of 8', () => {
    expect(q({ start: '2027-03-05', end: '2027-03-11', taken: eight }).discount?.kind).toBe('d3')
    expect(q({ start: '2027-03-06', end: '2027-03-07', taken: eight }).discount).toBeNull()
  })

  it('does not apply to a trip that touches a taken day, which cannot be requested anyway', () => {
    const touching = q({ start: '2027-03-05', end: '2027-03-12', taken: seven })
    expect(touching.discount?.kind).toBe('d7')
    expect(rangeProblem({ start: '2027-03-05', end: '2027-03-12', today: TODAY, taken: seven, paused: false })).toBe(
      'DATES_TAKEN',
    )
    expect(rangeProblem({ start: '2027-03-05', end: '2027-03-11', today: TODAY, taken: seven, paused: false })).toBeNull()
  })

  it('needs a taken day on both sides', () => {
    expect(q({ start: '2027-03-05', end: '2027-03-07', taken: new Set(['2027-03-04']) }).discount).toBeNull()
    expect(q({ start: '2027-03-05', end: '2027-03-07', taken: new Set(['2027-03-12']) }).discount).toBeNull()
    expect(q({ start: '2027-03-05', end: '2027-03-07', taken: seven }).discount?.kind).toBe('gap')
  })

  it('is off when its percent is 0', () => {
    const rules = rulesWith((r) => {
      r.gap.pct = 0
    })
    expect(q({ start: '2027-03-05', end: '2027-03-07', taken: seven, rules }).discount).toBeNull()
    expect(candidateDiscounts({ days: 2, start: '2027-03-05', end: '2027-03-07', taken: seven, rules })).toEqual([])
  })
})

describe('only the biggest single discount applies', () => {
  const seven = new Set(['2027-03-04', '2027-03-12'])

  it('gap 30% beats 3+ day 10%', () => {
    const x = q({ start: '2027-03-05', end: '2027-03-08', taken: seven })
    expect(x.discount).toMatchObject({ kind: 'gap', amount: 4860 })
    expect(x.afterDiscount).toBe(16200 - 4860)
  })

  it('gap 30% beats weekly 15%', () => {
    const rules = rulesWith((r) => {
      r.gap.maxDays = 10
    })
    const ten = new Set(['2027-03-04', '2027-03-15'])
    const args = { days: 7, start: '2027-03-05', end: '2027-03-12', taken: ten, rules }
    expect(candidateDiscounts(args).map((c) => c.kind)).toEqual(['gap', 'd7', 'd3'])
    expect(q({ start: '2027-03-05', end: '2027-03-12', taken: ten, rules }).discount).toMatchObject({
      kind: 'gap',
      amount: 11340,
    })
  })

  it('monthly 50% beats gap 30%', () => {
    const rules = rulesWith((r) => {
      r.gap.maxDays = 31
    })
    const run31 = new Set(['2027-03-04', '2027-04-05'])
    const args = { days: 30, start: '2027-03-05', end: '2027-04-04', taken: run31, rules }
    expect(candidateDiscounts(args).map((c) => c.kind)).toEqual(['d30', 'gap', 'd21', 'd14', 'd7', 'd3'])
    expect(q({ start: '2027-03-05', end: '2027-04-04', taken: run31, rules }).discount).toMatchObject({
      kind: 'd30',
      amount: 81000,
    })
  })

  it('a bigger tier beats the gap deal', () => {
    const rules = rulesWith((r) => {
      r.gap.maxDays = 10
      tier(r, 'd7').pct = 40
    })
    const ten = new Set(['2027-03-04', '2027-03-15'])
    expect(q({ start: '2027-03-05', end: '2027-03-12', taken: ten, rules }).discount).toMatchObject({
      kind: 'd7',
      pct: 40,
      amount: 15120,
    })
  })

  it('on a tie the longer tier wins', () => {
    const rules = rulesWith((r) => {
      tier(r, 'd7').pct = 10
    })
    expect(q({ start: START, end: addDays(START, 7), rules }).discount).toMatchObject({
      kind: 'd7',
      name: 'Weekly discount',
      amount: 3780,
    })
  })

  it('on a tie a tier wins over the gap deal', () => {
    const rules = rulesWith((r) => {
      tier(r, 'd3').pct = 30
    })
    const args = { days: 3, start: '2027-03-05', end: '2027-03-08', taken: seven, rules }
    expect(candidateDiscounts(args).map((c) => c.kind)).toEqual(['d3', 'gap'])
    expect(q({ start: '2027-03-05', end: '2027-03-08', taken: seven, rules }).discount?.kind).toBe('d3')
  })
})

describe('the floor', () => {
  it('shrinks the discount exactly to the floor when the owner sets a high floor', () => {
    const x = q({ start: START, end: addDays(START, 3), settings: settingsOf('explorer-2024', { floor: 5000 }) })
    expect(x.discount).toEqual({
      kind: 'd3',
      name: '3+ day discount',
      reason: '10% off trips of 3 days or more.',
      pct: 10,
      amount: 1200,
      floored: true,
    })
    expect(x.afterDiscount).toBe(15000)
    expect(x.afterDiscount / x.days).toBe(5000)
  })

  it('holds the gap deal at the floor too', () => {
    const x = q({
      start: '2027-03-05',
      end: '2027-03-11',
      taken: new Set(['2027-03-04', '2027-03-12']),
      settings: settingsOf('explorer-2024', { floor: 4000 }),
    })
    expect(x.discount).toMatchObject({ kind: 'gap', pct: 30, amount: 8400, floored: true })
    expect(x.afterDiscount).toBe(6 * 4000)
  })

  it('leaves no discount (null) when the floor is at or above the average, and never raises a price', () => {
    for (const floor of [5400, 6000]) {
      const x = q({ start: START, end: addDays(START, 3), settings: settingsOf('explorer-2024', { floor }) })
      expect(x.discount).toBeNull()
      expect(x.afterDiscount).toBe(x.subtotal)
      expect(x.total).toBe(16200)
    }
  })

  it('is not floored when the discounted average lands exactly on the floor, and is one cent above it', () => {
    const at = q({ start: START, end: addDays(START, 30), settings: settingsOf('explorer-2024', { floor: 2700 }) })
    expect(at.discount).toMatchObject({ amount: 81000, floored: false })
    const above = q({ start: START, end: addDays(START, 30), settings: settingsOf('explorer-2024', { floor: 2701 }) })
    expect(above.discount).toMatchObject({ kind: 'd30', pct: 50, amount: 80970, floored: true })
    expect(above.afterDiscount).toBe(30 * 2701)
  })
})

describe('day prices', () => {
  it('uses the owner price per date and the base price elsewhere, a price below base included', () => {
    const prices = { '2027-03-03': 4000, '2027-03-04': 9000 }
    const x = q({ start: START, end: '2027-03-06', prices })
    expect(x.dayLines).toEqual([
      { date: '2027-03-02', price: 5400, custom: false },
      { date: '2027-03-03', price: 4000, custom: true },
      { date: '2027-03-04', price: 9000, custom: true },
      { date: '2027-03-05', price: 5400, custom: false },
    ])
    expect(x.subtotal).toBe(23800)
    expect(x.discount).toMatchObject({ kind: 'd3', amount: 2380 })
    expect(x.total).toBe(21420)
  })

  it('does not charge the price of the return day', () => {
    expect(q({ start: START, end: '2027-03-06', prices: { '2027-03-06': 100 } }).subtotal).toBe(21600)
  })

  it('takes only whole cents as an owner price', () => {
    const settings = settingsOf('explorer-2024')
    const junk = { a: Number.NaN, b: 12.5, c: -100, d: Number.POSITIVE_INFINITY } as Record<string, number>
    for (const key of Object.keys(junk)) {
      expect(ownerPrice(key, junk)).toBeNull()
      expect(dayPrice(key, settings, junk)).toBe(5400)
    }
    expect(ownerPrice('k', { k: 4500 })).toBe(4500)
    const x = q({ start: START, end: '2027-03-03', prices: { [START]: Number.NaN } })
    expect(x.dayLines).toEqual([{ date: START, price: 5400, custom: false }])
  })
})

describe('add-ons', () => {
  it('are added after the discount, and the discount never touches them', () => {
    const x = q({ start: START, end: addDays(START, 7), addOns: ['cooler-38', 'booster-pink'] })
    expect(x.subtotal).toBe(37800)
    expect(x.discount?.amount).toBe(5670)
    expect(x.afterDiscount).toBe(32130)
    expect(x.addOns).toEqual([
      { id: 'cooler-38', name: 'Igloo 38-qt cooler with wheels', price: 2500 },
      { id: 'booster-pink', name: 'Pink Cosco booster seat', price: 1000 },
    ])
    expect(x.addOnsTotal).toBe(3500)
    expect(x.total).toBe(35630)
  })

  it('price refuel per car and leave it off the Explorers', () => {
    const refuel = (carId: CarId) => q({ carId, start: START, end: '2027-03-03', addOns: ['refuel'] }).addOns
    expect(refuel('mirage-2023')).toEqual([{ id: 'refuel', name: 'Prepaid refuel', price: 3700 }])
    expect(refuel('mustang-2021')).toEqual([{ id: 'refuel', name: 'Prepaid refuel', price: 5000 }])
    expect(refuel('gladiator-2023')).toEqual([{ id: 'refuel', name: 'Prepaid refuel', price: 5500 }])
    expect(refuel('explorer-2024')).toEqual([])
    expect(refuel('explorer-2025')).toEqual([])
    expect(q({ carId: 'explorer-2025', start: START, end: '2027-03-03', addOns: ['refuel'] }).total).toBe(5800)
  })

  it('drop unknown and repeated ids and follow the car order', () => {
    const asked = ['refuel', 'cooler-12', 'refuel', 'nothing-like-it', 'cooler-12'] as AddOnId[]
    const x = q({ carId: 'mirage-2023', start: START, end: '2027-03-03', addOns: asked })
    expect(x.addOns.map((a) => a.id)).toEqual(['cooler-12', 'refuel'])
    expect(x.addOnsTotal).toBe(2000 + 3700)
    expect(x.total).toBe(3200 + 5700)
  })

  it('cost the same whatever order they are asked in', () => {
    const all = ADD_ONS.map((a) => a.id)
    const forward = q({ carId: 'gladiator-2023', start: START, end: '2027-03-09', addOns: all })
    const backward = q({ carId: 'gladiator-2023', start: START, end: '2027-03-09', addOns: [...all].reverse() })
    expect(backward).toEqual(forward)
    expect(forward.addOnsTotal).toBe(2500 + 2000 + 2500 + 1000 + 5500)
  })
})

describe('the deposit and the total', () => {
  it('keeps the deposit a separate line, never in the total, and adds no booking fee', () => {
    const x = q({ start: START, end: addDays(START, 7), addOns: ['cooler-12'] })
    expect(x.deposit).toBe(15000)
    expect(x.bookingFee).toBe(0)
    expect(x.total).toBe(x.afterDiscount + x.addOnsTotal)
    expect(x.total).toBe(32130 + 2000)
    expect(q({ carId: 'mirage-2023', start: START, end: '2027-03-03' }).deposit).toBe(10000)
  })

  it('writes the approved deposit sentence', () => {
    expect(depositLine(150)).toBe('Deposit $150. Paid online after we confirm your dates.')
    expect(depositLine(100)).toBe('Deposit $100. Paid online after we confirm your dates.')
  })
})

describe('the server mismatch rule', () => {
  const x = q({ start: START, end: addDays(START, 4), addOns: ['cooler-38'] })

  it('matches the exact total only', () => {
    expect(x.total).toBe(19440 + 2500)
    expect(totalMatches(x.total, x)).toBe(true)
    expect(totalMatches(x.total + 1, x)).toBe(false)
    expect(totalMatches(x.total - 1, x)).toBe(false)
    expect(totalMatches(x.total + 0.5, x)).toBe(false)
    expect(totalMatches(Number.NaN, x)).toBe(false)
  })

  it('never matches a quote that prices nothing', () => {
    const empty = q({ start: START, end: '' })
    expect(totalMatches(0, empty)).toBe(false)
  })
})

/* ------------------------------------------------------------------ */
/* Property check: random trips against a plain reading of the rules    */
/* ------------------------------------------------------------------ */

function seeded(seed: number): () => number {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/** The gap rule read plainly: find the whole free run around the trip, then measure it. */
function plainGap(taken: ReadonlySet<ISODate>, start: ISODate, end: ISODate, maxDays: number): boolean {
  const occupied = eachDay(start, end)
  if (occupied.some((d) => taken.has(d))) return false
  let first = start
  let last = end
  for (let i = 0; i < 1000 && !taken.has(addDays(first, -1)); i++) first = addDays(first, -1)
  for (let i = 0; i < 1000 && !taken.has(addDays(last, 1)); i++) last = addDays(last, 1)
  const walled = taken.has(addDays(first, -1)) && taken.has(addDays(last, 1))
  return walled && diffDays(first, last) + 1 <= maxDays
}

describe('integer cents over many random trips', () => {
  it('holds every money rule on 3000 random trips', () => {
    const rand = seeded(20270301)
    const int = (lo: number, hi: number) => lo + Math.floor(rand() * (hi - lo + 1))
    const allAddOns: string[] = [...ADD_ONS.map((a) => a.id), 'nothing-like-it']
    let discounted = 0
    let floored = 0
    let gaps = 0

    for (let n = 0; n < 3000; n++) {
      const car = FLEET[int(0, FLEET.length - 1)]
      const basePrice = int(LIMITS.priceMin, 20000)
      const settings: CarSettings = {
        basePrice,
        floor: int(LIMITS.priceMin, Math.round(basePrice * 1.1)),
        deposit: rand() < 0.5 ? 100 : 150,
        paused: false,
      }
      let minDays = 0
      const rules: DiscountRules = {
        tiers: DEFAULT_RULES.tiers.map((t) => {
          minDays += int(1, 9)
          return { id: t.id, minDays, pct: int(0, LIMITS.pctMax) }
        }),
        gap: { pct: int(0, LIMITS.pctMax), maxDays: int(1, LIMITS.gapMaxDaysMax) },
      }
      const takenRate = rand() * 0.35
      const taken = new Set<ISODate>()
      const prices: Record<ISODate, number> = {}
      for (const day of eachDay(addDays(TODAY, -31), addDays(TODAY, 220))) {
        if (rand() < takenRate) taken.add(day)
        if (rand() < 0.2) prices[day] = int(LIMITS.priceMin, 30000)
      }
      const start = addDays(TODAY, int(0, 120))
      const end = addDays(start, int(0, MAX_TRIP_DAYS))
      const addOns = Array.from({ length: int(0, 7) }, () => allAddOns[int(0, allAddOns.length - 1)]) as AddOnId[]

      const x = quote({ carId: car.id, start, end, settings, prices, taken, rules, addOns })

      // Whole cents everywhere.
      const money = [
        x.subtotal,
        x.afterDiscount,
        x.addOnsTotal,
        x.total,
        x.deposit,
        x.discount?.amount ?? 0,
        ...x.dayLines.map((l) => l.price),
        ...x.addOns.map((a) => a.price),
      ]
      expect(money.every((m) => Number.isSafeInteger(m) && m >= 0)).toBe(true)

      // The parts add up, and nothing else is ever added.
      const days = Math.max(1, diffDays(start, end))
      expect(x.days).toBe(days)
      expect(x.dayLines.map((l) => l.date)).toEqual(eachDay(start, addDays(start, days - 1)))
      expect(x.dayLines.map((l) => l.price)).toEqual(x.dayLines.map((l) => prices[l.date] ?? basePrice))
      expect(x.subtotal).toBe(x.dayLines.reduce((s, l) => s + l.price, 0))
      expect(x.afterDiscount).toBe(x.subtotal - (x.discount?.amount ?? 0))
      expect(x.addOnsTotal).toBe(x.addOns.reduce((s, a) => s + a.price, 0))
      expect(x.total).toBe(x.afterDiscount + x.addOnsTotal)
      expect(x.bookingFee).toBe(0)
      expect(x.deposit).toBe(settings.deposit * 100)
      expect(new Set(x.addOns.map((a) => a.id)).size).toBe(x.addOns.length)
      expect(x.addOns.every((a) => car.addOns.indexOf(a.id) !== -1)).toBe(true)

      // The winner, read plainly from the rules.
      const offers: { kind: DiscountKind; pct: number; gap: boolean; minDays: number }[] = rules.tiers
        .filter((t) => t.pct > 0 && days >= t.minDays)
        .map((t) => ({ kind: t.id, pct: t.pct, gap: false, minDays: t.minDays }))
      if (rules.gap.pct > 0 && plainGap(taken, start, end, rules.gap.maxDays)) {
        offers.push({ kind: 'gap', pct: rules.gap.pct, gap: true, minDays: 0 })
      }
      const best = offers.reduce<(typeof offers)[number] | null>((win, o) => {
        if (!win || o.pct > win.pct) return o
        if (o.pct < win.pct) return win
        if (o.gap !== win.gap) return win.gap ? o : win
        return o.minDays > win.minDays ? o : win
      }, null)
      const raw = best ? Math.round((x.subtotal * best.pct) / 100) : 0
      const room = x.subtotal - settings.floor * days
      const amount = Math.min(raw, room)

      if (!best || amount <= 0) {
        expect(x.discount).toBeNull()
        expect(x.afterDiscount).toBe(x.subtotal)
        continue
      }
      discounted++
      if (best.gap) gaps++
      expect(x.discount).toMatchObject({ kind: best.kind, pct: best.pct, amount, floored: amount < raw })
      expect(x.discount!.amount).toBeLessThanOrEqual(x.subtotal)
      expect(x.afterDiscount).toBeGreaterThanOrEqual(settings.floor * days)
      if (x.discount!.floored) {
        floored++
        expect(x.afterDiscount).toBe(settings.floor * days)
      }
    }
    // The random trips reach every branch.
    expect(discounted).toBeGreaterThan(500)
    expect(floored).toBeGreaterThan(50)
    expect(gaps).toBeGreaterThan(20)
  })
})
