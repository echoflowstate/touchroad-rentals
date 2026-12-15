/**
 * The request sheet. Owner: BOOKING. Props are the contract; SHOP's car page
 * mounts it. One sheet, three short steps: Trip, You, Send. Reads dates, spot
 * and add-ons from useTrip(); live prices from useLive(). Every price on it
 * comes from quoteTrip. "Sent" shows only after the API answered 201.
 */
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { getCar } from '../data/fleet'
import { isISODate } from '../shared/dates'
import { quoteTrip, type TripCheck } from '../shared/state'
import type { AddOnId, CarId, RequestInput } from '../shared/types'
import { validateRequestInput } from '../shared/validate'
import { siteConfig } from '../site.config'
import { useLive } from '../state/live'
import { useTrip } from '../state/trip'
import { Button } from '../system/Button'
import { Odometer } from '../system/Odometer'
import { Sheet } from '../system/Sheet'
import { clearDetails, hasStoredDetails, loadDetails, saveDetails } from './device'
import { isYouField, YOU_FIELDS, type Failure, type StepId, type YouField } from './failure'
import { FailedScreen, SentScreen, type SentInfo } from './Outcome'
import { sendRequest } from './send'
import { SendStep, type SendNotice } from './SendStep'
import { TripStep } from './TripStep'
import { LaneMarkers, type LaneStep } from './ui'
import { YouStep, type FieldRefs, type YouValues } from './YouStep'

export interface RequestSheetProps {
  carId: CarId
  open: boolean
  onClose: () => void
  /** Called when the customer asks to change dates: close and take them to the calendar. */
  onChangeDates?: () => void
}

type View = StepId | 'sent' | 'failed'

const STEPS: readonly LaneStep[] = [
  { id: 'trip', n: 1, label: 'Trip' },
  { id: 'you', n: 2, label: 'You' },
  { id: 'send', n: 3, label: 'Send' },
]

function startValues(): YouValues {
  return { ...loadDetails(), note: '' }
}

