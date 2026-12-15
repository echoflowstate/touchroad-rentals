// @vitest-environment node
// The locked facts, checked character for character against the owner's brief.
import { readFileSync } from 'node:fs'
import { ADD_ONS, addOnPriceCents, CAR_IDS, defaultCarSettings, FLEET, FLOOR_DEFAULT_PCT, ROAD_RULES } from '../data/fleet'
import { REVIEWS, reviewDateLabel, reviewsFor } from '../data/reviews'
import { DEPOSIT_LINKS, fill, PAY_REST_METHODS, siteConfig } from '../site.config'
import { depositLink, ownerTextToCustomer, customerTextToOwner } from '../shared/messages'
import { DISCOUNT_NAMES } from '../shared/rules'
import { defaultState, quoteTrip } from '../shared/state'
import type { CarId } from '../shared/types'

const EXPLORER_FEATURES = [
  'Adaptive cruise control',
  'Backup camera',
  'Blind spot warning',
  'Brake assist',
  'Lane departure warning',
  'Lane keeping assist',
  'Apple CarPlay',
  'Android Auto',
  'Bluetooth',
  'USB charger',
  'USB input',
  'GPS',
  'Keyless entry',
  'Heated seats',
]
const COMMON_ADD_ONS = ['cooler-38', 'cooler-12', 'booster-black', 'booster-pink']

const CARS = [
  {
    id: 'explorer-2024',
    year: 2024,
    make: 'Ford',
    model: 'Explorer ST-Line',
    title: '2024 Ford Explorer ST-Line',
    carClass: 'SUV',
    seats: 6,
    largeBags: 2,
    mpg: 24,
    transmission: 'Automatic',
    fuel: 'Gas',
    basePriceDollars: 54,
    depositDollars: 150,
    rating: { average: 4.96, count: 71, asOf: '2026-12-15' },
    features: EXPLORER_FEATURES,
    line: 'Three rows and six seats, with heated seats and Apple CarPlay.',
    addOns: COMMON_ADD_ONS,
    refuelDollars: null,
  },
  {
    id: 'explorer-2025',
    year: 2025,
    make: 'Ford',
    model: 'Explorer ST-Line',
    title: '2025 Ford Explorer ST-Line',
    carClass: 'SUV',
    seats: 7,
    largeBags: 2,
    mpg: 24,
    transmission: 'Automatic',
    fuel: 'Gas',
    basePriceDollars: 58,
    depositDollars: 150,
    rating: { average: 5.0, count: 78, asOf: '2026-12-15' },
    features: [...EXPLORER_FEATURES, 'Massaging driver and passenger seats'],
    line: 'Three rows and seven seats, with massaging front seats.',
    addOns: COMMON_ADD_ONS,
    refuelDollars: null,
  },
  {
    id: 'mustang-2021',
    year: 2021,
    make: 'Ford',
    model: 'Mustang EcoBoost',
    title: '2021 Ford Mustang EcoBoost',
    carClass: 'Car',
    seats: 4,
    largeBags: 1,
    mpg: 24,
    transmission: 'Automatic',
    fuel: 'Gas',
    basePriceDollars: 67,
    depositDollars: 150,
    rating: { average: 4.97, count: 144, asOf: '2026-12-15' },
    features: [
      'Backup camera',
      'Blind spot warning',
      'Brake assist',
      'Lane departure warning',
      'Lane keeping assist',
      'Apple CarPlay',
      'Android Auto',
      'Bluetooth',
      'USB charger',
      'USB input',
      'GPS',
    ],
    line: 'Four seats, automatic, with Apple CarPlay and Android Auto.',
    addOns: [...COMMON_ADD_ONS, 'refuel'],
    refuelDollars: 50,
  },
  {
    id: 'mirage-2023',
    year: 2023,
    make: 'Mitsubishi',
    model: 'Mirage G4',
    title: '2023 Mitsubishi Mirage G4',
    carClass: 'Car',
    seats: 5,
    largeBags: 1,
    mpg: 38,
    transmission: 'Automatic',
    fuel: 'Gas',
    basePriceDollars: 32,
    depositDollars: 100,
    rating: { average: 4.97, count: 104, asOf: '2026-12-15' },
    features: ['Backup camera', 'Blind spot warning', 'Brake assist', 'AUX input', 'USB charger'],
    line: 'A small sedan that gets 38 MPG.',
    addOns: [...COMMON_ADD_ONS, 'refuel'],
    refuelDollars: 37,
  },
  {
    id: 'gladiator-2023',
    year: 2023,
    make: 'Jeep',
    model: 'Gladiator Sport S',
    title: '2023 Jeep Gladiator Sport S',
    carClass: 'Truck',
    seats: 5,
    largeBags: 4,
    mpg: 20,
    transmission: 'Automatic',
    fuel: 'Gas',
    basePriceDollars: 76,
    depositDollars: 150,
    rating: { average: 4.97, count: 38, asOf: '2026-12-15' },
    features: [
      'All-wheel drive',
      'Backup camera',
      'Blind spot warning',
      'Brake assist',
      'Apple CarPlay',
      'Android Auto',
      'Bluetooth',
      'USB charger',
      'USB input',
      'Sunroof',
    ],
    line: 'A five-seat Jeep truck with an open bed and all-wheel drive.',
    addOns: [...COMMON_ADD_ONS, 'refuel'],
    refuelDollars: 55,
  },
]

