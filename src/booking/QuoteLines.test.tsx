import { render, screen } from '@testing-library/react'
import type { Quote, QuoteDayLine } from '../shared/types'
import { QuoteLines } from './QuoteLines'

/* Hand-built quotes: only the day lines and the numbers shown matter here. */
function quoteOf(prices: number[], start = '2026-12-20'): Quote {
  const dayLines: QuoteDayLine[] = prices.map((price, i) => ({
    date: `2026-12-${String(20 + i).padStart(2, '0')}`,
    price,
    custom: false,
  }))
  const subtotal = prices.reduce((a, b) => a + b, 0)
  return {
    carId: 'mirage-2023',
    start,
    end: `2026-12-${String(20 + prices.length).padStart(2, '0')}`,
    days: prices.length,
    dayLines,
    subtotal,
    discount: null,
    afterDiscount: subtotal,
    addOns: [],
    addOnsTotal: 0,
    total: subtotal,
    bookingFee: 0,
    deposit: 10000,
  }
}

describe('QuoteLines date ranges', () => {
  it('one price group: the days line shows and no date range sits under it', () => {
    const { container } = render(<QuoteLines quote={quoteOf([3200, 3200, 3200])} />)
    expect(screen.getByText('3 days x $32')).toBeInTheDocument()
    expect(container.textContent).not.toMatch(/Dec 20/)
    expect(container.textContent).not.toMatch(/Dec 22/)
  })

  it('two or more price groups: each group keeps its date range', () => {
    const { container } = render(<QuoteLines quote={quoteOf([3200, 3200, 4500, 4500, 4500, 5000])} />)
    expect(screen.getByText('2 days x $32')).toBeInTheDocument()
    expect(screen.getByText('3 days x $45')).toBeInTheDocument()
    expect(screen.getByText('1 day x $50')).toBeInTheDocument()
    expect(screen.getByText('Dec 20 - Dec 21')).toBeInTheDocument()
    expect(screen.getByText('Dec 22 - Dec 24')).toBeInTheDocument()
    expect(screen.getByText('Dec 25')).toBeInTheDocument()
    expect(container.textContent).toContain('Total')
  })
})
