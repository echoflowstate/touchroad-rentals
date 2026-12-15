/**
 * Step 3, Send: the full quote as it stands in live state right now, the
 * summary, and any notice from the last check before sending.
 * Owner: BOOKING.
 */
import type { ReactNode, RefObject } from 'react'
import type { Car } from '../data/fleet'
import type { RangeProblem } from '../shared/availability'
import { dayLabel } from '../shared/dates'
import { money } from '../shared/format'
import { spotName } from '../shared/messages'
import { RANGE_PROBLEM_TEXT, type TripCheck } from '../shared/state'
import { siteConfig, type SpotId } from '../site.config'
import { QuoteLines } from './QuoteLines'
import { Button } from '../system/Button'
import { StepHeading } from './ui'
import type { YouValues } from './YouStep'

export type SendNotice = { kind: 'changed'; from: number; to: number } | { kind: 'problem'; problem: RangeProblem } | null

export interface SendStepProps {
  headingRef: RefObject<HTMLHeadingElement>
  car: Car
  check: TripCheck
  spot: SpotId
  values: YouValues
  notice: SendNotice
  onEdit: (step: 'trip' | 'you') => void
  onChangeDates: () => void
}

function SummaryBlock({
  title,
  editLabel,
  onEdit,
  children,
}: {
  title: string
  editLabel: string
  onEdit: () => void
  children: ReactNode
}) {
  return (
    <section className="rounded-sign border border-sand-300 bg-sand-50 px-4 pb-1 pt-1">
      <div className="flex items-center justify-between gap-3">
        <h4 className="font-display text-[11px] font-bold uppercase tracking-plate text-sand-ink">{title}</h4>
        <Button variant="ghost" tone="light" size="sm" onClick={onEdit} className="-mr-2">
          {editLabel}
        </Button>
      </div>
      <dl className="divide-y divide-sand-200 border-t border-sand-200">{children}</dl>
    </section>
  )
}

function Row({ term, children }: { term: string; children: ReactNode }) {
  return (
    <div className="grid grid-cols-[7rem_1fr] gap-3 py-2">
      <dt className="text-[13px] leading-6 text-sand-ink">{term}</dt>
      <dd className="min-w-0 break-words text-[15px] font-medium leading-6 text-asphalt">{children}</dd>
    </div>
  )
}

export function SendStep({ headingRef, car, check, spot, values, notice, onEdit, onChangeDates }: SendStepProps) {
  const { quote } = check
  const problem = check.problem ?? (notice?.kind === 'problem' ? notice.problem : null)
  const payName = siteConfig.payRest.find((m) => m.id === values.payRest)?.name ?? ''
  return (
    <div className="space-y-5">
      <StepHeading headingRef={headingRef}>Check and send</StepHeading>

      {problem ? (
        <div role="alert" className="rounded-plate border-l-4 border-sunset-ink bg-sand-200 px-4 py-3 text-asphalt">
          <p className="font-semibold">{RANGE_PROBLEM_TEXT[problem]}</p>
          <Button variant="secondary" tone="light" size="sm" onClick={onChangeDates} className="mt-2">
            Change dates
          </Button>
        </div>
      ) : notice?.kind === 'changed' ? (
        <div role="alert" className="rounded-plate border-l-4 border-blue bg-sand-200 px-4 py-3 text-asphalt">
          <p className="font-semibold">
            The total changed from {money(notice.from)} to {money(notice.to)}.
          </p>
          <p className="text-[14px]">Check the new total below, then send again.</p>
        </div>
      ) : null}

      {problem ? null : <QuoteLines quote={quote} />}

      <div className="grid gap-3 md:grid-cols-2">
        <SummaryBlock title="Trip" onEdit={() => onEdit('trip')} editLabel="Edit trip">
          <Row term="Car">{car.title}</Row>
          <Row term="Dates">
            {dayLabel(quote.start)} - {dayLabel(quote.end)}
          </Row>
          <Row term="Pick-up">{spotName(spot)}</Row>
        </SummaryBlock>
        <SummaryBlock title="You" onEdit={() => onEdit('you')} editLabel="Edit details">
          <Row term="Name">{values.name.trim()}</Row>
          <Row term="Mobile">{values.mobile.trim()}</Row>
          <Row term="Email">{values.email.trim()}</Row>
          <Row term="Pays the rest by">{payName}</Row>
          {values.note.trim() ? <Row term="Note">{values.note.trim()}</Row> : null}
        </SummaryBlock>
      </div>
    </div>
  )
}
