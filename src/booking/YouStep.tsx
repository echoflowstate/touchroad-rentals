/**
 * Step 2, You: name, mobile, email, how the rest is paid, and an optional
 * note. Errors come from validateRequestInput (the server's own rules), show
 * on blur and on Next, and are announced. A hidden honeypot named `website`.
 * Remembered details can be cleared right here.
 * Owner: BOOKING.
 */
import { useId, type FormEvent, type ReactNode, type RefObject } from 'react'
import { siteConfig, type PayRestId } from '../site.config'
import type { YouField } from './failure'
import { Button } from '../system/Button'
import { moveOnEnter, StepHeading } from './ui'

export interface YouValues {
  name: string
  mobile: string
  email: string
  payRest: PayRestId | ''
  note: string
}

export type FieldRefs = Partial<Record<YouField, HTMLInputElement | HTMLTextAreaElement | null>>

export interface YouStepProps {
  headingRef: RefObject<HTMLHeadingElement>
  fieldRefs: RefObject<FieldRefs>
  values: YouValues
  /** Visible errors only (touched, or after Next). */
  errors: Partial<Record<YouField, string>>
  website: string
  /** True while this device holds remembered details. */
  remembered: boolean
  /** Polite status line, e.g. after clearing. */
  status: string
  onChange: <K extends keyof YouValues>(field: K, value: YouValues[K]) => void
  onBlur: (field: YouField) => void
  onWebsite: (value: string) => void
  onClear: () => void
  onNext: () => void
}

const INPUT =
  'block w-full rounded-plate border-2 bg-sand-50 px-3.5 py-3 font-sans text-[16px] text-asphalt placeholder:text-sand-ink/80 transition duration-150 ease-metal focus:bg-white focus:outline-none focus-visible:ring-2 focus-visible:ring-blue/40 aria-[invalid=true]:border-sunset-ink'

const inputBorder = (bad: boolean) => (bad ? 'border-sunset-ink focus:border-sunset-ink' : 'border-sand-300 focus:border-blue')

function Field({
  id,
  label,
  error,
  hint,
  children,
}: {
  id: string
  label: string
  error?: string
  hint?: ReactNode
  children: ReactNode
}) {
  return (
    <div>
      <label htmlFor={id} className="mb-1.5 block text-[14px] font-semibold text-asphalt">
        {label}
      </label>
      {children}
      {hint ? (
        <p id={`${id}-hint`} className="mt-1.5 text-[13px] text-sand-ink">
          {hint}
        </p>
      ) : null}
      {error ? (
        <p id={`${id}-error`} role="alert" className="mt-1.5 flex items-start gap-1.5 text-[14px] font-medium text-sunset-ink">
          <span aria-hidden="true" className="mt-[3px] inline-block h-3 w-3 shrink-0 rotate-45 rounded-[2px] bg-sunset-ink" />
          {error}
        </p>
      ) : null}
    </div>
  )
}

