/**
 * Requests: newest first, grouped Requested, Confirmed, Deposit paid,
 * Declined. Confirm, decline, mark the deposit paid, delete; after Confirm,
 * text or email the customer the ready-made message with the pay link.
 * Owner: OWNER.
 */
import { useEffect, useId, useRef, useState } from 'react'
import { PAY_REST_METHODS, siteConfig } from '../site.config'
import { dayLabel, shortDate } from '../shared/dates'
import { moneyExact } from '../shared/format'
import { carTitle, mailtoHref, ownerTextToCustomer, smsHref, spotName, telHref } from '../shared/messages'
import type { BookingRequest, RequestStatus } from '../shared/types'
import { ApiError } from '../client/http'
import { ownerApi, problemText } from './api'
import { useOwnerData } from './data'
import { Loaded, ScreenHeader } from './Shell'
import { Button, ExternalButton } from '../system/Button'
import { mobileE164 } from '../shared/validate'
import { CarThumb, cx, FOCUS, Glyph, Notice, timeLabel, WholeWords } from './ui'

/** A US number in E.164 shown as (area) prefix-line; any other number as it was typed. */
function usPhone(e164: string): string {
  const m = /^\+1(\d{3})(\d{3})(\d{4})$/.exec(e164)
  return m ? `(${m[1]}) ${m[2]}-${m[3]}` : e164
}

export const GROUPS: ReadonlyArray<{ status: RequestStatus; title: string }> = [
  { status: 'requested', title: 'Requested' },
  { status: 'confirmed', title: 'Confirmed' },
  { status: 'paid', title: 'Deposit paid' },
  { status: 'declined', title: 'Declined' },
]

export const DELETE_QUESTION = 'Delete this request and its customer details?'

/** The ready-made text for a confirmed request, by text message; null when the mobile cannot take a text. */
export function textHref(r: BookingRequest): string | null {
  const mobile = mobileE164(r.mobile)
  return mobile ? smsHref(mobile, ownerTextToCustomer(r)) : null
}

export function emailSubject(r: Pick<BookingRequest, 'carId' | 'start' | 'end' | 'ref'>): string {
  return `${siteConfig.name}: ${carTitle(r.carId)} confirmed, ${shortDate(r.start)} to ${shortDate(r.end)} (${r.ref})`
}

/** The same ready-made text, by email. */
export function emailHref(r: BookingRequest): string {
  return mailtoHref(r.email, emailSubject(r), ownerTextToCustomer(r))
}

