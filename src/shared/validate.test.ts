import { DEFAULT_RULES, LIMITS } from './rules'
import {
  isEmail,
  isMobile,
  mobileDigits,
  mobileE164,
  validateCarPatch,
  validateDaysBody,
  validateRequestInput,
  validateRules,
} from './validate'

const GOOD = {
  carId: 'mirage-2023',
  start: '2027-03-05',
  end: '2027-03-08',
  spot: 'vps',
  addOns: ['refuel', 'cooler-12'],
  payRest: 'zelle',
  name: '  Jane Doe ',
  mobile: '(555) 234-5678',
  email: 'jane@example.com',
  note: 'Flight lands at 3pm',
  shownTotal: 12345,
  website: '',
}

function fields(raw: unknown): string[] {
  const result = validateRequestInput(raw)
  return result.ok ? [] : result.errors.map((e) => e.field)
}

describe('a request from the form', () => {
  it('passes when every field is good, trimmed, add-ons once each', () => {
    const result = validateRequestInput({ ...GOOD, addOns: ['refuel', 'cooler-12', 'refuel'] })
    expect(result).toEqual({
      ok: true,
      value: { ...GOOD, name: 'Jane Doe', addOns: ['refuel', 'cooler-12'] },
    })
  })

  it('passes with no add-ons at all', () => {
    const { addOns: _addOns, ...rest } = GOOD
    expect(fields(rest)).toEqual([])
    expect(fields({ ...GOOD, addOns: [] })).toEqual([])
  })

  it('names each bad field', () => {
    expect(fields({ ...GOOD, carId: 'tesla' })).toEqual(['carId', 'addOns'])
    expect(fields({ ...GOOD, start: '2027-02-30' })).toEqual(['start'])
    expect(fields({ ...GOOD, end: '' })).toEqual(['end'])
    expect(fields({ ...GOOD, spot: 'beach' })).toEqual(['spot'])
    expect(fields({ ...GOOD, payRest: 'cash' })).toEqual(['payRest'])
    expect(fields({ ...GOOD, name: 'J' })).toEqual(['name'])
    expect(fields({ ...GOOD, name: '12' })).toEqual(['name'])
    expect(fields({ ...GOOD, name: 'x'.repeat(LIMITS.nameMax + 1) })).toEqual(['name'])
    expect(fields({ ...GOOD, mobile: '555-234' })).toEqual(['mobile'])
    expect(fields({ ...GOOD, email: 'jane@example' })).toEqual(['email'])
    expect(fields({ ...GOOD, note: 'n'.repeat(LIMITS.noteMax + 1) })).toEqual(['note'])
    expect(fields({ ...GOOD, note: 'n'.repeat(LIMITS.noteMax) })).toEqual([])
    expect(fields(null)).toEqual(['carId', 'start', 'end', 'spot', 'payRest', 'name', 'mobile', 'email', 'shownTotal'])
  })

  it('refuses an add-on the car does not offer, an unknown one, and add-ons that are not a list', () => {
    expect(fields({ ...GOOD, carId: 'explorer-2024', addOns: ['refuel'] })).toEqual(['addOns'])
    expect(fields({ ...GOOD, addOns: ['cooler-99'] })).toEqual(['addOns'])
    expect(fields({ ...GOOD, addOns: [3] })).toEqual(['addOns'])
    expect(fields({ ...GOOD, addOns: 'refuel' })).toEqual(['addOns'])
    expect(fields({ ...GOOD, carId: 'gladiator-2023', addOns: ['refuel', 'booster-black'] })).toEqual([])
  })

  it('needs a whole, non-negative shown total in cents', () => {
    expect(fields({ ...GOOD, shownTotal: 0 })).toEqual([])
    for (const shownTotal of [12.5, -1, '12345', undefined, Number.NaN, 2 ** 53]) {
      expect(fields({ ...GOOD, shownTotal })).toEqual(['shownTotal'])
    }
  })

  it('passes the honeypot through for the server to check', () => {
    const result = validateRequestInput({ ...GOOD, website: 'http://spam' })
    expect(result.ok && result.value.website).toBe('http://spam')
  })

  it('says the note limit the way it is enforced', () => {
    const result = validateRequestInput({ ...GOOD, note: 'n'.repeat(LIMITS.noteMax + 1) })
    expect(result.ok ? null : result.errors[0].message).toBe(`Keep the note to ${LIMITS.noteMax} characters or fewer.`)
  })
})

describe('mobile numbers', () => {
  it('accept US numbers in the usual shapes and give them in E.164', () => {
    for (const typed of ['(555) 234-5678', '555-234-5678', '555.234.5678', '5552345678', '1 555 234 5678', '+1 (555) 234-5678', '+15552345678']) {
      expect(mobileE164(typed)).toBe('+15552345678')
      expect(isMobile(typed)).toBe(true)
    }
  })

  it('accept other countries with a leading plus', () => {
    expect(mobileE164('+44 7700 900123')).toBe('+447700900123')
    expect(mobileE164('+33 6 12 34 56 78')).toBe('+33612345678')
  })

  it('refuse what cannot be texted', () => {
    for (const typed of [
      '',
      '555-2345',
      '555-234-567',
      '+1 555 234 567',
      '123-456-7890',
      '555-123-4567',
      '5552345678abc',
      '555 234 5678 ext 2',
      '++15552345678',
      '44 7700 900123',
      '+44 77',
      '+1234567890123456',
      '((((((((((',
    ]) {
      expect(isMobile(typed)).toBe(false)
    }
  })

  it('keeps digits only', () => {
    expect(mobileDigits('+1 (555) 234-5678')).toBe('15552345678')
  })
})