describe('the five cars', () => {
  it('are exactly these five, in this order, with these exact facts', () => {
    expect(FLEET).toHaveLength(5)
    expect([...CAR_IDS]).toEqual(CARS.map((c) => c.id))
    FLEET.forEach((car, i) => {
      const { photoOrder: _photos, ...facts } = car
      expect({ ...facts, features: [...facts.features], addOns: [...facts.addOns] }).toEqual(CARS[i])
    })
  })

  it('start with a floor of 45% of the base price, the deposit and no pause', () => {
    expect(FLOOR_DEFAULT_PCT).toBe(45)
    const floors: Record<CarId, [base: number, floor: number, deposit: number]> = {
      'explorer-2024': [5400, 2430, 150],
      'explorer-2025': [5800, 2610, 150],
      'mustang-2021': [6700, 3015, 150],
      'mirage-2023': [3200, 1440, 100],
      'gladiator-2023': [7600, 3420, 150],
    }
    for (const car of FLEET) {
      const [basePrice, floor, deposit] = floors[car.id]
      expect(defaultCarSettings(car)).toEqual({ basePrice, floor, deposit, paused: false })
      expect(floor).toBe((basePrice * 45) / 100)
    }
  })

  it('offer these add-ons at these prices, refuel per car and never on the Explorers', () => {
    expect(ADD_ONS.map((a) => [a.id, a.name, a.priceDollars, a.detail])).toEqual([
      ['cooler-38', 'Igloo 38-qt cooler with wheels', 25, null],
      ['cooler-12', 'Igloo 12-qt cooler', 20, null],
      ['booster-black', 'Black Chicco booster seat', 25, null],
      ['booster-pink', 'Pink Cosco booster seat', 10, null],
      ['refuel', 'Prepaid refuel', null, 'Return the car at any fuel level.'],
    ])
    const refuel = Object.fromEntries(FLEET.map((car) => [car.id, addOnPriceCents(car, 'refuel')]))
    expect(refuel).toEqual({
      'explorer-2024': null,
      'explorer-2025': null,
      'mustang-2021': 5000,
      'mirage-2023': 3700,
      'gladiator-2023': 5500,
    })
  })

  it('share the rules of the road as written', () => {
    expect(ROAD_RULES).toEqual([
      { title: 'No smoking allowed.', body: 'Smoking in any vehicle will result in a $150 fine.' },
      { title: 'Keep the vehicle tidy.', body: 'Unreasonably dirty vehicles may result in a $150 fine.' },
      { title: 'Refuel the vehicle.', body: 'Missing fuel may result in an additional fee.' },
      { title: 'No off-roading.', body: null },
    ])
  })

  it('price with the approved discount names and the default rules', () => {
    expect(DISCOUNT_NAMES).toEqual({
      d3: '3+ day discount',
      d7: 'Weekly discount',
      d14: '2-week discount',
      d21: '3-week discount',
      d30: 'Monthly discount',
      gap: 'Gap deal',
    })
    expect(defaultState('2027-03-01').rules).toEqual({
      tiers: [
        { id: 'd3', minDays: 3, pct: 10 },
        { id: 'd7', minDays: 7, pct: 15 },
        { id: 'd14', minDays: 14, pct: 20 },
        { id: 'd21', minDays: 21, pct: 25 },
        { id: 'd30', minDays: 30, pct: 50 },
      ],
      gap: { pct: 30, maxDays: 7 },
    })
  })
})

describe('the business facts', () => {
  it('name these ten areas in this order', () => {
    expect([...siteConfig.areas]).toEqual([
      'Niceville',
      'Crestview',
      'Mary Esther',
      'Fort Walton',
      'Shalimar',
      'Valparaiso',
      'Destin',
      'Freeport',
      'Sandestin',
      'Santa Rosa',
    ])
  })

  it('list the two phones in order and the one email', () => {
    expect(siteConfig.phones).toEqual([
      { display: '(850) 368-8854', e164: '+18503688854' },
      { display: '(347) 639-8695', e164: '+13476398695' },
    ])
    expect(siteConfig.email).toBe('touchroadrentals@gmail.com')
  })

  it('offer the two pick-up spots, with no house number on Palm Street', () => {
    expect(siteConfig.spots).toEqual([
      { id: 'vps', name: 'Destin-Fort Walton Beach Airport (VPS)', short: 'Airport (VPS)', note: null },
      { id: 'palm', name: 'Palm Street, Destin', short: 'Palm Street', note: 'We send the exact address when we confirm your trip.' },
    ])
    const palm = siteConfig.spots[1]
    for (const text of [palm.name, palm.short, palm.note]) expect(text).not.toMatch(/\d/)
  })

  it('take the rest at pick-up by these four ways', () => {
    expect(PAY_REST_METHODS.map((m) => m.name)).toEqual(['PayPal', 'Venmo', 'Zelle', 'Apple Pay'])
  })
})

