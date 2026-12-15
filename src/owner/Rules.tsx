/**
 * Discount rules: each length tier's days and percent under its fixed name,
 * and the gap deal's percent and longest gap, with a live example priced by
 * the shared quote(). Checked with validateRules, saved with PUT.
 * Owner: OWNER.
 */
import { useMemo, useState, type FormEvent, type ReactNode } from 'react'
import { FLEET } from '../data/fleet'
import { addDays } from '../shared/dates'
import { money } from '../shared/format'
import { quote } from '../shared/pricing'
import { DEFAULT_RULES, DISCOUNT_NAMES, LIMITS } from '../shared/rules'
import { validateRules } from '../shared/validate'
import type { CarId, DiscountRules, ISODate, LengthTierId, Quote } from '../shared/types'
import { ownerApi, problemText } from './api'
import { useOwnerData, type OwnerSnapshot } from './data'
import { Loaded, ScreenHeader } from './Shell'
import { Button } from '../system/Button'
import { cx, FOCUS, Glyph, Notice, NumberField, WholeWords, wholeNumber } from './ui'

/** The example car: the 2025 Explorer when the fleet has it. */
const EXAMPLE_CAR: CarId = FLEET.find((c) => c.id === 'explorer-2025')?.id ?? FLEET[0].id

interface Draft {
  tiers: Record<LengthTierId, { minDays: string; pct: string }>
  gap: { pct: string; maxDays: string }
}

function toDraft(rules: DiscountRules): Draft {
  const tiers = {} as Draft['tiers']
  for (const t of rules.tiers) tiers[t.id] = { minDays: String(t.minDays), pct: String(t.pct) }
  return { tiers, gap: { pct: String(rules.gap.pct), maxDays: String(rules.gap.maxDays) } }
}

/** The draft as a rules object; fields that are not whole numbers stay as typed so validateRules names them. */
function fromDraft(draft: Draft): unknown {
  const num = (text: string) => wholeNumber(text) ?? text
  return {
    tiers: DEFAULT_RULES.tiers.map((t) => ({
      id: t.id,
      minDays: num(draft.tiers[t.id]?.minDays ?? ''),
      pct: num(draft.tiers[t.id]?.pct ?? ''),
    })),
    gap: { pct: num(draft.gap.pct), maxDays: num(draft.gap.maxDays) },
  }
}

export default function Rules() {
  return <Loaded>{(snapshot) => <RulesForm snapshot={snapshot} />}</Loaded>
}

function RulesForm({ snapshot }: { snapshot: OwnerSnapshot }) {
  const { putRules } = useOwnerData()
  const [draft, setDraft] = useState<Draft>(() => toDraft(snapshot.rules))
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState<{ tone: 'ok' | 'info' | 'error'; text: string } | null>(null)
  const [exampleDays, setExampleDays] = useState(7)

  const checked = useMemo(() => validateRules(fromDraft(draft)), [draft])
  const savedText = JSON.stringify(toDraft(snapshot.rules))
  const dirty = JSON.stringify(draft) !== savedText

  function editTier(id: LengthTierId, key: 'minDays' | 'pct', value: string) {
    setDraft((d) => ({ ...d, tiers: { ...d.tiers, [id]: { ...d.tiers[id], [key]: value } } }))
    setNotice(null)
  }
  function editGap(key: 'pct' | 'maxDays', value: string) {
    setDraft((d) => ({ ...d, gap: { ...d.gap, [key]: value } }))
    setNotice(null)
  }

  async function save(e: FormEvent) {
    e.preventDefault()
    const result = validateRules(fromDraft(draft))
    if (!result.ok) {
      setErrors(Object.fromEntries(result.errors.map((x) => [x.field, x.message])))
      setNotice({ tone: 'error', text: 'Some numbers need fixing before these rules can be saved.' })
      return
    }
    setErrors({})
    setBusy(true)
    setNotice(null)
    try {
      const { rules } = await ownerApi.saveRules(result.value)
      putRules(rules)
      setDraft(toDraft(rules))
      setNotice({ tone: 'ok', text: 'Rules saved. The site prices with them now.' })
    } catch (err) {
      setNotice({ tone: 'error', text: problemText(err) })
    } finally {
      setBusy(false)
    }
  }

  const rulesForExample = checked.ok ? checked.value : null
  const lengthChoices = rulesForExample
    ? Array.from(new Set([...rulesForExample.tiers.map((t) => t.minDays), 7])).sort((a, b) => a - b)
    : []

  return (
    <form onSubmit={save} noValidate>
      <ScreenHeader title="Rules" sub="Only the single biggest discount applies to a trip." />
      <div className="mx-auto max-w-3xl space-y-6 px-4">
        <section aria-labelledby="rules-length" className="rounded-sign border border-asphalt-600 bg-asphalt-800 p-4">
          <h2 id="rules-length" className="font-display text-lg font-bold">
            Length discounts
          </h2>
          <p className="mt-1 text-sm text-silver">Trips of at least this many days get the percent off.</p>
          <ul className="mt-4 divide-y divide-asphalt-600">
            {DEFAULT_RULES.tiers.map((t) => {
              const error = errors[`tiers.${t.id}`]
              return (
                <li key={t.id} className="py-3 first:pt-0 last:pb-0">
                  <h3 className="font-display font-bold">{DISCOUNT_NAMES[t.id]}</h3>
                  <div className="mt-2 grid grid-cols-2 gap-3">
                    <NumberField
                      label="From"
                      suffix="days"
                      value={draft.tiers[t.id].minDays}
                      onChange={(v) => editTier(t.id, 'minDays', v)}
                      invalid={!!error}
                    />
                    <NumberField
                      label="Off"
                      suffix="%"
                      value={draft.tiers[t.id].pct}
                      onChange={(v) => editTier(t.id, 'pct', v)}
                      invalid={!!error}
                    />
                  </div>
                  {error ? <p className="mt-1 text-sm font-medium text-sunset">{error}</p> : null}
                </li>
              )
            })}
          </ul>
        </section>

        <section aria-labelledby="rules-gap" className="rounded-sign border border-asphalt-600 bg-asphalt-800 p-4">
          <h2 id="rules-gap" className="font-display text-lg font-bold">
            {DISCOUNT_NAMES.gap}
          </h2>
          <p className="mt-1 text-sm text-silver">
            For dates that fill a gap between two trips: a free run between two taken days.
          </p>
          <div className="mt-3 grid grid-cols-2 gap-3">
            <NumberField
              label="Off"
              suffix="%"
              value={draft.gap.pct}
              onChange={(v) => editGap('pct', v)}
              error={errors['gap.pct']}
              hint={`0 to ${LIMITS.pctMax}`}
            />
            <NumberField
              label="Gaps up to"
              suffix="days"
              value={draft.gap.maxDays}
              onChange={(v) => editGap('maxDays', v)}
              error={errors['gap.maxDays']}
              hint={`1 to ${LIMITS.gapMaxDaysMax}`}
            />
          </div>
        </section>

        <Example
          snapshot={snapshot}
          rules={rulesForExample}
          days={exampleDays}
          choices={lengthChoices}
          onDays={setExampleDays}
        />

        {notice ? <Notice tone={notice.tone}>{notice.text}</Notice> : null}

        <div className="grid grid-cols-2 gap-3">
          <Button
            variant="secondary"
            className="whitespace-normal px-3"
            onClick={() => {
              setDraft(toDraft(DEFAULT_RULES))
              setErrors({})
              setNotice({ tone: 'info', text: 'Defaults filled in. Save to use them.' })
            }}
          >
            Back to defaults
          </Button>
          <Button type="submit" variant="primary" className="whitespace-normal px-3" busy={busy} disabled={!dirty}>
            {dirty ? 'Save rules' : 'No changes'}
          </Button>
        </div>
      </div>
    </form>
  )
}

