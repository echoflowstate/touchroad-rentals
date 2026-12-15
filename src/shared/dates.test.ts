import {
  addDays,
  dayLabel,
  diffDays,
  eachDay,
  fromUTCms,
  isISODate,
  longDate,
  monthLabel,
  rangeLabel,
  shortDate,
  toUTCms,
  todayInChicago,
  weekday,
} from './dates'

const at = (iso: string) => todayInChicago(new Date(iso))

describe('ISO dates', () => {
  it('accepts real calendar dates', () => {
    for (const d of ['2027-03-01', '2027-12-31', '2028-02-29', '2000-02-29', '2027-01-01']) expect(isISODate(d)).toBe(true)
  })

  it('refuses anything else', () => {
    for (const d of ['2027-02-29', '1900-02-29', '2027-13-01', '2027-00-10', '2027-01-32', '2027-04-31', '2027-1-1', ' 2027-01-01', '2027-01-01T00:00', '', 'tomorrow']) {
      expect(isISODate(d)).toBe(false)
    }
    for (const v of [null, undefined, 20270301, new Date(0), {}]) expect(isISODate(v)).toBe(false)
  })

  it('round-trips through UTC milliseconds and throws on a malformed date', () => {
    expect(fromUTCms(toUTCms('2027-03-01'))).toBe('2027-03-01')
    expect(toUTCms('2027-03-01')).toBe(Date.UTC(2027, 2, 1))
    expect(() => toUTCms('03/01/2027')).toThrow()
  })
})

describe('date arithmetic', () => {
  it('adds days across month, year, leap day and daylight saving changes', () => {
    expect(addDays('2027-02-28', 1)).toBe('2027-03-01')
    expect(addDays('2028-02-28', 1)).toBe('2028-02-29')
    expect(addDays('2027-12-31', 1)).toBe('2028-01-01')
    expect(addDays('2027-03-01', -1)).toBe('2027-02-28')
    expect(addDays('2027-03-13', 1)).toBe('2027-03-14')
    expect(addDays('2027-03-14', 1)).toBe('2027-03-15')
    expect(addDays('2027-11-07', 1)).toBe('2027-11-08')
    expect(addDays('2027-03-01', 0)).toBe('2027-03-01')
  })

  it('counts whole days between two dates, negative when backwards', () => {
    expect(diffDays('2027-03-01', '2027-03-31')).toBe(30)
    expect(diffDays('2027-03-01', '2027-03-01')).toBe(0)
    expect(diffDays('2027-03-31', '2027-03-01')).toBe(-30)
    expect(diffDays('2027-03-01', '2027-11-08')).toBe(252)
    expect(diffDays('2027-01-01', '2028-01-01')).toBe(365)
    expect(diffDays('2028-01-01', '2029-01-01')).toBe(366)
  })

  it('lists every day from start through end, both included', () => {
    expect(eachDay('2027-02-27', '2027-03-02')).toEqual(['2027-02-27', '2027-02-28', '2027-03-01', '2027-03-02'])
    expect(eachDay('2027-03-01', '2027-03-01')).toEqual(['2027-03-01'])
    expect(eachDay('2027-03-02', '2027-03-01')).toEqual([])
  })

  it('knows the weekday', () => {
    expect(weekday('2027-03-01')).toBe(1)
    expect(weekday('2027-03-14')).toBe(0)
    expect(weekday('2027-03-06')).toBe(6)
  })
})

describe('today in Chicago', () => {
  it('is still the day before around midnight UTC', () => {
    expect(at('2027-03-02T05:30:00Z')).toBe('2027-03-01')
    expect(at('2027-03-02T05:59:59Z')).toBe('2027-03-01')
    expect(at('2027-03-02T06:00:00Z')).toBe('2027-03-02')
    expect(at('2027-03-01T12:00:00Z')).toBe('2027-03-01')
    expect(at('2028-01-01T05:59:59Z')).toBe('2027-12-31')
    expect(at('2028-01-01T06:00:00Z')).toBe('2028-01-01')
  })

  it('moves to UTC-5 on the day daylight saving starts (Mar 14, 2027)', () => {
    expect(at('2027-03-14T05:59:59Z')).toBe('2027-03-13')
    expect(at('2027-03-14T06:00:00Z')).toBe('2027-03-14')
    expect(at('2027-03-14T08:00:00Z')).toBe('2027-03-14')
    expect(at('2027-03-15T04:59:59Z')).toBe('2027-03-14')
    expect(at('2027-03-15T05:00:00Z')).toBe('2027-03-15')
  })

  it('moves back to UTC-6 on the day daylight saving ends (Nov 7, 2027)', () => {
    expect(at('2027-11-07T04:59:59Z')).toBe('2027-11-06')
    expect(at('2027-11-07T05:00:00Z')).toBe('2027-11-07')
    expect(at('2027-11-07T07:30:00Z')).toBe('2027-11-07')
    expect(at('2027-11-08T05:59:59Z')).toBe('2027-11-07')
    expect(at('2027-11-08T06:00:00Z')).toBe('2027-11-08')
  })

  it('gives a real ISO date', () => {
    expect(isISODate(at('2027-06-30T23:59:59Z'))).toBe(true)
  })
})

describe('date labels', () => {
  it('writes short, day, long and month labels', () => {
    expect(shortDate('2026-12-20')).toBe('Dec 20')
    expect(dayLabel('2026-12-19')).toBe('Sat, Dec 19')
    expect(longDate('2026-12-20')).toBe('December 20, 2026')
    expect(monthLabel('2027-03-01')).toBe('March 2027')
  })

  it('joins a range with a plain hyphen', () => {
    expect(rangeLabel('2026-12-20', '2027-01-03')).toBe('Dec 20 - Jan 3')
  })
})
