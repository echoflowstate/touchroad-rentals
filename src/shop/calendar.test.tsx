import { act, fireEvent, screen, within } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { money } from '../shared/format'
import { quoteTrip, RANGE_PROBLEM_TEXT } from '../shared/state'
import { cell, day, freshState, renderCarPage, resetTrip, TODAY } from './testkit'

afterEach(resetTrip)

const CAR = 'mirage-2023'
const PROMPT = 'Tap your pick-up day, then your return day.'

function calendar(): HTMLElement {
  const el = document.getElementById('calendar')
  if (!el) throw new Error('No calendar')
  return el
}

function key(name: string) {
  const target = document.activeElement
  if (!(target instanceof HTMLElement)) throw new Error('Nothing focused')
  fireEvent.keyDown(target, { key: name })
}

describe('price calendar', () => {
  it('prices every day and lays the days out as a grid', () => {
    renderCarPage(CAR, freshState())
    expect(within(calendar()).getAllByRole('grid').length).toBeGreaterThan(0)
    expect(cell(day(4)).getAttribute('aria-label')).toContain(money(3200))
  })

  it('does not let a taken day be picked', () => {
    const state = freshState()
    state.cars[CAR].taken = [day(3)]
    renderCarPage(CAR, state)
    const taken = cell(day(3))
    expect(taken).toHaveAttribute('aria-disabled', 'true')
    expect(taken.getAttribute('aria-label')).toMatch(/, taken$/)
    fireEvent.click(taken)
    expect(within(calendar()).getByText(PROMPT)).toBeInTheDocument()
    expect(within(calendar()).queryByText(/Now tap your return day/)).not.toBeInTheDocument()
  })

  it('refuses a range across a taken day and keeps the start', () => {
    const state = freshState()
    state.cars[CAR].taken = [day(4)]
    renderCarPage(CAR, state)
    fireEvent.click(cell(day(2)))
    fireEvent.click(cell(day(6)))
    expect(within(calendar()).getByText(RANGE_PROBLEM_TEXT.DATES_TAKEN)).toBeInTheDocument()
    expect(cell(day(2)).getAttribute('aria-label')).toMatch(/pick-up$/)
    expect(screen.getByText('Now pick your return day')).toBeInTheDocument()
    fireEvent.click(cell(day(3)))
    const { quote } = quoteTrip(state, CAR, day(2), day(3), [])
    expect(within(screen.getByTestId('total')).getByLabelText(`Total ${money(quote.total)}`)).toBeInTheDocument()
  })

  it('picks a range with the keyboard', () => {
    const state = freshState()
    renderCarPage(CAR, state)
    const first = calendar().querySelector<HTMLElement>('[role="gridcell"][tabindex="0"]')
    expect(first).toHaveAttribute('data-day', TODAY)
    act(() => first?.focus())
    key('ArrowRight')
    expect(document.activeElement).toBe(cell(day(1)))
    key('Enter')
    expect(within(calendar()).getByText(/Now tap your return day/)).toBeInTheDocument()
    key('Escape')
    expect(within(calendar()).getByText(PROMPT)).toBeInTheDocument()
    key('Enter')
    key('ArrowDown')
    expect(document.activeElement).toBe(cell(day(8)))
    key('Enter')
    expect(cell(day(1)).getAttribute('aria-label')).toMatch(/pick-up$/)
    expect(cell(day(8)).getAttribute('aria-label')).toMatch(/return$/)
    const { quote } = quoteTrip(state, CAR, day(1), day(8), [])
    expect(within(screen.getByTestId('total')).getByLabelText(`Total ${money(quote.total)}`)).toBeInTheDocument()
  })

  it('labels deal days', () => {
    const state = freshState()
    state.cars[CAR].prices = { [day(6)]: 2000 }
    renderCarPage(CAR, state)
    expect(cell(day(6)).getAttribute('aria-label')).toMatch(/, \$20, deal$/)
    expect(cell(day(7)).getAttribute('aria-label')).not.toMatch(/deal/)
  })

  it('labels gap days as deals', () => {
    const state = freshState()
    state.cars[CAR].taken = [day(9), day(12)]
    renderCarPage(CAR, state)
    expect(cell(day(10)).getAttribute('aria-label')).toMatch(/, deal$/)
    expect(cell(day(14)).getAttribute('aria-label')).not.toMatch(/deal/)
  })
})