export default function Requests() {
  const { refresh, refreshing } = useOwnerData()
  const [fresh, setFresh] = useState<string | null>(null)
  return (
    <Loaded>
      {(_snapshot, requests) => {
        const newCount = requests.filter((r) => r.status === 'requested').length
        return (
          <>
            <ScreenHeader
              title="Requests"
              sub={newCount ? `${newCount} new. Newest first.` : 'Newest first.'}
              action={
                <Button variant="secondary" size="sm" onClick={() => void refresh()} busy={refreshing}>
                  <Glyph name="refresh" size={18} />
                  {refreshing ? 'Refreshing' : 'Refresh'}
                </Button>
              }
            />
            <div className="mx-auto max-w-3xl space-y-8 px-4">
              {requests.length === 0 ? (
                <div className="rounded-sign border border-dashed border-asphalt-500 px-5 py-10 text-center">
                  <p className="font-display text-xl font-bold">No requests yet.</p>
                  <p className="mt-2 text-silver">New ones show up here, newest first.</p>
                </div>
              ) : null}
              {GROUPS.map((group) => {
                const items = requests.filter((r) => r.status === group.status)
                if (!items.length) return null
                return (
                  <section key={group.status} aria-labelledby={`group-${group.status}`}>
                    <h2
                      id={`group-${group.status}`}
                      className="mb-3 flex items-center gap-2 font-display text-sm font-bold uppercase tracking-sign text-silver-light"
                    >
                      {group.title}
                      <span className="rounded-full bg-asphalt-700 px-2 py-0.5 text-xs tabular-nums text-line">{items.length}</span>
                    </h2>
                    <ul className="space-y-4">
                      {items.map((r) => (
                        <li key={r.id}>
                          <RequestCard request={r} fresh={fresh === r.id} onConfirmed={() => setFresh(r.id)} />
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

const STATUS_CHIP: Record<RequestStatus, { text: string; className: string }> = {
  requested: { text: 'Requested', className: 'border-2 border-sunset text-line' },
  confirmed: { text: 'Confirmed', className: 'bg-blue text-white' },
  paid: { text: 'Deposit paid', className: 'bg-sign-white text-asphalt' },
  declined: { text: 'Declined', className: 'border-2 border-asphalt-500 text-silver' },
}

type Act = 'confirm' | 'decline' | 'paid' | 'delete'

const ASK: Record<Exclude<Act, 'confirm'>, { question: string; yes: string }> = {
  decline: { question: 'Decline this request?', yes: 'Decline' },
  paid: { question: 'Mark the deposit paid?', yes: 'Mark paid' },
  delete: { question: DELETE_QUESTION, yes: 'Delete' },
}

function RequestCard({ request: r, fresh, onConfirmed }: { request: BookingRequest; fresh: boolean; onConfirmed: () => void }) {
  const id = useId()
  const { putRequest, dropRequest, refresh } = useOwnerData()
  const [busy, setBusy] = useState<Act | null>(null)
  const [ask, setAsk] = useState<Exclude<Act, 'confirm'> | null>(null)
  const [error, setError] = useState<string | null>(null)
  const sendRef = useRef<HTMLDivElement>(null)
  const askRef = useRef<HTMLParagraphElement>(null)
  const mobile = mobileE164(r.mobile)
  const text = textHref(r)

  useEffect(() => {
    const box = sendRef.current
    if (!fresh || !box) return
    box.querySelector('a')?.focus({ preventScroll: true })
    // Centred, so the fixed tab bar never hides the send buttons.
    box.scrollIntoView?.({ block: 'center' })
  }, [fresh])
  useEffect(() => {
    if (ask) askRef.current?.focus()
  }, [ask])

  async function run(act: Act) {
    setBusy(act)
    setError(null)
    try {
      if (act === 'confirm') {
        const { request } = await ownerApi.confirm(r.id)
        onConfirmed()
        putRequest(request)
      } else if (act === 'decline') {
        putRequest((await ownerApi.decline(r.id)).request)
      } else if (act === 'paid') {
        putRequest((await ownerApi.markPaid(r.id)).request)
      } else {
        await ownerApi.remove(r.id)
        dropRequest(r.id)
        return
      }
      setAsk(null)
    } catch (e) {
      setError(problemText(e))
      setAsk(null)
      if (e instanceof ApiError && (e.code === 'WRONG_STATE' || e.code === 'NOT_FOUND')) void refresh()
    } finally {
      setBusy(null)
    }
  }

  const chip = STATUS_CHIP[r.status]
  const q = r.quote
  const payRest = PAY_REST_METHODS.find((m) => m.id === r.payRest)?.name ?? r.payRest
  const confirmed = r.status === 'confirmed'

  return (
    <article
      aria-labelledby={`${id}-ref`}
      className={cx(
        'overflow-hidden rounded-sign border bg-asphalt-800',
        r.status === 'requested' ? 'border-asphalt-500' : 'border-asphalt-600',
        r.status === 'declined' && 'opacity-80',
      )}
    >
      <div className="flex items-start justify-between gap-3 px-4 pt-4">
        <h3 id={`${id}-ref`} className="font-display text-2xl font-black tabular-nums tracking-plate">
          {r.ref}
        </h3>
        <span className={cx('shrink-0 rounded-plate px-2.5 py-1 font-display text-xs font-bold uppercase tracking-plate', chip.className)}>
          {chip.text}
        </span>
      </div>

      <div className="flex gap-3 px-4 pt-3">
        <CarThumb carId={r.carId} width={88} />
        <div className="min-w-0">
          <p className="font-display font-bold leading-tight">
            <WholeWords text={carTitle(r.carId)} />
          </p>
          <p className="mt-1 text-sm text-line-dim">
            {dayLabel(r.start)} to {dayLabel(r.end)}
          </p>
          <p className="text-sm text-silver">
            {q.days} {q.days === 1 ? 'day' : 'days'}
          </p>
        </div>
      </div>

      <dl className="mt-4 grid grid-cols-2 gap-px border-y border-asphalt-600 bg-asphalt-600">
        <div className="bg-asphalt-800 px-4 py-3">
          <dt className="font-display text-xs font-bold uppercase tracking-plate text-silver">Total</dt>
          <dd className="font-display text-2xl font-black tabular-nums">{moneyExact(q.total)}</dd>
        </div>
        <div className="bg-asphalt-800 px-4 py-3">
          <dt className="font-display text-xs font-bold uppercase tracking-plate text-silver">Deposit</dt>
          <dd className="font-display text-2xl font-black tabular-nums">{moneyExact(q.deposit)}</dd>
        </div>
      </dl>

      <dl className="grid grid-cols-[6.5rem_1fr] gap-x-3 gap-y-1.5 px-4 py-3 text-sm">
        <dt className="text-silver">Pick-up</dt>
        <dd>{spotName(r.spot)}</dd>
        <dt className="text-silver">Add-ons</dt>
        <dd>{q.addOns.length ? q.addOns.map((a) => `${a.name} (${moneyExact(a.price)})`).join(', ') : 'None'}</dd>
        {q.discount ? (
          <>
            <dt className="text-silver">Discount</dt>
            <dd>
              {q.discount.name}, {moneyExact(-q.discount.amount)}
            </dd>
          </>
        ) : null}
        <dt className="text-silver">Rest by</dt>
        <dd>{payRest} at pick-up</dd>
      </dl>

      <div className="border-t border-asphalt-600 px-4 py-3">
        <p className="text-lg font-semibold">{r.name}</p>
        <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1">
          <span className="tabular-nums text-line-dim">{mobile ? usPhone(mobile) : r.mobile}</span>
          {mobile ? (
            <span className="flex gap-2">
              <ExternalButton href={telHref(mobile)} variant="secondary" size="sm" icon="phone" aria-label={`Call ${r.name}`}>
                Call
              </ExternalButton>
              <ExternalButton href={smsHref(mobile)} variant="secondary" size="sm" icon="message" aria-label={`Text ${r.name}`}>
                Text
              </ExternalButton>
            </span>
          ) : null}
        </div>
        <a
          href={mailtoHref(r.email)}
          className={cx('mt-1 inline-flex min-h-[44px] items-center break-all text-blue-tint underline underline-offset-4', FOCUS)}
        >
          {r.email}
        </a>
        {r.note ? (
          <p className="mt-2 whitespace-pre-wrap break-words border-l-2 border-asphalt-500 pl-3 text-line-dim">{r.note}</p>
        ) : null}
        <p className="mt-2 text-xs text-silver-deep">
          Received {timeLabel(r.createdAt)}
          {r.status === 'paid' && r.paidAt
            ? `. Deposit ${r.paidBy === 'stripe' ? 'paid online' : 'marked paid'} ${timeLabel(r.paidAt)}`
            : ''}
        </p>
      </div>

      <div className="space-y-2 border-t border-asphalt-600 bg-asphalt px-4 py-4">
        {confirmed && fresh ? <Notice tone="ok">Confirmed. Send the customer the pay link.</Notice> : null}
        {confirmed ? (
          <div ref={sendRef} className={cx('grid gap-2', text ? 'grid-cols-2' : 'grid-cols-1')}>
            {text ? (
              <ExternalButton href={text} variant="primary" icon="message" className="whitespace-normal px-2">
                Text customer
              </ExternalButton>
            ) : null}
            <ExternalButton href={emailHref(r)} variant="primary" icon="mail" className="whitespace-normal px-2">
              Email customer
            </ExternalButton>
          </div>
        ) : null}

        {ask ? (
          <div className="rounded-plate border-2 border-asphalt-500 p-3">
            <p ref={askRef} tabIndex={-1} className="font-medium outline-none">
              {ASK[ask].question}
            </p>
            <div className="mt-3 grid grid-cols-2 gap-2">
              <Button variant="primary" onClick={() => void run(ask)} busy={busy === ask} disabled={busy !== null}>
                {ASK[ask].yes}
              </Button>
              <Button variant="secondary" onClick={() => setAsk(null)} disabled={busy !== null}>
                Keep
              </Button>
            </div>
          </div>
        ) : (
          <>
            {r.status === 'requested' ? (
              <Button variant="primary" size="lg" full icon="check" onClick={() => void run('confirm')} busy={busy === 'confirm'} disabled={busy !== null}>
                Confirm
              </Button>
            ) : null}
            {confirmed ? (
              <Button variant="secondary" full onClick={() => setAsk('paid')} disabled={busy !== null}>
                Mark deposit paid
              </Button>
            ) : null}
            <div className="flex gap-2">
              {r.status === 'requested' || confirmed ? (
                <Button variant="secondary" className="flex-1" onClick={() => setAsk('decline')} disabled={busy !== null}>
                  Decline
                </Button>
              ) : null}
              <Button variant="ghost" className="flex-1 underline decoration-asphalt-500 underline-offset-4" onClick={() => setAsk('delete')} disabled={busy !== null}>
                Delete
              </Button>
            </div>
          </>
        )}
        {error ? <Notice tone="error">{error}</Notice> : null}
      </div>
    </article>
  )
}
