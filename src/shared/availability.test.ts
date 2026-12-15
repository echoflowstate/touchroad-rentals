import { firstClash, fitsGap, holdsDays, rangeProblem, takenDays, tripDays } from './availability'
import { addDays } from './dates'
import { MAX_TRIP_DAYS } from './rules'
import type { BookingRequest, CarId, ISODate, RequestStatus } from './types'

const TODAY = '2027-03-01'
const CAR: CarId = 'mirage-2023'

type Held = Pick<BookingRequest, 'id' | 'carId' | 'start' | 'end' | 'status'>

function request(id: string, status: RequestStatus, start: ISODate, end: ISODate, carId: CarId = CAR): Held {
  return { id, carId, start, end, status }
}

function problem(start: ISODate, end: ISODate, taken: ReadonlySet<ISODate> = new Set(), paused = false) {
  return rangeProblem({ start, end, today: TODAY, taken, paused })
}

describe('taken days', () => {
  it('include the days the owner marked', () => {
    const taken = takenDays(CAR, ['2027-03-05'], [])
    expect(taken.has('2027-03-05')).toBe(true)
    expect(taken.has('2027-03-06')).toBe(false)
  })

  it('include confirmed and paid requests, start through end, both included', () => {
    for (const status of ['confirmed', 'paid'] as const) {
      const taken = takenDays(CAR, [], [request('a', status, '2027-03-10', '2027-03-12')])
      expect([...taken].sort()).toEqual(['2027-03-10', '2027-03-11', '2027-03-12'])
    }
  })

  it('leave out requested-only and declined requests', () => {
    for (const status of ['requested', 'declined'] as const) {
      expect(takenDays(CAR, [], [request('a', status, '2027-03-10', '2027-03-12')]).size).toBe(0)
    }
    expect(holdsDays('requested')).toBe(false)
    expect(holdsDays('declined')).toBe(false)
    expect(holdsDays('confirmed')).toBe(true)
    expect(holdsDays('paid')).toBe(true)
  })

  it('leave out requests on another car', () => {
    const other = request('a', 'confirmed', '2027-03-10', '2027-03-12', 'gladiator-2023')
    expect(takenDays(CAR, [], [other]).size).toBe(0)
    expect(takenDays('gladiator-2023', [], [other]).size).toBe(3)
  })

  it('take the one day of a same-day request', () => {
    expect([...takenDays(CAR, [], [request('a', 'paid', '2027-03-10', '2027-03-10')])]).toEqual(['2027-03-10'])
  })

  it('leave the request itself out with exceptId, and keep everything else', () => {
    const requests = [
      request('a', 'confirmed', '2027-03-10', '2027-03-12'),
      request('b', 'paid', '2027-03-20', '2027-03-21'),
    ]
    const all = takenDays(CAR, ['2027-03-11', '2027-03-30'], requests)
    expect([...all].sort()).toEqual(['2027-03-10', '2027-03-11', '2027-03-12', '2027-03-20', '2027-03-21', '2027-03-30'])
    const withoutA = takenDays(CAR, ['2027-03-11', '2027-03-30'], requests, 'a')
    expect([...withoutA].sort()).toEqual(['2027-03-11', '2027-03-20', '2027-03-21', '2027-03-30'])
  })
})