describe('email addresses', () => {
  it('accept a plain address and refuse a broken one', () => {
    expect(isEmail('jane@example.com')).toBe(true)
    expect(isEmail('jane.doe+trip@mail.example.co')).toBe(true)
    for (const bad of ['jane', 'jane@', 'jane@example', 'jane@example.c', 'jane doe@example.com', 'a@b@example.com', '']) {
      expect(isEmail(bad)).toBe(false)
    }
    expect(isEmail(`${'a'.repeat(LIMITS.emailMax)}@example.com`)).toBe(false)
  })
})

describe('owner car changes', () => {
  it('pass any good subset', () => {
    expect(validateCarPatch({ basePrice: 6000, floor: 2700, deposit: 100, paused: true })).toEqual({
      ok: true,
      value: { basePrice: 6000, floor: 2700, deposit: 100, paused: true },
    })
    expect(validateCarPatch({ deposit: 150 })).toEqual({ ok: true, value: { deposit: 150 } })
    expect(validateCarPatch({})).toEqual({ ok: true, value: {} })
  })

  it('refuse a deposit with no payment link, prices out of range or not whole cents, and a non-boolean pause', () => {
    const bad = (raw: unknown) => {
      const result = validateCarPatch(raw)
      return result.ok ? [] : result.errors
    }
    expect(bad({ deposit: 200 })).toEqual([{ field: 'deposit', message: 'Deposit is $100 or $150.' }])
    expect(bad({ deposit: '150' }).map((e) => e.field)).toEqual(['deposit'])
    expect(bad({ basePrice: LIMITS.priceMin - 1 }).map((e) => e.field)).toEqual(['basePrice'])
    expect(bad({ basePrice: LIMITS.priceMax + 1 }).map((e) => e.field)).toEqual(['basePrice'])
    expect(bad({ floor: 2430.5 }).map((e) => e.field)).toEqual(['floor'])
    expect(bad({ paused: 'yes' }).map((e) => e.field)).toEqual(['paused'])
    expect(bad({ basePrice: LIMITS.priceMin, floor: LIMITS.priceMax })).toEqual([])
  })
})

describe('owner discount rules', () => {
  const copy = () => JSON.parse(JSON.stringify(DEFAULT_RULES))

  it('pass the defaults', () => {
    expect(validateRules(copy())).toEqual({ ok: true, value: DEFAULT_RULES })
  })

  it('pass the edges of every limit', () => {
    const rules = copy()
    rules.tiers[0] = { id: 'd3', minDays: 1, pct: 0 }
    rules.tiers[4] = { id: 'd30', minDays: LIMITS.minDaysMax, pct: LIMITS.pctMax }
    rules.gap = { pct: LIMITS.pctMax, maxDays: LIMITS.gapMaxDaysMax }
    expect(validateRules(rules).ok).toBe(true)
  })

  it('refuse a percent over the limit, tiers out of order, a missing tier and a gap too long', () => {
    const field = (rules: unknown) => {
      const result = validateRules(rules)
      return result.ok ? [] : result.errors.map((e) => e.field)
    }
    const highPct = copy()
    highPct.tiers[1].pct = LIMITS.pctMax + 1
    expect(field(highPct)).toEqual(['tiers.d7'])
    const order = copy()
    order.tiers[2].minDays = 7
    expect(field(order)).toEqual(['tiers.d14'])
    const missing = copy()
    missing.tiers.pop()
    expect(field(missing)).toEqual(['tiers.d30'])
    const longGap = copy()
    longGap.gap.maxDays = LIMITS.gapMaxDaysMax + 1
    expect(field(longGap)).toEqual(['gap.maxDays'])
    const fraction = copy()
    fraction.gap.pct = 12.5
    expect(field(fraction)).toEqual(['gap.pct'])
    expect(field(null)).toEqual(['tiers.d3', 'tiers.d7', 'tiers.d14', 'tiers.d21', 'tiers.d30', 'gap.pct', 'gap.maxDays'])
  })
})

describe('owner day changes', () => {
  it('pass a good body, dates once each and sorted', () => {
    expect(validateDaysBody({ carId: 'mirage-2023', dates: ['2027-03-05', '2027-03-04', '2027-03-05'], action: 'taken' })).toEqual({
      ok: true,
      value: { carId: 'mirage-2023', dates: ['2027-03-04', '2027-03-05'], action: 'taken', price: undefined },
    })
    expect(validateDaysBody({ carId: 'mirage-2023', dates: ['2027-03-05'], action: 'price', price: 2900 })).toMatchObject({
      ok: true,
      value: { price: 2900 },
    })
  })

  it('refuse an unknown car, no dates, too many dates, a bad date, an unknown action and a missing price', () => {
    const field = (raw: unknown) => {
      const result = validateDaysBody(raw)
      return result.ok ? [] : result.errors.map((e) => e.field)
    }
    const body = { carId: 'mirage-2023', dates: ['2027-03-05'], action: 'free' }
    expect(field(body)).toEqual([])
    expect(field({ ...body, carId: 'bus' })).toEqual(['carId'])
    expect(field({ ...body, dates: [] })).toEqual(['dates'])
    expect(field({ ...body, dates: Array.from({ length: LIMITS.datesMax }, () => '2027-03-05') })).toEqual([])
    expect(field({ ...body, dates: Array.from({ length: LIMITS.datesMax + 1 }, () => '2027-03-05') })).toEqual(['dates'])
    expect(field({ ...body, dates: ['2027-02-29'] })).toEqual(['dates'])
    expect(field({ ...body, action: 'delete' })).toEqual(['action'])
    expect(field({ ...body, action: 'price' })).toEqual(['price'])
    expect(field({ ...body, action: 'price', price: 99 })).toEqual(['price'])
  })
})
