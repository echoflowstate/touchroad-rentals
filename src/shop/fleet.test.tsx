import { fireEvent, screen, within } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { FLEET, getCar } from '../data/fleet'
import { money } from '../shared/format'
import { quoteTrip, RANGE_PROBLEM_TEXT } from '../shared/state'
import type { CarId, ISODate, PublicState } from '../shared/types'
import { FleetSection } from './FleetSection'
import { fleetRows } from './fleet'
import { day, dropCar, freshState, planTrip, renderShop, resetTrip } from './testkit'

afterEach(resetTrip)

function shownCars(): string[] {
  const list = screen.queryByRole('list', { name: 'Cars' })
  if (!list) return []
  return Array.from(list.querySelectorAll<HTMLElement>(':scope > li[data-car]')).map((li) => li.dataset.car ?? '')
}

function cardOf(carId: CarId): HTMLElement {
  const li = document.querySelector<HTMLElement>(`li[data-car="${carId}"]`)
  if (!li) throw new Error(`No card for ${carId}`)
  return li
}

function byTotal(state: PublicState, start: ISODate, end: ISODate): string[] {
  return FLEET.map((car, order) => ({ id: car.id, order, total: quoteTrip(state, car.id, start, end, []).quote.total }))
    .sort((a, b) => a.total - b.total || a.order - b.order)
    .map((r) => r.id)
}

describe('fleet order', () => {
  it('sorts by trip total when dates are chosen', () => {
    const state = freshState()
    state.cars['explorer-2025'].prices = { [day(10)]: 3000, [day(11)]: 3000, [day(12)]: 3000 }
    planTrip(day(10), day(13))
    renderShop(<FleetSection />, state)
    const expected = byTotal(state, day(10), day(13))
    expect(expected[0]).toBe('explorer-2025')
    expect(shownCars()).toEqual(expected)
  })

  it('sorts by day price without dates', () => {
    const rows = fleetRows(freshState(), null)
    const prices = rows.map((r) => r.settings.basePrice)
    expect(prices).toEqual([...prices].sort((a, b) => a - b))
    expect(rows.map((r) => r.car.id)).toEqual(['mirage-2023', 'explorer-2024', 'explorer-2025', 'mustang-2021', 'gladiator-2023'])
  })

  it('says a taken car is taken and moves it down', () => {
    const state = freshState()
    state.cars['mirage-2023'].taken = [day(11)]
    planTrip(day(10), day(13))
    renderShop(<FleetSection />, state)
    const order = shownCars()
    expect(order[order.length - 1]).toBe('mirage-2023')
    const card = cardOf('mirage-2023')
    expect(card).toHaveAttribute('data-available', 'false')
    expect(within(card).getByText(RANGE_PROBLEM_TEXT.DATES_TAKEN)).toBeInTheDocument()
    expect(within(card).queryByText('TOTAL')).not.toBeInTheDocument()
  })

  it('does not offer a paused car', () => {
    const state = freshState()
    state.cars['mustang-2021'].paused = true
    renderShop(<FleetSection />, state)
    expect(shownCars()).not.toContain('mustang-2021')
    expect(shownCars()).toHaveLength(FLEET.length - 1)
    expect(screen.queryByRole('link', { name: getCar('mustang-2021')?.title })).not.toBeInTheDocument()
  })

  it('does not offer a car missing from live state', () => {
    const state = freshState()
    dropCar(state, 'gladiator-2023')
    planTrip(day(10), day(13))
    renderShop(<FleetSection />, state)
    expect(shownCars()).not.toContain('gladiator-2023')
  })

  it('never shows a price for dates that cannot be priced', () => {
    planTrip(day(1), day(120))
    renderShop(<FleetSection />, freshState())
    for (const id of shownCars()) {
      const card = cardOf(id as CarId)
      expect(within(card).getByText(RANGE_PROBLEM_TEXT.TOO_LONG)).toBeInTheDocument()
      expect(within(card).queryByText('TOTAL')).not.toBeInTheDocument()
      expect(within(card).queryByText('$0')).not.toBeInTheDocument()
    }
  })
})

describe('fleet chips', () => {
  it('filters by class and seats, and shows every car again', () => {
    renderShop(<FleetSection />, freshState())
    const truck = screen.getByRole('button', { name: 'Truck' })
    fireEvent.click(truck)
    expect(truck).toHaveAttribute('aria-pressed', 'true')
    expect(shownCars()).toEqual(['gladiator-2023'])
    fireEvent.click(truck)
    expect(truck).toHaveAttribute('aria-pressed', 'false')

    fireEvent.click(screen.getByRole('button', { name: 'Seats 6+' }))
    expect(shownCars().sort()).toEqual(['explorer-2024', 'explorer-2025'])

    fireEvent.click(screen.getByRole('button', { name: 'Car' }))
    expect(shownCars()).toEqual([])
    fireEvent.click(screen.getByRole('button', { name: 'Show every car' }))
    expect(shownCars()).toHaveLength(FLEET.length)
  })

  it('filters to cars with a real deal', () => {
    const state = freshState()
    state.cars['mirage-2023'].prices = { [day(5)]: 2500 }
    renderShop(<FleetSection />, state)
    fireEvent.click(screen.getByRole('button', { name: 'Deals' }))
    expect(shownCars()).toEqual(['mirage-2023'])
  })
})

describe('fleet card prices', () => {
  it('shows the crossed-out total, the discount name and reason, and no diamond for a length tier', () => {
    const state = freshState()
    planTrip(day(10), day(14))
    const { quote } = quoteTrip(state, 'mirage-2023', day(10), day(14), [])
    expect(quote.discount?.kind).toBe('d3')
    renderShop(<FleetSection />, state)
    const card = cardOf('mirage-2023')
    const was = card.querySelector('s')
    expect(was).toHaveTextContent(money(quote.total + (quote.discount?.amount ?? 0)))
    const discount = within(card).getByTestId('discount')
    expect(discount).toHaveTextContent(quote.discount?.name ?? '')
    expect(discount).toHaveTextContent(quote.discount?.reason ?? '')
    expect(within(card).getByText(money(quote.total))).toBeInTheDocument()
    expect(within(card).queryByRole('img', { name: /deal/i })).not.toBeInTheDocument()
  })

  it('puts a diamond on a gap deal', () => {
    const state = freshState()
    state.cars['mirage-2023'].taken = [day(9), day(14)]
    planTrip(day(10), day(13))
    const { quote, problem } = quoteTrip(state, 'mirage-2023', day(10), day(13), [])
    expect(problem).toBeNull()
    expect(quote.discount?.kind).toBe('gap')
    renderShop(<FleetSection />, state)
    const card = cardOf('mirage-2023')
    expect(within(card).getByRole('img', { name: quote.discount?.name })).toBeInTheDocument()
    expect(within(card).getByTestId('discount')).toHaveTextContent(quote.discount?.reason ?? '')
  })
})
