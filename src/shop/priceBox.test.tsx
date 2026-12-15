import { fireEvent, screen, within } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { getAddOn, getCar, ROAD_RULES } from '../data/fleet'
import { money } from '../shared/format'
import { depositLine } from '../shared/pricing'
import { quoteTrip, RANGE_PROBLEM_TEXT } from '../shared/state'
import { siteConfig } from '../site.config'
import { day, freshState, planTrip, renderCarPage, resetTrip } from './testkit'

afterEach(resetTrip)

const CAR = 'explorer-2024'

function totalLabel(cents: number) {
  return within(screen.getByTestId('total')).getByLabelText(`Total ${money(cents)}`)
}

describe('price box', () => {
  it('shows the quoteTrip total, with the discount and its reason', () => {
    const state = freshState()
    planTrip(day(10), day(17))
    renderCarPage(CAR, state)
    const { quote } = quoteTrip(state, CAR, day(10), day(17), [])
    expect(quote.discount).not.toBeNull()
    expect(totalLabel(quote.total)).toBeInTheDocument()
    const box = screen.getByTestId('price-box')
    expect(within(box).getByTestId('day-line')).toHaveTextContent(`7 days × ${money(quote.dayLines[0].price)}`)
    expect(within(box).getByTestId('discount-line')).toHaveTextContent(quote.discount?.reason ?? '')
    expect(box.querySelector('dl s')).toHaveTextContent(money(quote.subtotal))
    expect(within(box).getByRole('button', { name: 'Request these dates' })).toBeInTheDocument()
  })

  it('adds an add-on through the trip and still matches quoteTrip', () => {
    const state = freshState()
    planTrip(day(10), day(12))
    renderCarPage(CAR, state)
    const name = getAddOn('cooler-12')?.name ?? ''
    fireEvent.click(within(screen.getByTestId('price-box')).getByRole('checkbox', { name: new RegExp(name) }))
    const { quote } = quoteTrip(state, CAR, day(10), day(12), ['cooler-12'])
    expect(quote.addOns).toHaveLength(1)
    expect(totalLabel(quote.total)).toBeInTheDocument()
    expect(screen.getByText(siteConfig.copy.addOnsNote, { selector: 'fieldset p' })).toBeInTheDocument()
  })

  it('shows the deposit on its own line and never adds it to the total', () => {
    const state = freshState()
    planTrip(day(10), day(12))
    renderCarPage(CAR, state)
    const { quote } = quoteTrip(state, CAR, day(10), day(12), [])
    expect(screen.getByTestId('deposit')).toHaveTextContent(depositLine(state.cars[CAR].deposit))
    expect(totalLabel(quote.total)).toBeInTheDocument()
    expect(within(screen.getByTestId('total')).queryByLabelText(`Total ${money(quote.total + state.cars[CAR].deposit * 100)}`)).toBeNull()
  })

  it('shows the plain reason, never a $0 total, for dates that cannot be priced', () => {
    planTrip(day(1), day(120))
    renderCarPage(CAR, freshState())
    expect(screen.getByTestId('problem')).toHaveTextContent(RANGE_PROBLEM_TEXT.TOO_LONG)
    expect(screen.queryByTestId('total')).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Request these dates' })).not.toBeInTheDocument()
  })

  it('says a taken range is taken and offers to change the dates', () => {
    const state = freshState()
    state.cars[CAR].taken = [day(11)]
    planTrip(day(10), day(12))
    renderCarPage(CAR, state)
    expect(screen.getByTestId('problem')).toHaveTextContent(RANGE_PROBLEM_TEXT.DATES_TAKEN)
    expect(within(screen.getByTestId('price-box')).getByRole('button', { name: 'Change dates' })).toBeInTheDocument()
  })
})

describe('car page', () => {
  it('shows a paused car without a way to request it', () => {
    const state = freshState()
    state.cars[CAR].paused = true
    planTrip(day(10), day(12))
    renderCarPage(CAR, state)
    expect(screen.getByRole('heading', { level: 1, name: getCar(CAR)?.title })).toBeInTheDocument()
    expect(screen.getAllByText(RANGE_PROBLEM_TEXT.CAR_PAUSED).length).toBeGreaterThan(0)
    expect(screen.queryByRole('button', { name: /^Request/ })).not.toBeInTheDocument()
  })

  it('shows a calm not-found with a sign back to the cars', () => {
    renderCarPage('no-such-car', freshState())
    expect(screen.getByRole('link', { name: /Back to the cars/ })).toHaveAttribute('href', '/#cars')
  })

  it('lists the rules of the road as written', () => {
    renderCarPage(CAR, freshState())
    for (const rule of ROAD_RULES) {
      expect(screen.getByText(rule.title)).toBeInTheDocument()
      if (rule.body) expect(screen.getByText(rule.body)).toBeInTheDocument()
    }
  })
})
