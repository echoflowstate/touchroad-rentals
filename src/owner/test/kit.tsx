/**
 * Test kit for the owner app: a fetch stub that answers the API table, the app
 * rendered at a path, and fixtures built with the shared rules. Customer
 * details come from each test file.
 * Owner: OWNER.
 */
import { render } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { vi } from 'vitest'
import { getCar } from '../../data/fleet'
import type { ApiErrorCode } from '../../shared/api'
import { quote } from '../../shared/pricing'
import { defaultState } from '../../shared/state'
import type { BookingRequest, CarId, ISODate, PublicState } from '../../shared/types'
import OwnerApp from '../OwnerApp'

export interface Call {
  method: string
  path: string
  body: unknown
}

export interface Reply {
  status?: number
  body: unknown
}

type Answer = Reply | ((call: Call) => Reply)

export function apiError(status: number, code: ApiErrorCode, message: string): Reply {
  return { status, body: { error: { code, message } } }
}

/** Stubs fetch. Routes are keyed 'METHOD /path'. Unknown routes answer 404. */
export function mockApi(routes: Record<string, Answer>) {
  const calls: Call[] = []
  const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url
    const method = init?.method ?? 'GET'
    const path = new URL(url, 'http://localhost').pathname
    const body = typeof init?.body === 'string' ? JSON.parse(init.body) : undefined
    const call = { method, path, body }
    calls.push(call)
    const route = routes[`${method} ${path}`]
    const reply: Reply = route
      ? typeof route === 'function'
        ? route(call)
        : route
      : apiError(404, 'NOT_FOUND', 'Not found.')
    return new Response(JSON.stringify(reply.body), {
      status: reply.status ?? 200,
      headers: { 'Content-Type': 'application/json' },
    })
  })
  vi.stubGlobal('fetch', fetchMock)
  return { calls, fetchMock, sent: (method: string, path: string) => calls.filter((c) => c.method === method && c.path === path) }
}

export const TODAY: ISODate = '2027-03-01'

export function stateFor(today: ISODate = TODAY, change?: (state: PublicState) => void): PublicState {
  const state = defaultState(today)
  change?.(state)
  return state
}

export interface Customer {
  name: string
  mobile: string
  email: string
  note: string
}

let serial = 0

export function makeRequest(customer: Customer, over: Partial<BookingRequest> & { carId?: CarId } = {}): BookingRequest {
  serial += 1
  const carId = over.carId ?? 'explorer-2025'
  const start = over.start ?? '2027-03-10'
  const end = over.end ?? '2027-03-13'
  const car = getCar(carId)
  if (!car) throw new Error(carId)
  const q = quote({
    carId,
    start,
    end,
    settings: defaultState(TODAY).cars[carId],
    prices: {},
    taken: new Set(),
    rules: defaultState(TODAY).rules,
    addOns: [],
  })
  return {
    id: `req${String(serial).padStart(40, '0')}`,
    ref: `TR-${String(serial).padStart(5, '0')}`,
    carId,
    start,
    end,
    spot: 'vps',
    addOns: [],
    quote: q,
    payRest: 'venmo',
    ...customer,
    status: 'requested',
    createdAt: '2027-02-20T15:00:00.000Z',
    updatedAt: '2027-02-20T15:00:00.000Z',
    ...over,
  }
}

/** Signed in, with live state and these requests. */
export function signedInRoutes(state: PublicState, requests: BookingRequest[]): Record<string, Answer> {
  return {
    'GET /api/owner/session': { body: { signedIn: true, configured: true } },
    'GET /api/state': { body: state },
    'GET /api/owner/requests': { body: { requests } },
  }
}

export function renderOwner(path = '/owner') {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/owner/*" element={<OwnerApp />} />
      </Routes>
    </MemoryRouter>,
  )
}
