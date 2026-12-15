/**
 * Test helpers for the booking tests: a live state, a planned trip in
 * session storage, a routed fetch mock, and the sheet inside its providers.
 * Owner: BOOKING. Imported by tests only.
 */
import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { API, type CreateRequestResponse } from '../shared/api'
import { addDays, todayInChicago } from '../shared/dates'
import { defaultState, quoteTrip } from '../shared/state'
import type { AddOnId, CarId, PublicState, PublicRequestStatus } from '../shared/types'
import { siteConfig } from '../site.config'
import { LiveStateProvider } from '../state/live'
import { TripProvider } from '../state/trip'
import { RequestSheet } from './RequestSheet'

export const CAR: CarId = 'explorer-2024'
export const TODAY = todayInChicago()
export const START = addDays(TODAY, 10)
export const END = addDays(TODAY, 13)
export const REF = 'TR-7K3Q9'

/** A 43-character URL-safe id, like the server makes. */
export const idOf = (c: string) => c.repeat(43).slice(0, 43)
export const REQUEST_ID = idOf('Q')

export function baseState(): PublicState {
  return defaultState(TODAY)
}

export function planTrip(addOns: AddOnId[] = [], spot = 'vps'): void {
  window.sessionStorage.setItem(siteConfig.storageKeys.trip, JSON.stringify({ start: START, end: END, spot, addOns }))
}

export function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })
}

export function apiError(code: string, status: number, message = 'No.', field?: string): Response {
  return json({ error: { code, message, field } }, status)
}

export function createdFor(state: PublicState, addOns: AddOnId[] = []): CreateRequestResponse {
  return { id: REQUEST_ID, ref: REF, status: 'requested', quote: quoteTrip(state, CAR, START, END, addOns).quote }
}

export interface FetchCall {
  url: string
  method: string
  body: string
}

type Handler = (body: string) => Response | Promise<Response>

export interface Routes {
  /** GET /api/state, by call number (0 first). */
  state?: (n: number) => PublicState
  create?: Handler
  alert?: Handler
  status?: (id: string) => Response | Promise<Response>
}

export function mockFetch(routes: Routes) {
  const calls: FetchCall[] = []
  let stateCalls = 0
  const fn = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.pathname : input.url
    const method = init?.method ?? 'GET'
    const body = typeof init?.body === 'string' ? init.body : ''
    calls.push({ url, method, body })
    if (url === API.state) return json(routes.state ? routes.state(stateCalls++) : baseState())
    if (url === API.requests && method === 'POST') return routes.create ? routes.create(body) : json(createdFor(baseState()), 201)
    if (url === '/' && method === 'POST') return routes.alert ? routes.alert(body) : new Response('', { status: 200 })
    if (url.startsWith(`${API.requests}/`) && routes.status) return routes.status(decodeURIComponent(url.slice(API.requests.length + 1)))
    return apiError('NOT_FOUND', 404)
  })
  vi.stubGlobal('fetch', fn)
  return {
    fn,
    calls,
    creates: () => calls.filter((c) => c.url === API.requests && c.method === 'POST'),
    alerts: () => calls.filter((c) => c.url === '/' && c.method === 'POST'),
  }
}

export function renderSheet(props: { onClose?: () => void; onChangeDates?: () => void } = {}) {
  return render(
    <MemoryRouter>
      <LiveStateProvider initial={baseState()}>
        <TripProvider>
          <RequestSheet carId={CAR} open onClose={props.onClose ?? (() => {})} onChangeDates={props.onChangeDates} />
        </TripProvider>
      </LiveStateProvider>
    </MemoryRouter>,
  )
}

export function statusOf(id: string, status: PublicRequestStatus['status'], deposit = 15_000): PublicRequestStatus {
  return { id, ref: `TR-${id.slice(0, 5).toUpperCase()}`, status, carId: CAR, start: START, end: END, spot: 'vps', total: 16_200, deposit }
}

/** The sent screen: its heading reads the approved sentence, and the page holds it word for word. */
export async function findSent(): Promise<HTMLElement> {
  const heading = await screen.findByRole('heading', { name: siteConfig.copy.sent })
  expect(document.body.textContent).toContain(siteConfig.copy.sent)
  return heading
}