describe('what can be requested', () => {
  it('refuses a taken day and allows a free one', () => {
    const taken = takenDays(CAR, ['2027-03-05'], [])
    expect(problem('2027-03-03', '2027-03-05', taken)).toBe('DATES_TAKEN')
    expect(problem('2027-03-05', '2027-03-07', taken)).toBe('DATES_TAKEN')
    expect(problem('2027-03-05', '2027-03-05', taken)).toBe('DATES_TAKEN')
    expect(problem('2027-03-03', '2027-03-04', taken)).toBeNull()
    expect(problem('2027-03-06', '2027-03-08', taken)).toBeNull()
    expect(firstClash(taken, '2027-03-02', '2027-03-09')).toBe('2027-03-05')
    expect(firstClash(taken, '2027-03-06', '2027-03-09')).toBeNull()
  })

  it('refuses days held by confirmed and paid requests, not by requested or declined ones', () => {
    const held = (status: RequestStatus) => takenDays(CAR, [], [request('a', status, '2027-03-10', '2027-03-12')])
    expect(problem('2027-03-12', '2027-03-14', held('confirmed'))).toBe('DATES_TAKEN')
    expect(problem('2027-03-08', '2027-03-10', held('paid'))).toBe('DATES_TAKEN')
    expect(problem('2027-03-10', '2027-03-12', held('requested'))).toBeNull()
    expect(problem('2027-03-10', '2027-03-12', held('declined'))).toBeNull()
  })

  it('refuses a start before today and allows today', () => {
    expect(problem('2027-02-28', '2027-03-03')).toBe('START_IN_PAST')
    expect(problem(TODAY, '2027-03-03')).toBeNull()
    expect(problem(TODAY, TODAY)).toBeNull()
  })

  it('allows 90 days and refuses 91', () => {
    expect(problem(TODAY, addDays(TODAY, MAX_TRIP_DAYS))).toBeNull()
    expect(problem(TODAY, addDays(TODAY, MAX_TRIP_DAYS + 1))).toBe('TOO_LONG')
    expect(MAX_TRIP_DAYS).toBe(90)
  })

  it('allows end equal to start and refuses end before start', () => {
    expect(problem('2027-03-05', '2027-03-05')).toBeNull()
    expect(problem('2027-03-05', '2027-03-04')).toBe('END_BEFORE_START')
  })

  it('refuses a paused car and allows it again when not paused', () => {
    expect(problem('2027-03-05', '2027-03-08', new Set(), true)).toBe('CAR_PAUSED')
    expect(problem('2027-03-05', '2027-03-08', new Set(), false)).toBeNull()
  })

  it('refuses dates that are not real dates', () => {
    for (const [start, end] of [
      ['', ''],
      ['2027-03-05', ''],
      ['2027-02-29', '2027-03-04'],
      ['2027-3-5', '2027-03-08'],
      ['2027-03-05', '2027-03-32'],
    ]) {
      expect(problem(start, end)).toBe('BAD_DATES')
    }
  })
})

describe('trip days', () => {
  it('run from start through end, both included', () => {
    expect(tripDays('2027-03-30', '2027-04-02')).toEqual(['2027-03-30', '2027-03-31', '2027-04-01', '2027-04-02'])
    expect(tripDays('2027-03-05', '2027-03-05')).toEqual(['2027-03-05'])
    expect(tripDays('2027-03-05', '2027-03-01')).toEqual(['2027-03-05'])
  })
})

describe('the gap test', () => {
  const seven = new Set(['2027-03-04', '2027-03-12'])

  it('holds inside a free run of at most maxDays with a taken day on both sides', () => {
    expect(fitsGap(seven, '2027-03-05', '2027-03-11', 7)).toBe(true)
    expect(fitsGap(seven, '2027-03-08', '2027-03-08', 7)).toBe(true)
    expect(fitsGap(seven, '2027-03-05', '2027-03-11', 6)).toBe(false)
    expect(fitsGap(seven, '2027-03-05', '2027-03-11', 30)).toBe(true)
  })

  it('fails on a run of 8, on one side open, on a taken day, and when maxDays is under 1', () => {
    expect(fitsGap(new Set(['2027-03-04', '2027-03-13']), '2027-03-05', '2027-03-11', 7)).toBe(false)
    expect(fitsGap(new Set(['2027-03-04']), '2027-03-05', '2027-03-06', 7)).toBe(false)
    expect(fitsGap(new Set(['2027-03-12']), '2027-03-10', '2027-03-11', 7)).toBe(false)
    expect(fitsGap(seven, '2027-03-04', '2027-03-06', 7)).toBe(false)
    expect(fitsGap(seven, '2027-03-11', '2027-03-12', 7)).toBe(false)
    expect(fitsGap(seven, '2027-03-05', '2027-03-06', 0)).toBe(false)
  })

  it('counts one free day between two taken days as a gap of 1', () => {
    const one = new Set(['2027-03-04', '2027-03-06'])
    expect(fitsGap(one, '2027-03-05', '2027-03-05', 1)).toBe(true)
    expect(fitsGap(one, '2027-03-05', '2027-03-05', 7)).toBe(true)
  })
})