function priced(snapshot: OwnerSnapshot, rules: DiscountRules, start: ISODate, end: ISODate, taken: ReadonlySet<ISODate>): Quote {
  return quote({
    carId: EXAMPLE_CAR,
    start,
    end,
    settings: snapshot.cars[EXAMPLE_CAR],
    prices: {},
    taken,
    rules,
    addOns: [],
  })
}

function ExampleLine({ lead, q, floor }: { lead: ReactNode; q: Quote; floor: number }) {
  return (
    <p className="text-line">
      {lead}:{' '}
      <span className="font-display text-xl font-black tabular-nums">{money(q.total)}</span>
      {q.discount ? (
        <>
          {' '}
          instead of <s className="font-display tabular-nums text-silver">{money(q.subtotal)}</s>
          <span className="block text-sm text-silver">
            {q.discount.name}, {q.discount.pct}% off
            {q.discount.floored ? `, held at the floor of ${money(floor)} a day` : ''}.
          </span>
        </>
      ) : (
        <span className="block text-sm text-silver">No discount.</span>
      )}
    </p>
  )
}

function Example({
  snapshot,
  rules,
  days,
  choices,
  onDays,
}: {
  snapshot: OwnerSnapshot
  rules: DiscountRules | null
  days: number
  choices: number[]
  onDays: (days: number) => void
}) {
  const car = FLEET.find((c) => c.id === EXAMPLE_CAR) ?? FLEET[0]
  const start = snapshot.today
  const floor = snapshot.cars[EXAMPLE_CAR].floor
  return (
    <section aria-labelledby="rules-example" aria-live="polite" className="rounded-sign border-2 border-asphalt-500 p-4">
      <h2 id="rules-example" className="font-display text-sm font-bold uppercase tracking-sign text-silver-light">
        Example
      </h2>
      {rules ? (
        <div className="mt-2 space-y-3">
          <ExampleLine
            lead={
              <>
                A {days}-day trip on the <WholeWords text={car.title} />
              </>
            }
            q={priced(snapshot, rules, start, addDays(start, days), new Set())}
            floor={floor}
          />
          {rules.gap.pct > 0 ? (
            <ExampleLine
              lead={`A ${Math.max(1, rules.gap.maxDays - 1)}-day trip that fills a ${rules.gap.maxDays}-day gap`}
              q={priced(
                snapshot,
                rules,
                start,
                addDays(start, Math.max(0, rules.gap.maxDays - 1)),
                new Set([addDays(start, -1), addDays(start, rules.gap.maxDays)]),
              )}
              floor={floor}
            />
          ) : null}
          <div role="group" aria-label="Trip length for the example" className="flex flex-wrap gap-2 pt-1">
            {choices.map((n) => (
              <button
                key={n}
                type="button"
                aria-pressed={n === days}
                onClick={() => onDays(n)}
                className={cx(
                  'min-h-[44px] min-w-[44px] rounded-plate px-3 font-display font-bold tabular-nums transition-colors duration-150 ease-metal motion-reduce:transition-none',
                  n === days ? 'bg-blue text-white' : 'bg-asphalt-700 text-line-dim hover:text-line',
                  FOCUS,
                )}
              >
                {n} days
              </button>
            ))}
          </div>
        </div>
      ) : (
        <p className="mt-2 flex items-center gap-2 text-silver">
          <Glyph name="percent" /> Fix the numbers above to see the example.
        </p>
      )}
    </section>
  )
}
