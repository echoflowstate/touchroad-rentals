/**
 * The whole quote, line by line: days, the one discount with its name and
 * reason, add-ons, the total, BOOKING FEE $0, and the deposit as its own line
 * that is not part of the total. Every number comes from the Quote passed in
 * (quoteTrip), never from arithmetic here.
 * Owner: BOOKING.
 */
import { shortDate } from '../shared/dates'
import { money } from '../shared/format'
import { depositLine } from '../shared/pricing'
import type { Quote, QuoteDayLine } from '../shared/types'
import { siteConfig } from '../site.config'
import { Odometer } from '../system/Odometer'
import { DealDiamond, FeePlate } from '../system/signs'
import { Label } from './ui'

interface DayGroup {
  first: QuoteDayLine
  last: QuoteDayLine
  count: number
  price: number
  amount: number
}

/** Consecutive days at the same price read as one line: '3 days x $54'. */
function groupDays(lines: readonly QuoteDayLine[]): DayGroup[] {
  const groups: DayGroup[] = []
  for (const line of lines) {
    const prev = groups[groups.length - 1]
    if (prev && prev.price === line.price) {
      prev.last = line
      prev.count += 1
      prev.amount += line.price
    } else {
      groups.push({ first: line, last: line, count: 1, price: line.price, amount: line.price })
    }
  }
  return groups
}

const dayWord = (n: number) => (n === 1 ? 'day' : 'days')

export function QuoteLines({ quote }: { quote: Quote }) {
  const groups = groupDays(quote.dayLines)
  const discount = quote.discount
  return (
    <div className="rounded-sign border border-sand-300 bg-sand-50 shadow-[0_1px_0_rgba(0,0,0,0.04)]">
      <dl className="divide-y divide-sand-200 px-4 text-[15px] text-asphalt">
        {groups.map((g) => (
          <div key={g.first.date} className="flex items-baseline justify-between gap-4 py-2.5">
            <dt className="min-w-0">
              <span className="block font-medium">
                {g.count} {dayWord(g.count)} x {money(g.price)}
              </span>
              {groups.length > 1 ? (
                <span className="block text-[13px] text-sand-ink">
                  {g.count === 1 ? shortDate(g.first.date) : `${shortDate(g.first.date)} - ${shortDate(g.last.date)}`}
                </span>
              ) : null}
            </dt>
            <dd className="shrink-0 font-display font-bold tabular-nums">{money(g.amount)}</dd>
          </div>
        ))}
        {discount ? (
          <>
            <div className="flex items-baseline justify-between gap-4 py-2.5">
              <dt className="text-sand-ink">Subtotal</dt>
              <dd className="shrink-0 font-display tabular-nums text-sand-ink">
                <s>{money(quote.subtotal)}</s>
              </dd>
            </div>
            <div className="flex items-start justify-between gap-4 py-2.5">
              <dt className="min-w-0">
                <span className="flex items-center gap-2 font-semibold">
                  {discount.kind === 'gap' ? <DealDiamond size="xs" label={discount.name} /> : null}
                  {discount.name}
                </span>
                <span className="mt-0.5 block text-[13px] leading-snug text-sand-ink">{discount.reason}</span>
              </dt>
              <dd className="shrink-0 font-display font-bold tabular-nums text-sign-green">-{money(discount.amount)}</dd>
            </div>
          </>
        ) : null}
        {quote.addOns.map((a) => (
          <div key={a.id} className="flex items-baseline justify-between gap-4 py-2.5">
            <dt className="min-w-0">{a.name}</dt>
            <dd className="shrink-0 font-display font-bold tabular-nums">{money(a.price)}</dd>
          </div>
        ))}
      </dl>
      <div className="flex items-end justify-between gap-4 rounded-b-sign border-t-2 border-asphalt bg-sign-white px-4 py-3.5">
        <div>
          <Label className="text-asphalt">Total</Label>
          <span className="block text-[13px] text-sand-ink">
            {quote.days} {dayWord(quote.days)}
            {quote.addOns.length ? ' with add-ons' : ''}
          </span>
        </div>
        <Odometer
          cents={quote.total}
          label="Total"
          className="font-display text-[34px] font-black leading-none tracking-tight text-asphalt"
        />
      </div>
      <div className="flex flex-wrap items-center gap-3 border-t border-sand-200 px-4 py-3">
        <FeePlate size="sm" />
        <p className="min-w-0 flex-1 text-[14px] font-medium leading-snug text-asphalt">{depositLine(quote.deposit / 100)}</p>
      </div>
      <p className="border-t border-sand-200 px-4 py-3 text-[13px] leading-relaxed text-sand-ink">{siteConfig.copy.paying}</p>
    </div>
  )
}
