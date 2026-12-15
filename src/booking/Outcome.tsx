/**
 * The two endings of a send. Sent: only after the API answered 201 with a
 * reference. Not sent: said plainly, with the reason, call and text links,
 * and Try again. The customer's typed details stay in the sheet either way.
 * Owner: BOOKING.
 */
import type { RefObject } from 'react'
import { customerTextToOwner, smsHref } from '../shared/messages'
import { rangeLabel } from '../shared/dates'
import type { CarId, ISODate } from '../shared/types'
import { siteConfig } from '../site.config'
import { ButtonLink, ExternalButton } from '../system/Button'
import { MarkerPlate } from '../system/signs'
import type { Failure } from './failure'
import { ContactLinks, Label, StepHeading } from './ui'

/* The approved sentence, set as a headline and its second line; the words stay as written. */
const SENT_CUT = siteConfig.copy.sent.indexOf('. ')
const SENT_LEAD = SENT_CUT === -1 ? siteConfig.copy.sent : siteConfig.copy.sent.slice(0, SENT_CUT + 1)
const SENT_REST = SENT_CUT === -1 ? '' : siteConfig.copy.sent.slice(SENT_CUT + 2)

export interface SentInfo {
  ref: string
  carId: CarId
  carTitle: string
  start: ISODate
  end: ISODate
}

export function SentScreen({ headingRef, sent, onDone }: { headingRef: RefObject<HTMLHeadingElement>; sent: SentInfo; onDone: () => void }) {
  const text = customerTextToOwner({ carId: sent.carId, start: sent.start, end: sent.end, ref: sent.ref })
  const next = siteConfig.copy.steps.filter((s) => s.n >= 2)
  return (
    <div className="space-y-6">
      <div className="relative overflow-hidden rounded-sign bg-asphalt px-5 pb-6 pt-5 text-line">
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 bottom-0 h-24 bg-[radial-gradient(120%_100%_at_50%_120%,rgba(255,122,47,0.28),transparent_70%)]"
        />
        <StepHeading headingRef={headingRef} tone="dark">
          {SENT_LEAD}
          {SENT_REST ? (
            <>
              {' '}
              <span className="mt-1.5 block font-sans text-[17px] font-medium leading-snug tracking-normal text-silver-light">{SENT_REST}</span>
            </>
          ) : null}
        </StepHeading>
        {siteConfig.preview ? <p className="mt-2 text-[14px] text-silver">{siteConfig.copy.sentPreviewNote}</p> : null}

        <div className="relative mt-5 flex flex-wrap items-end gap-4">
          <div className="rounded-plate bg-sign-white p-1 shadow-[0_2px_0_rgba(0,0,0,0.5),0_10px_30px_rgba(0,0,0,0.45)]">
            <div className="rounded-[5px] border-[3px] border-asphalt px-4 pb-2 pt-1.5 text-center text-asphalt">
              <Label className="block">Your reference</Label>
              <p className="font-display text-[40px] font-black leading-none tracking-[0.04em] tabular-nums md:text-[48px]">{sent.ref}</p>
            </div>
          </div>
          <p className="min-w-0 flex-1 basis-40 text-[14px] leading-snug text-silver-light">
            {sent.carTitle}
            <br />
            {rangeLabel(sent.start, sent.end)}
          </p>
        </div>
      </div>

      <section aria-labelledby="sent-next">
        <h4 id="sent-next" className="mb-3 font-display text-[17px] font-extrabold text-asphalt">
          What happens next
        </h4>
        <ol className="space-y-4 pl-1">
          {next.map((s, i) => (
            <li key={s.n} className="relative flex gap-3.5">
              {i < next.length - 1 ? (
                <span
                  aria-hidden="true"
                  className="absolute -bottom-4 left-[13px] top-8 w-[2px] bg-[repeating-linear-gradient(180deg,#0B0B0C_0_6px,transparent_6px_11px)] opacity-40"
                />
              ) : null}
              <MarkerPlate n={s.n} size="sm" className="relative z-[1] mt-px shrink-0 self-start" />
              <div className="pt-0.5">
                <p className="font-display text-[16px] font-extrabold text-asphalt">{s.title}</p>
                <p className="text-[14px] leading-snug text-sand-ink">{s.body}</p>
              </div>
            </li>
          ))}
        </ol>
      </section>

      <div className="grid gap-2.5 sm:grid-cols-2">
        <ExternalButton href={smsHref(siteConfig.phones[0].e164, text)} variant="primary" icon="message" full>
          Text us too
        </ExternalButton>
        <ButtonLink to="/trips" onClick={onDone} variant="secondary" tone="light" iconEnd="arrow-right" full>
          See your trips
        </ButtonLink>
      </div>
    </div>
  )
}

export function FailedScreen({
  headingRef,
  failure,
}: {
  headingRef: RefObject<HTMLHeadingElement>
  failure: Failure
}) {
  return (
    <div className="space-y-5">
      <div className="rounded-sign border-2 border-asphalt bg-sign-white px-5 py-4">
        <StepHeading headingRef={headingRef}>Your request was not sent.</StepHeading>
        <p role="alert" className="mt-2 text-[16px] leading-relaxed text-asphalt">
          {failure.reason}
        </p>
      </div>
      <section aria-labelledby="failed-contact">
        <h4 id="failed-contact" className="mb-2.5 font-display text-[17px] font-extrabold text-asphalt">
          Call or text us
        </h4>
        <ContactLinks />
      </section>
    </div>
  )
}
