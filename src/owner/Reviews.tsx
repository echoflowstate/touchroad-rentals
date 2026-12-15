/**
 * Reviews: all of them by car, name, date and words exactly as given, each
 * with a Show/Hide switch. Hidden ones are marked.
 * Owner: OWNER.
 */
import { useState } from 'react'
import { FLEET } from '../data/fleet'
import { reviewDateLabel, reviewsFor, type Review } from '../data/reviews'
import { ownerApi, problemText } from './api'
import { useOwnerData } from './data'
import { Loaded, ScreenHeader } from './Shell'
import { CarThumb, cx, Notice, Switch, WholeWords } from './ui'

export default function Reviews() {
  return (
    <Loaded>
      {(snapshot) => {
        const hidden = new Set(snapshot.hiddenReviews)
        return (
          <>
            <ScreenHeader title="Reviews" sub="Hide a review to take it off the site. Its words never change." />
            <div className="mx-auto max-w-3xl space-y-8 px-4">
              {FLEET.map((car) => {
                const list = reviewsFor(car.id)
                const hiddenCount = list.filter((r) => hidden.has(r.id)).length
                return (
                  <section key={car.id} aria-labelledby={`reviews-${car.id}`}>
                    <div className="mb-3 flex items-center gap-3">
                      <CarThumb carId={car.id} width={56} />
                      <div>
                        <h2 id={`reviews-${car.id}`} className="font-display text-lg font-bold leading-tight">
                          <WholeWords text={car.title} />
                        </h2>
                        <p className="text-sm text-silver">
                          {list.length - hiddenCount} shown{hiddenCount ? `, ${hiddenCount} hidden` : ''}
                        </p>
                      </div>
                    </div>
                    <ul className="space-y-3">
                      {list.map((review) => (
                        <li key={review.id}>
                          <ReviewItem review={review} hidden={hidden.has(review.id)} />
                        </li>
                      ))}
                    </ul>
                  </section>
                )
              })}
            </div>
          </>
        )
      }}
    </Loaded>
  )
}

function ReviewItem({ review, hidden }: { review: Review; hidden: boolean }) {
  const { putHidden } = useOwnerData()
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState<string | null>(null)

  async function setShown(shown: boolean) {
    setBusy(true)
    setProblem(null)
    try {
      const { hiddenReviews } = await ownerApi.setReviewHidden(review.id, !shown)
      putHidden(hiddenReviews)
    } catch (err) {
      setProblem(problemText(err))
    } finally {
      setBusy(false)
    }
  }

  return (
    <article
      aria-label={`Review by ${review.name}`}
      className={cx(
        'rounded-sign border p-4 transition-colors duration-150 ease-metal motion-reduce:transition-none',
        hidden ? 'border-dashed border-asphalt-500 bg-asphalt' : 'border-asphalt-600 bg-asphalt-800',
      )}
    >
      <div className="flex items-baseline justify-between gap-3">
        <p className="font-semibold">
          {review.name}
          <span className="ml-2 text-sm font-normal text-silver">{reviewDateLabel(review.date)}</span>
        </p>
        {hidden ? (
          <span className="shrink-0 rounded-plate border-2 border-asphalt-500 px-2 py-0.5 font-display text-xs font-bold uppercase tracking-plate text-silver-light">
            Hidden
          </span>
        ) : null}
      </div>
      <p className={cx('mt-2 whitespace-pre-wrap break-words leading-relaxed', hidden ? 'text-silver' : 'text-line-dim')}>
        {review.text}
      </p>
      <div className="mt-3 border-t border-asphalt-600 pt-2">
        <Switch
          label="Show on the site"
          checked={!hidden}
          onChange={(shown) => void setShown(shown)}
          disabled={busy}
        />
      </div>
      {problem ? <Notice tone="error" className="mt-2">{problem}</Notice> : null}
    </article>
  )
}
