import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { FLEET } from '../data/fleet'
import { REVIEWS, reviewDateLabel } from '../data/reviews'
import { mockApi, renderOwner, signedInRoutes, stateFor } from './test/kit'

afterEach(() => {
  vi.unstubAllGlobals()
})

function reviewsRoutes(hidden: string[] = []) {
  return {
    ...signedInRoutes(
      stateFor(undefined, (s) => {
        s.hiddenReviews = hidden
      }),
      [],
    ),
  }
}

describe('reviews', () => {
  it('lists every review by car with name, date and words exactly', async () => {
    mockApi(reviewsRoutes())
    renderOwner('/owner/reviews')
    await screen.findByRole('heading', { level: 1, name: 'Reviews' })
    const cards = screen.getAllByRole('article')
    expect(cards).toHaveLength(REVIEWS.length)
    REVIEWS.forEach((review, i) => {
      expect(cards[i]).toHaveTextContent(review.name)
      expect(cards[i]).toHaveTextContent(reviewDateLabel(review.date))
      expect(within(cards[i]).getByText(review.text).textContent).toBe(review.text)
    })
    expect(screen.getAllByRole('heading', { level: 2 }).map((h) => h.textContent)).toEqual(FLEET.map((c) => c.title))
  })

  it('hides a review with PUT { hidden: true } and marks it hidden', async () => {
    const user = userEvent.setup()
    const target = REVIEWS[2]
    const api = mockApi({
      ...reviewsRoutes(),
      [`PUT /api/owner/reviews/${target.id}`]: (call) => ({
        body: { hiddenReviews: (call.body as { hidden: boolean }).hidden ? [target.id] : [] },
      }),
    })
    renderOwner('/owner/reviews')
    await screen.findByRole('heading', { level: 1, name: 'Reviews' })
    const card = screen.getAllByRole('article')[2]
    const toggle = within(card).getByRole('switch', { name: 'Show on the site' })
    expect(toggle).toHaveAttribute('aria-checked', 'true')
    await user.click(toggle)
    await waitFor(() => expect(api.sent('PUT', `/api/owner/reviews/${target.id}`)).toHaveLength(1))
    expect(api.sent('PUT', `/api/owner/reviews/${target.id}`)[0].body).toEqual({ hidden: true })
    expect(await within(card).findByText('Hidden')).toBeInTheDocument()
    expect(within(card).getByRole('switch', { name: 'Show on the site' })).toHaveAttribute('aria-checked', 'false')
  })

  it('shows a hidden review again with { hidden: false }', async () => {
    const user = userEvent.setup()
    const target = REVIEWS[0]
    const api = mockApi({
      ...reviewsRoutes([target.id]),
      [`PUT /api/owner/reviews/${target.id}`]: { body: { hiddenReviews: [] } },
    })
    renderOwner('/owner/reviews')
    await screen.findByRole('heading', { level: 1, name: 'Reviews' })
    const card = screen.getAllByRole('article')[0]
    expect(within(card).getByText('Hidden')).toBeInTheDocument()
    expect(screen.getByRole('region', { name: FLEET[0].title })).toHaveTextContent('7 shown, 1 hidden')
    await user.click(within(card).getByRole('switch', { name: 'Show on the site' }))
    await waitFor(() => expect(api.sent('PUT', `/api/owner/reviews/${target.id}`)[0]?.body).toEqual({ hidden: false }))
    await waitFor(() => expect(within(card).queryByText('Hidden')).toBeNull())
  })
})