export function RequestSheet({ carId, open, onClose, onChangeDates }: RequestSheetProps) {
  const live = useLive()
  const trip = useTrip()
  const car = getCar(carId)

  const [view, setView] = useState<View>('trip')
  const [values, setValues] = useState<YouValues>(startValues)
  const [website, setWebsite] = useState('')
  const [touched, setTouched] = useState<Partial<Record<YouField, boolean>>>({})
  const [attempted, setAttempted] = useState(false)
  const [serverError, setServerError] = useState<{ field: YouField; message: string } | null>(null)
  const [remembered, setRemembered] = useState(hasStoredDetails)
  const [status, setStatus] = useState('')
  const [notice, setNotice] = useState<SendNotice>(null)
  const [sending, setSending] = useState(false)
  const [sent, setSent] = useState<SentInfo | null>(null)
  const [failure, setFailure] = useState<Failure | null>(null)

  const headingRef = useRef<HTMLHeadingElement>(null)
  const fieldRefs = useRef<FieldRefs>({})

  /* Only the add-ons this car offers go into its quote and its request. */
  const addOns = useMemo<AddOnId[]>(
    () => (car ? trip.addOns.filter((a) => car.addOns.indexOf(a) !== -1) : []),
    [car, trip.addOns],
  )
  const hasDates = !!(trip.start && trip.end && isISODate(trip.start) && isISODate(trip.end))
  const check = useMemo<TripCheck | null>(
    () => (hasDates && car ? quoteTrip(live.state, carId, trip.start as string, trip.end as string, addOns) : null),
    [hasDates, car, live.state, carId, trip.start, trip.end, addOns],
  )
  const addOnPrices = useMemo(() => {
    const out: Partial<Record<AddOnId, number>> = {}
    if (!hasDates || !car) return out
    for (const line of quoteTrip(live.state, carId, trip.start as string, trip.end as string, car.addOns).quote.addOns) {
      out[line.id] = line.price
    }
    return out
  }, [hasDates, car, live.state, carId, trip.start, trip.end])

  const input = useMemo<RequestInput>(
    () => ({
      carId,
      start: trip.start ?? '',
      end: trip.end ?? '',
      spot: trip.spot,
      addOns,
      payRest: values.payRest as RequestInput['payRest'],
      name: values.name,
      mobile: values.mobile,
      email: values.email,
      note: values.note,
      shownTotal: check ? check.quote.total : 0,
      website,
    }),
    [carId, trip.start, trip.end, trip.spot, addOns, values, check, website],
  )
  const validation = useMemo(() => validateRequestInput(input), [input])
  const fieldErrors = useMemo(() => {
    const out: Partial<Record<YouField, string>> = {}
    if (!validation.ok) {
      for (const e of validation.errors) if (isYouField(e.field) && !out[e.field]) out[e.field] = e.message
    }
    if (serverError && !out[serverError.field]) out[serverError.field] = serverError.message
    return out
  }, [validation, serverError])
  const visibleErrors = useMemo(() => {
    const out: Partial<Record<YouField, string>> = {}
    for (const f of YOU_FIELDS) if (fieldErrors[f] && (attempted || touched[f])) out[f] = fieldErrors[f]
    return out
  }, [fieldErrors, attempted, touched])

  /* Fresh prices when the sheet opens. */
  const { refresh } = live
  useEffect(() => {
    if (open) void refresh()
  }, [open, refresh])

  /* Each step's heading takes focus when the step changes. */
  const firstView = useRef(true)
  useEffect(() => {
    if (firstView.current) {
      firstView.current = false
      return
    }
    headingRef.current?.focus()
  }, [view])

  /* A stable close, so the sheet keeps focus where it is between renders. */
  const onCloseRef = useRef(onClose)
  const viewRef = useRef(view)
  useLayoutEffect(() => {
    onCloseRef.current = onClose
    viewRef.current = view
  })
  const handleClose = useCallback(() => {
    if (viewRef.current === 'sent') {
      setView('trip')
      setSent(null)
      setNotice(null)
      setValues((v) => ({ ...v, note: '' }))
      firstView.current = true
    }
    onCloseRef.current()
  }, [])

  const changeDates = useCallback(() => {
    setView('trip')
    setNotice(null)
    if (onChangeDates) onChangeDates()
    else onCloseRef.current()
  }, [onChangeDates])

  const goTo = (next: View) => {
    setNotice(null)
    setView(next)
  }

  const nextFromTrip = () => {
    if (!check || check.problem) return
    goTo('you')
  }

  const nextFromYou = () => {
    setAttempted(true)
    const firstBad = YOU_FIELDS.find((f) => fieldErrors[f])
    if (firstBad) {
      fieldRefs.current?.[firstBad]?.focus()
      return
    }
    if (saveDetails(values)) setRemembered(true)
    goTo('send')
  }

  const send = async () => {
    if (sending || !check || check.problem) return
    if (!validation.ok) {
      setAttempted(true)
      goTo(validation.errors.some((e) => isYouField(e.field)) ? 'you' : 'trip')
      return
    }
    setSending(true)
    setNotice(null)
    const outcome = await sendRequest({ ...validation.value, shownTotal: check.quote.total }, refresh)
    setSending(false)
    if (outcome.kind === 'sent') {
      if (saveDetails(values)) setRemembered(true)
      setSent({ ref: outcome.response.ref, carId, carTitle: car?.title ?? carId, start: input.start, end: input.end })
      setFailure(null)
      setView('sent')
    } else if (outcome.kind === 'failed') {
      setFailure(outcome.failure)
      setView('failed')
    } else {
      setNotice(outcome)
    }
  }

  const tryAgain = () => {
    const f = failure
    if (f?.code === 'INVALID' && isYouField(f.field)) {
      setServerError({ field: f.field, message: f.reason })
      setAttempted(true)
    }
    if (f?.code === 'TOTAL_MISMATCH' || f?.needsDates) void refresh()
    goTo(f ? f.step : 'send')
  }

  const onChange = <K extends keyof YouValues>(field: K, value: YouValues[K]) => {
    setValues((v) => ({ ...v, [field]: value }))
    if (serverError?.field === field) setServerError(null)
    setStatus('')
  }

  const clearMine = () => {
    clearDetails()
    setRemembered(false)
    setValues((v) => ({ ...v, name: '', mobile: '', email: '', payRest: '' }))
    setTouched({})
    setAttempted(false)
    setStatus('Your details are cleared from this device.')
    fieldRefs.current?.name?.focus()
  }

  if (!car) return null

  /* Without a quote there is nothing to send: show the trip step. */
  const shown: View = view === 'send' && !check ? 'trip' : view
  const stepIndex = shown === 'trip' ? 0 : shown === 'you' ? 1 : 2
  const inSteps = shown === 'trip' || shown === 'you' || shown === 'send'
  const total = check && !check.problem ? check.quote.total : null

  const footer = inSteps ? (
    <div>
      <div className="flex items-center gap-3">
        <div className="min-w-0 flex-1" aria-live="polite">
          {total !== null && check ? (
            <>
              <span className="block font-display text-[10px] font-bold uppercase tracking-plate text-sand-ink">
                Total, {check.quote.days} {check.quote.days === 1 ? 'day' : 'days'}
              </span>
              <Odometer cents={total} label="Total" className="block font-display text-[26px] font-black leading-none text-asphalt" />
            </>
          ) : (
            <span className="text-[14px] font-medium text-sand-ink">{hasDates ? 'Change dates to see a total' : 'Pick your dates'}</span>
          )}
        </div>
        {shown !== 'trip' ? (
          <Button variant="secondary" tone="light" icon="chevron-left" onClick={() => goTo(shown === 'send' ? 'you' : 'trip')} className="max-sm:px-3">
            <span className="max-sm:sr-only">Back</span>
          </Button>
        ) : null}
        {shown === 'trip' ? (
          <Button variant="primary" iconEnd="chevron-right" onClick={nextFromTrip} disabled={!check || !!check.problem}>
            Next
          </Button>
        ) : shown === 'you' ? (
          <Button variant="primary" iconEnd="chevron-right" onClick={nextFromYou}>
            Next
          </Button>
        ) : (
          <Button variant="primary" onClick={() => void send()} disabled={!check || !!check.problem} busy={sending}>
            {sending ? 'Sending...' : 'Send request'}
          </Button>
        )}
      </div>
      {shown === 'send' ? <p className="mt-2 text-[12px] leading-snug text-sand-ink">{siteConfig.copy.underForm}</p> : null}
    </div>
  ) : shown === 'failed' ? (
    <div className="flex flex-wrap gap-2.5">
      <Button variant="primary" onClick={tryAgain} className="flex-1">
        Try again
      </Button>
      {failure?.needsDates ? (
        <Button variant="secondary" tone="light" onClick={changeDates} className="flex-1">
          Change dates
        </Button>
      ) : null}
    </div>
  ) : (
    <div className="flex justify-end">
      <Button variant="secondary" tone="light" onClick={handleClose}>
        Done
      </Button>
    </div>
  )

  return (
    <Sheet open={open} onClose={handleClose} title="Your request" tone="light" width="lg" footer={footer}>
      <div className="space-y-5">
        {inSteps ? <LaneMarkers steps={STEPS} current={stepIndex} /> : null}
        {/* Each step settles in as it arrives. */}
        <div key={shown} className="step-in">
          {shown === 'trip' ? (
            <TripStep
              headingRef={headingRef}
              car={car}
              start={trip.start}
              end={trip.end}
              spot={trip.spot}
              addOns={addOns}
              check={check}
              addOnPrices={addOnPrices}
              onSpot={trip.setSpot}
              onToggleAddOn={trip.toggleAddOn}
              onChangeDates={changeDates}
              onNext={nextFromTrip}
            />
          ) : null}
          {shown === 'you' ? (
            <YouStep
              headingRef={headingRef}
              fieldRefs={fieldRefs}
              values={values}
              errors={visibleErrors}
              website={website}
              remembered={remembered}
              status={status}
              onChange={onChange}
              onBlur={(f) => setTouched((t) => (t[f] ? t : { ...t, [f]: true }))}
              onWebsite={setWebsite}
              onClear={clearMine}
              onNext={nextFromYou}
            />
          ) : null}
          {shown === 'send' && check ? (
            <SendStep
              headingRef={headingRef}
              car={car}
              check={check}
              spot={trip.spot}
              values={values}
              notice={notice}
              onEdit={goTo}
              onChangeDates={changeDates}
            />
          ) : null}
          {shown === 'sent' && sent ? <SentScreen headingRef={headingRef} sent={sent} onDone={handleClose} /> : null}
          {shown === 'failed' && failure ? <FailedScreen headingRef={headingRef} failure={failure} /> : null}
        </div>
      </div>
    </Sheet>
  )
}
