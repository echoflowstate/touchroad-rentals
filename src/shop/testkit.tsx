/**
 * Test helpers for the storefront: a state built from defaultState(today), the
 * trip planted in sessionStorage the way TripProvider reads it, and renders
 * inside the router and both providers. Tests only.
 * Owner: SHOP.
 */
import { render } from '@testing-library/react'
import type { ReactNode } from 'react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { addDays, todayInChicago } from '../shared/dates'
import { defaultState } from '../shared/state'
import type { AddOnId, CarId, ISODate, PublicCarState, PublicState } from '../shared/types'
import { siteConfig } from '../site.config'
import { LiveStateProvider } from '../state/live'
import { TripProvider } from '../state/trip'
import CarPage from '../pages/CarPage'

/** The same today the trip uses when it loads. */
export const TODAY = todayInChicago()

/** TODAY plus n days. */
export function day(n: number): ISODate {
  return addDays(TODAY, n)
}

export function freshState(): PublicState {
  return defaultState(TODAY)
}

/** Drop a car from live state, as if the server did not send it. */
export function dropCar(state: PublicState, carId: CarId): void {
  delete (state.cars as Partial<Record<CarId, PublicCarState>>)[carId]
}

export function planTrip(start: ISODate | null, end: ISODate | null, addOns: AddOnId[] = []): void {
  window.sessionStorage.setItem(siteConfig.storageKeys.trip, JSON.stringify({ start, end, spot: 'vps', addOns }))
}

export function resetTrip(): void {
  window.sessionStorage.clear()
}

export function renderShop(ui: ReactNode, state: PublicState) {
  return render(
    <MemoryRouter>
      <LiveStateProvider initial={state}>
        <TripProvider>{ui}</TripProvider>
      </LiveStateProvider>
    </MemoryRouter>,
  )
}

export function renderCarPage(carId: string, state: PublicState) {
  return render(
    <MemoryRouter initialEntries={[`/car/${carId}`]}>
      <LiveStateProvider initial={state}>
        <TripProvider>
          <Routes>
            <Route path="/car/:id" element={<CarPage />} />
          </Routes>
        </TripProvider>
      </LiveStateProvider>
    </MemoryRouter>,
  )
}

/** The calendar cell for a day. */
export function cell(date: ISODate): HTMLElement {
  const el = document.querySelector<HTMLElement>(`#calendar [data-day="${date}"]`)
  if (!el) throw new Error(`No calendar cell for ${date}`)
  return el
}

if (typeof Element !== 'undefined' && typeof Element.prototype.scrollIntoView !== 'function') {
  Element.prototype.scrollIntoView = () => {}
}
