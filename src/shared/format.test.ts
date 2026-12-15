import { dollars, money, moneyExact } from './format'

describe('money', () => {
  it('shows whole dollars without cents and cents when there are any', () => {
    expect(money(5400)).toBe('$54')
    expect(money(0)).toBe('$0')
    expect(money(5450)).toBe('$54.50')
    expect(money(5405)).toBe('$54.05')
    expect(money(123456)).toBe('$1,234.56')
    expect(money(100000000)).toBe('$1,000,000')
  })

  it('puts a minus in front of a negative amount and shows nothing odd for junk', () => {
    expect(money(-500)).toBe('-$5')
    expect(money(-1)).toBe('-$0.01')
    expect(money(Number.NaN)).toBe('$0')
    expect(money(Number.POSITIVE_INFINITY)).toBe('$0')
  })

  it('always shows two decimals in the exact form', () => {
    expect(moneyExact(5400)).toBe('$54.00')
    expect(moneyExact(123456)).toBe('$1,234.56')
    expect(moneyExact(-5)).toBe('-$0.05')
  })

  it('rounds to whole dollars', () => {
    expect(dollars(5400)).toBe(54)
    expect(dollars(5450)).toBe(55)
    expect(dollars(5449)).toBe(54)
  })
})