describe('the forty reviews', () => {
  const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']
  const source = readFileSync(new URL('../../docs/BUILD-BRIEFS/reviews-source.txt', import.meta.url), 'utf8')

  /** The source file: a car id line, then `Name | Month D, YYYY | text` lines. */
  function parse(text: string) {
    const out: { carId: string; name: string; dateLabel: string; date: string; text: string }[] = []
    let carId = ''
    for (const line of text.split('\n')) {
      if (line.trim() === '') continue
      const parts = line.split(' | ')
      if (parts.length === 1) {
        carId = line.trim()
        continue
      }
      const [name, dateLabel, ...rest] = parts
      const m = /^([A-Z][a-z]+) (\d{1,2}), (\d{4})$/.exec(dateLabel)
      if (!m) throw new Error(`bad date in: ${line}`)
      const month = String(MONTHS.indexOf(m[1]) + 1).padStart(2, '0')
      out.push({ carId, name, dateLabel, date: `${m[3]}-${month}-${m[2].padStart(2, '0')}`, text: rest.join(' | ') })
    }
    return out
  }

  const expected = parse(source)

  it('come from a source of 40, 8 per car', () => {
    expect(expected).toHaveLength(40)
    for (const id of CAR_IDS) expect(expected.filter((r) => r.carId === id)).toHaveLength(8)
  })

  it('match the source word for word, in order: name, date and text', () => {
    expect(REVIEWS).toHaveLength(40)
    REVIEWS.forEach((review, i) => {
      const want = expected[i]
      expect(review.carId).toBe(want.carId)
      expect(review.name).toBe(want.name)
      expect(review.date).toBe(want.date)
      expect(reviewDateLabel(review.date)).toBe(want.dateLabel)
      expect(review.text).toBe(want.text)
    })
  })

  it('keep stable ids, 8 per car', () => {
    for (const id of CAR_IDS) {
      const mine = reviewsFor(id)
      expect(mine).toHaveLength(8)
      expect(mine.map((r) => r.id)).toEqual([1, 2, 3, 4, 5, 6, 7, 8].map((n) => `${id}-${n}`))
    }
    expect(new Set(REVIEWS.map((r) => r.id)).size).toBe(40)
  })
})

describe('deposits and ready-made texts', () => {
  it('pay deposits through exactly these two links', () => {
    expect(DEPOSIT_LINKS).toEqual({
      100: 'https://buy.stripe.com/14A28q4Qy5aw74w53BcQU0n',
      150: 'https://buy.stripe.com/eVq14m4Qy5awfB253BcQU0o',
    })
  })

  it('set client_reference_id and prefilled_email on the deposit link', () => {
    expect(depositLink(150, 'req_42-abc', 'jane@example.com')).toBe(
      'https://buy.stripe.com/eVq14m4Qy5awfB253BcQU0o?client_reference_id=req_42-abc&prefilled_email=jane%40example.com',
    )
    expect(depositLink(100, 'req_42-abc')).toBe('https://buy.stripe.com/14A28q4Qy5aw74w53BcQU0n?client_reference_id=req_42-abc')
  })

  it('fill exactly the approved templates', () => {
    expect(siteConfig.copy.ownerText).toBe(
      'Hi {firstName}, this is Touch Road Rentals. Your {car} is confirmed for {start} to {end}. Pick-up: {spot}. Please pay your ${deposit} deposit here: {link}',
    )
    expect(siteConfig.copy.customerText).toBe('Hi, I just sent a request on your site: {car}, {start} to {end}. Ref {ref}.')
    const { quote } = quoteTrip(defaultState('2027-03-01'), 'mirage-2023', '2027-03-05', '2027-03-08')
    const request = {
      id: 'req_42-abc',
      ref: 'TR-7K3Q9',
      name: 'Jane Doe',
      email: 'jane@example.com',
      carId: 'mirage-2023' as const,
      start: '2027-03-05',
      end: '2027-03-08',
      spot: 'palm' as const,
      quote,
    }
    expect(ownerTextToCustomer(request)).toBe(
      'Hi Jane, this is Touch Road Rentals. Your 2023 Mitsubishi Mirage G4 is confirmed for Mar 5 to Mar 8. ' +
        'Pick-up: Palm Street, Destin. Please pay your $100 deposit here: ' +
        'https://buy.stripe.com/14A28q4Qy5aw74w53BcQU0n?client_reference_id=req_42-abc&prefilled_email=jane%40example.com',
    )
    expect(customerTextToOwner(request)).toBe(
      fill(siteConfig.copy.customerText, { car: '2023 Mitsubishi Mirage G4', start: 'Mar 5', end: 'Mar 8', ref: 'TR-7K3Q9' }),
    )
    expect(customerTextToOwner(request)).toBe(
      'Hi, I just sent a request on your site: 2023 Mitsubishi Mirage G4, Mar 5 to Mar 8. Ref TR-7K3Q9.',
    )
  })
})
