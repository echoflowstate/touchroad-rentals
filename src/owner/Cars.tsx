/**
 * Cars: per car, the base day price, the floor, the deposit ($100 or $150) and
 * pause. Saved per car with PATCH; prices are typed in dollars and sent as cents.
 * Owner: OWNER.
 */
import { useState, type FormEvent } from 'react'
import { FLEET, FLOOR_DEFAULT_PCT, type Car } from '../data/fleet'
import type { DepositAmount } from '../site.config'
import { money } from '../shared/format'
import { DEPOSIT_AMOUNTS } from '../shared/messages'
import { validateCarPatch } from '../shared/validate'
import type { CarSettings } from '../shared/types'
import { ownerApi, problemText } from './api'
import { useOwnerData } from './data'
import { Loaded, ScreenHeader } from './Shell'
import { Button } from '../system/Button'
import { CarThumb, centsToField, dollarsToCents, Notice, NumberField, Segmented, Switch, WholeWords } from './ui'

const DEPOSITS = [...DEPOSIT_AMOUNTS].sort((a, b) => a - b)

export const PAUSED_HINT = 'Paused cars are not offered on the site'

export default function Cars() {
  return (
    <Loaded>
      {(snapshot) => (
        <>
          <ScreenHeader title="Cars" sub="Base price, floor, deposit and pause, per car." />
          <ul className="mx-auto max-w-3xl space-y-4 px-4">
            {FLEET.map((car) => (
              <li key={car.id}>
                <CarForm car={car} saved={snapshot.cars[car.id]} />
              </li>
            ))}
          </ul>
        </>
      )}
    </Loaded>
  )
}

interface Draft {
  base?: string
  floor?: string
  deposit?: DepositAmount
  paused?: boolean
}

function CarForm({ car, saved }: { car: Car; saved: CarSettings }) {
  const { putCar } = useOwnerData()
  const [draft, setDraft] = useState<Draft>({})
  const [busy, setBusy] = useState(false)
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [problem, setProblem] = useState<string | null>(null)
  const [justSaved, setJustSaved] = useState(false)

  const base = draft.base ?? centsToField(saved.basePrice)
  const floor = draft.floor ?? centsToField(saved.floor)
  const deposit = draft.deposit ?? saved.deposit
  const paused = draft.paused ?? saved.paused

  const baseCents = dollarsToCents(base)
  const floorCents = dollarsToCents(floor)
  const dirty =
    baseCents !== saved.basePrice || floorCents !== saved.floor || deposit !== saved.deposit || paused !== saved.paused
  const defaultFloor = Math.round(((baseCents ?? saved.basePrice) * FLOOR_DEFAULT_PCT) / 100)

  function edit(patch: Draft) {
    setDraft((d) => ({ ...d, ...patch }))
    setJustSaved(false)
    setProblem(null)
  }

  async function save(e: FormEvent) {
    e.preventDefault()
    const patch = { basePrice: baseCents ?? base, floor: floorCents ?? floor, deposit, paused }
    const checked = validateCarPatch(patch)
    if (!checked.ok) {
      setErrors(Object.fromEntries(checked.errors.map((x) => [x.field, x.message])))
      return
    }
    setErrors({})
    setBusy(true)
    setProblem(null)
    try {
      const { car: next } = await ownerApi.saveCar(car.id, checked.value)
      putCar(car.id, next)
      setDraft({})
      setJustSaved(true)
    } catch (err) {
      setProblem(problemText(err))
    } finally {
      setBusy(false)
    }
  }

  const titleId = `car-${car.id}`
  return (
    <form onSubmit={save} aria-labelledby={titleId} className="rounded-sign border border-asphalt-600 bg-asphalt-800 p-4" noValidate>
      <div className="flex items-center gap-3">
        <CarThumb carId={car.id} width={96} />
        <div className="min-w-0">
          <h2 id={titleId} className="font-display text-lg font-bold leading-tight">
            <WholeWords text={car.title} />
          </h2>
          {saved.paused ? (
            <p className="mt-1 inline-block rounded-plate border-2 border-sunset px-2 py-0.5 font-display text-xs font-bold uppercase tracking-plate">
              Paused
            </p>
          ) : (
            <p className="mt-1 text-sm text-silver">
              On the site at {money(saved.basePrice)} a day
            </p>
          )}
        </div>
      </div>

      <div className="mt-4 grid grid-cols-2 gap-3">
        <NumberField
          label="Base price a day"
          prefix="$"
          inputMode="decimal"
          value={base}
          onChange={(v) => edit({ base: v })}
          error={errors.basePrice}
          name="basePrice"
        />
        <NumberField
          label="Floor a day"
          prefix="$"
          inputMode="decimal"
          value={floor}
          onChange={(v) => edit({ floor: v })}
          error={errors.floor}
          name="floor"
          hint={
            <>
              Default {FLOOR_DEFAULT_PCT}% of base: {money(defaultFloor)}.{' '}
              {floorCents !== defaultFloor ? (
                <button
                  type="button"
                  className="min-h-[44px] text-blue-tint underline underline-offset-4 focus-visible:outline focus-visible:outline-2 focus-visible:outline-blue-tint"
                  onClick={() => edit({ floor: centsToField(defaultFloor) })}
                >
                  Use it
                </button>
              ) : null}
            </>
          }
        />
      </div>
      {baseCents !== null && floorCents !== null && floorCents > baseCents ? (
        <Notice tone="info" className="mt-3">
          The floor is above the base price: trips at the base price get no discount.
        </Notice>
      ) : null}

      <div className="mt-4">
        <Segmented
          legend="Deposit"
          name={`deposit-${car.id}`}
          options={DEPOSITS.map((d) => ({ value: d, label: `$${d}` }))}
          value={deposit}
          onChange={(d) => edit({ deposit: d })}
        />
        {errors.deposit ? <p className="mt-1 text-sm font-medium text-sunset">{errors.deposit}</p> : null}
      </div>

      <div className="mt-4 rounded-plate border border-asphalt-600 px-3 py-2">
        <Switch label="Paused" hint={PAUSED_HINT} checked={paused} onChange={(p) => edit({ paused: p })} onText="Yes" offText="No" />
      </div>

      <div className="mt-4 flex items-center gap-3">
        <Button
          type="submit"
          variant={dirty ? 'primary' : 'secondary'}
          full
          icon={!dirty && justSaved ? 'check' : undefined}
          busy={busy}
          disabled={!dirty}
        >
          {!dirty && justSaved ? 'Saved' : dirty ? 'Save' : 'No changes'}
        </Button>
      </div>
      {justSaved && !dirty ? (
        <p role="status" className="sr-only">
          {car.title} saved.
        </p>
      ) : null}
      {problem ? <Notice tone="error" className="mt-3">{problem}</Notice> : null}
    </form>
  )
}
