import { fireEvent, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { getCar } from '../data/fleet'
import { REVIEWS } from '../data/reviews'
import { ReviewsSection, visibleReviews } from './Reviews'
import { freshState, renderCarPage, renderShop } from './testkit'

function shownTexts(): string[] {
  return Array.from(document.querySelectorAll('[data-review] blockquote')).map((q) => q.textContent ?? '')
}

function showAll() {
  const more = screen.queryByRole('button', { name: /^Show all \d+ reviews$/ })
  if (more) fireEvent.click(more)
}

describe('reviews', () => {
  it('shows every visible review word for word', () => {
    renderShop(<ReviewsSection />, freshState())
    showAll()
    expect(shownTexts()).toEqual(visibleReviews([]).map((r) => r.text))
    expect(shownTexts()).toHaveLength(REVIEWS.length)
    for (const review of REVIEWS) expect(shownTexts()).toContain(review.text)
  })

  it('removes hidden reviews', () => {
    const state = freshState()
    const hidden = [REVIEWS[0], REVIEWS[REVIEWS.length - 1]]
    state.hiddenReviews = hidden.map((r) => r.id)
    renderShop(<ReviewsSection />, state)
    showAll()
    for (const review of hidden) expect(document.querySelector(`[data-review="${review.id}"]`)).toBeNull()
    expect(shownTexts()).toHaveLength(REVIEWS.length - hidden.length)
  })

  it('filters by car and shows that car’s average and count', () => {
    renderShop(<ReviewsSection />, freshState())
    const car = getCar('mustang-2021')
    if (!car) throw new Error('No car')
    fireEvent.click(screen.getByRole('button', { name: new RegExp(car.title) }))
    showAll()
    const own = REVIEWS.filter((r) => r.carId === car.id).map((r) => r.text)
    expect(shownTexts().sort()).toEqual([...own].sort())
    expect(screen.getByText(car.rating.average.toFixed(2), { selector: 'p span' })).toBeInTheDocument()
    expect(screen.getByText(`from ${car.rating.count} ratings`)).toBeInTheDocument()
  })

  it('shows only that car’s reviews on its page, hidden ones gone', () => {
    const state = freshState()
    const own = REVIEWS.filter((r) => r.carId === 'gladiator-2023')
    state.hiddenReviews = [own[0].id]
    renderCarPage('gladiator-2023', state)
    showAll()
    expect(shownTexts()).toEqual(visibleReviews(state.hiddenReviews, 'gladiator-2023').map((r) => r.text))
    expect(document.querySelector(`[data-review="${own[0].id}"]`)).toBeNull()
  })
})