export function YouStep(props: YouStepProps) {
  const { headingRef, fieldRefs, values, errors, website, remembered, status, onChange, onBlur, onWebsite, onClear, onNext } = props
  const base = useId()
  const id = (f: string) => `${base}-${f}`
  const describedBy = (f: YouField, hint?: boolean) =>
    [hint ? `${id(f)}-hint` : '', errors[f] ? `${id(f)}-error` : ''].filter(Boolean).join(' ') || undefined
  const setRef = (f: YouField) => (el: HTMLInputElement | HTMLTextAreaElement | null) => {
    if (fieldRefs.current) fieldRefs.current[f] = el
  }
  const onSubmit = (e: FormEvent) => {
    e.preventDefault()
    onNext()
  }

  return (
    <form noValidate onSubmit={onSubmit} onKeyDown={(e) => moveOnEnter(e, onNext)} className="space-y-5">
      <StepHeading headingRef={headingRef}>Your details</StepHeading>

      <Field id={id('name')} label="Name" error={errors.name}>
        <input
          ref={setRef('name')}
          id={id('name')}
          name="name"
          type="text"
          autoComplete="name"
          autoCapitalize="words"
          enterKeyHint="next"
          value={values.name}
          onChange={(e) => onChange('name', e.target.value)}
          onBlur={() => onBlur('name')}
          aria-invalid={errors.name ? true : undefined}
          aria-describedby={describedBy('name')}
          className={`${INPUT} ${inputBorder(!!errors.name)}`}
        />
      </Field>

      <div className="grid gap-5 sm:grid-cols-2">
        <Field id={id('mobile')} label="Mobile" error={errors.mobile}>
          <input
            ref={setRef('mobile')}
            id={id('mobile')}
            name="mobile"
            type="tel"
            inputMode="tel"
            autoComplete="tel"
            enterKeyHint="next"
            value={values.mobile}
            onChange={(e) => onChange('mobile', e.target.value)}
            onBlur={() => onBlur('mobile')}
            aria-invalid={errors.mobile ? true : undefined}
            aria-describedby={describedBy('mobile')}
            className={`${INPUT} ${inputBorder(!!errors.mobile)} tabular-nums`}
          />
        </Field>
        <Field id={id('email')} label="Email" error={errors.email}>
          <input
            ref={setRef('email')}
            id={id('email')}
            name="email"
            type="email"
            inputMode="email"
            autoComplete="email"
            autoCapitalize="off"
            spellCheck={false}
            enterKeyHint="next"
            value={values.email}
            onChange={(e) => onChange('email', e.target.value)}
            onBlur={() => onBlur('email')}
            aria-invalid={errors.email ? true : undefined}
            aria-describedby={describedBy('email')}
            className={`${INPUT} ${inputBorder(!!errors.email)}`}
          />
        </Field>
      </div>

      <fieldset aria-describedby={errors.payRest ? `${id('payRest')}-error` : undefined}>
        <legend className="mb-1.5 block text-[14px] font-semibold text-asphalt">How you will pay the rest at pick-up</legend>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          {siteConfig.payRest.map((m, i) => (
            <label
              key={m.id}
              className="flex min-h-[48px] cursor-pointer items-center justify-center rounded-plate border-2 border-sand-300 bg-sand-50 px-2 text-center font-display text-[15px] font-bold tracking-sign text-asphalt transition duration-150 ease-metal hover:border-asphalt/40 has-[:checked]:border-asphalt has-[:checked]:bg-asphalt has-[:checked]:text-line has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-blue has-[:focus-visible]:ring-offset-2 has-[:focus-visible]:ring-offset-sand"
            >
              <input
                ref={i === 0 ? setRef('payRest') : undefined}
                type="radio"
                name="payRest"
                value={m.id}
                checked={values.payRest === m.id}
                onChange={() => onChange('payRest', m.id)}
                onBlur={() => onBlur('payRest')}
                aria-invalid={errors.payRest ? true : undefined}
                className="sr-only"
              />
              {m.name}
            </label>
          ))}
        </div>
        {errors.payRest ? (
          <p id={`${id('payRest')}-error`} role="alert" className="mt-1.5 flex items-start gap-1.5 text-[14px] font-medium text-sunset-ink">
            <span aria-hidden="true" className="mt-[3px] inline-block h-3 w-3 shrink-0 rotate-45 rounded-[2px] bg-sunset-ink" />
            {errors.payRest}
          </p>
        ) : null}
      </fieldset>

      <Field id={id('note')} label="Note (optional)" error={errors.note} hint={siteConfig.copy.noteHint}>
        <textarea
          ref={setRef('note')}
          id={id('note')}
          name="note"
          rows={2}
          value={values.note}
          onChange={(e) => onChange('note', e.target.value)}
          onBlur={() => onBlur('note')}
          aria-invalid={errors.note ? true : undefined}
          aria-describedby={describedBy('note', true)}
          className={`${INPUT} ${inputBorder(!!errors.note)} resize-y`}
        />
      </Field>

      <div aria-hidden="true" className="absolute -left-[10000px] top-auto h-px w-px overflow-hidden">
        <label htmlFor={id('website')}>Website</label>
        <input
          id={id('website')}
          name="website"
          type="text"
          tabIndex={-1}
          autoComplete="off"
          aria-hidden="true"
          value={website}
          onChange={(e) => onWebsite(e.target.value)}
        />
      </div>

      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 rounded-plate bg-sand-200/70 px-3.5 py-2.5 text-[13px] text-sand-ink">
        <p className="min-w-0 flex-1 basis-56">
          {remembered
            ? 'Kept on this device for next time: your name, mobile, email and payment choice. Never the note.'
            : 'This device keeps your name, mobile, email and payment choice for next time. Never the note.'}
        </p>
        {remembered ? (
          <Button variant="ghost" tone="light" size="sm" onClick={onClear} className="-mr-2">
            Clear my details
          </Button>
        ) : null}
        <p role="status" className="w-full font-medium text-asphalt">
          {status}
        </p>
      </div>
    </form>
  )
}
