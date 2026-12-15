import { describe, expect, it } from 'vitest'
import { API } from '../shared/api'
import { addDays } from '../shared/dates'
import { MAX_TRIP_DAYS } from '../shared/rules'
import { sha256Hex } from './crypto'
import { KEYS } from './storage'
import { CUSTOMER, errorOf, HOME_IP, kit, NOON, TODAY } from './test/kit'

describe('POST /api/requests', () => {
  it('stores a valid request as requested, with the server quote frozen in', async () => {
    const t = kit()
    const input = await t.input({ addOns: ['cooler-12'] })
    const res = await t.call('POST', API.requests, { body: input })
    expect(res.status).toBe(201)
    expect(res.headers.get('content-type')).toBe('application/json')
    expect(res.headers.get('cache-control')).toBe('no-store')
    const body = await res.json()
    expect(body.id).toMatch(/^[A-Za-z0-9_-]{43}$/)
    expect(body.ref).toMatch(/^TR-[23456789ABCDEFGHJKMNPQRSTVWXYZ]{5}$/)
    expect(body.status).toBe('requested')
    expect(body.quote.total).toBe(input.shownTotal)
    expect(body.quote.addOns.map((a: { id: string }) => a.id)).toEqual(['cooler-12'])

    const stored = await t.stored(body.id)
    expect(stored).toMatchObject({
      id: body.id,
      ref: body.ref,
      status: 'requested',
      carId: 'mirage-2023',
      start: '2026-12-20',
      end: '2026-12-23',
      spot: 'vps',
      addOns: ['cooler-12'],
      payRest: 'venmo',
      ...CUSTOMER,
      createdAt: NOON.toISOString(),
      updatedAt: NOON.toISOString(),
    })
    expect(stored?.quote).toEqual(body.quote)
    expect(stored).not.toHaveProperty('website')
    expect(stored).not.toHaveProperty('shownTotal')
  })

  it('keeps the frozen quote when the owner changes prices later', async () => {
    const t = kit()
    const created = await t.create()
    await t.owner('PATCH', API.ownerCar('mirage-2023'), { body: { basePrice: 9900 } })
    expect((await t.stored(created.id))?.quote).toEqual(created.quote)
  })

  it('refuses a shown total one cent off either way and stores nothing; the exact total passes', async () => {
    const t = kit()
    const input = await t.input()
    for (const shownTotal of [input.shownTotal + 1, input.shownTotal - 1]) {
      const refused = await errorOf(await t.call('POST', API.requests, { body: { ...input, shownTotal } }))
      expect(refused).toMatchObject({ status: 409, code: 'TOTAL_MISMATCH' })
    }
    expect(await t.stores.requests.list(KEYS.requestPrefix)).toEqual([])
    expect((await t.call('POST', API.requests, { body: input })).status).toBe(201)
  })

  it('quotes again from live state: a new owner day price counts and an old total is refused', async () => {
    const t = kit()
    const stale = await t.input()
    await t.owner('POST', API.ownerDays, {
      body: { carId: 'mirage-2023', dates: ['2026-12-21'], action: 'price', price: 9900 },
    })
    expect((await errorOf(await t.call('POST', API.requests, { body: stale }))).code).toBe('TOTAL_MISMATCH')
    const fresh = await t.input()
    expect(fresh.shownTotal).not.toBe(stale.shownTotal)
    const res = await t.call('POST', API.requests, { body: fresh })
    expect(res.status).toBe(201)
    const { quote } = await res.json()
    expect(quote.dayLines.find((line: { date: string }) => line.date === '2026-12-21')).toMatchObject({ price: 9900, custom: true })
  })

  it('a filled honeypot is SPAM and nothing is stored; an empty one passes', async () => {
    const t = kit()
    const filled = await errorOf(await t.send({ website: 'http://spam.test' }))
    expect(filled).toMatchObject({ status: 400, code: 'SPAM' })
    expect(await t.stores.requests.list(KEYS.requestPrefix)).toEqual([])
    expect(t.push.sent).toEqual([])
    expect((await t.send({ website: '' })).status).toBe(201)
  })

  it('six writes in ten minutes pass, the seventh is refused, another address and a new window pass', async () => {
    const t = kit()
    const input = await t.input()
    for (let i = 0; i < 6; i++) expect((await t.call('POST', API.requests, { body: input })).status).toBe(201)
    const seventh = await t.call('POST', API.requests, { body: input })
    expect((await errorOf(seventh.clone())).code).toBe('RATE_LIMITED')
    expect(seventh.status).toBe(429)
    expect(Number(seventh.headers.get('retry-after'))).toBeGreaterThan(0)
    expect(await t.stores.requests.list(KEYS.requestPrefix)).toHaveLength(6)

    t.setIp('198.51.100.20')
    expect((await t.call('POST', API.requests, { body: input })).status).toBe(201)
    t.setIp(HOME_IP)
    t.advance(10 * 60_000)
    expect((await t.call('POST', API.requests, { body: input })).status).toBe(201)
  })

  it('counts refused writes too, and stores only a hash of the address', async () => {
    const t = kit()
    for (let i = 0; i < 6; i++) expect((await t.call('POST', API.requests, { raw: '{oops' })).status).toBe(400)
    expect((await errorOf(await t.send())).code).toBe('RATE_LIMITED')
    const keys = await t.stores.private.list('rate/')
    expect(keys).toEqual([KEYS.rate('write', sha256Hex(HOME_IP))])
    expect(keys.join()).not.toContain(HOME_IP)
  })

  it('a taken day cannot be requested (the return day counts); free days can', async () => {
    const t = kit()
    await t.owner('POST', API.ownerDays, { body: { carId: 'mirage-2023', dates: ['2026-12-23'], action: 'taken' } })
    expect(await errorOf(await t.send({ start: '2026-12-20', end: '2026-12-23' }))).toMatchObject({
      status: 409,
      code: 'DATES_TAKEN',
    })
    expect((await t.send({ start: '2026-12-24', end: '2026-12-27' })).status).toBe(201)
    expect((await t.send({ carId: 'mustang-2021', start: '2026-12-20', end: '2026-12-23' })).status).toBe(201)
  })

  it('a pick-up before today is refused; today is fine', async () => {
    const t = kit()
    const yesterday = addDays(TODAY, -1)
    expect(await errorOf(await t.send({ start: yesterday, end: addDays(TODAY, 2) }))).toMatchObject({
      status: 400,
      code: 'START_IN_PAST',
    })
    expect((await t.send({ start: TODAY, end: addDays(TODAY, 2) })).status).toBe(201)
  })

  it(`a trip of ${MAX_TRIP_DAYS + 1} days is refused; ${MAX_TRIP_DAYS} is fine`, async () => {
    const t = kit()
    const start = '2027-01-04'
    expect(await errorOf(await t.send({ start, end: addDays(start, MAX_TRIP_DAYS + 1) }))).toMatchObject({
      status: 400,
      code: 'TOO_LONG',
    })
    expect((await t.send({ start, end: addDays(start, MAX_TRIP_DAYS) })).status).toBe(201)
  })

  it('a return before the pick-up is END_BEFORE_START, even with the empty quote total of 0', async () => {
    const t = kit()
    for (const shownTotal of [0, 9600]) {
      expect(await errorOf(await t.send({ start: '2026-12-23', end: '2026-12-20', shownTotal }))).toMatchObject({
        status: 400,
        code: 'END_BEFORE_START',
      })
    }
    expect(await errorOf(await t.send({ start: '2027-01-04', end: '2027-06-04', shownTotal: 0 }))).toMatchObject({
      status: 400,
      code: 'TOO_LONG',
    })
    expect(await t.stores.requests.list(KEYS.requestPrefix)).toEqual([])
  })

  it('a paused car is refused; once running again it takes requests', async () => {
    const t = kit()
    await t.owner('PATCH', API.ownerCar('mirage-2023'), { body: { paused: true } })
    expect(await errorOf(await t.send())).toMatchObject({ status: 409, code: 'CAR_PAUSED' })
    await t.owner('PATCH', API.ownerCar('mirage-2023'), { body: { paused: false } })
    expect((await t.send()).status).toBe(201)
  })

  it('names the field that failed, and refuses a body that is not JSON', async () => {
    const t = kit()
    expect(await errorOf(await t.send({ email: 'not an address' }))).toMatchObject({
      status: 400,
      code: 'INVALID',
      field: 'email',
    })
    expect(await errorOf(await t.send({ addOns: ['refuel'], carId: 'explorer-2024' }))).toMatchObject({
      code: 'INVALID',
      field: 'addOns',
    })
    expect(await errorOf(await t.call('POST', API.requests, { raw: 'carId=mirage-2023' }))).toMatchObject({
      status: 400,
      code: 'BAD_JSON',
    })
    expect(await t.stores.requests.list(KEYS.requestPrefix)).toEqual([])
  })

  it('refuses a post sent from another site; this site and plain clients pass', async () => {
    const t = kit()
    const input = await t.input()
    const crossSite = await t.call('POST', API.requests, {
      body: input,
      origin: 'https://elsewhere.test',
      headers: { 'sec-fetch-site': 'cross-site' },
    })
    expect(await errorOf(crossSite)).toMatchObject({ status: 403, code: 'BAD_ORIGIN' })
    expect((await t.call('POST', API.requests, { body: input, headers: { 'sec-fetch-site': 'same-origin' } })).status).toBe(201)
    expect((await t.call('POST', API.requests, { body: input, origin: null })).status).toBe(201)
  })

  it('gives every request its own reference', async () => {
    const t = kit()
    const refs = new Set<string>()
    for (let i = 0; i < 6; i++) refs.add((await t.create()).ref)
    expect(refs.size).toBe(6)
  })
})

describe('GET /api/requests/:id', () => {
  it('answers status and trip only: never name, mobile, email or note', async () => {
    const t = kit()
    const created = await t.create()
    const res = await t.call('GET', API.request(created.id))
    expect(res.status).toBe(200)
    const text = await res.text()
    const body = JSON.parse(text)
    expect(Object.keys(body).sort()).toEqual(['carId', 'deposit', 'end', 'id', 'ref', 'spot', 'start', 'status', 'total'])
    expect(body).toMatchObject({
      id: created.id,
      ref: created.ref,
      status: 'requested',
      carId: 'mirage-2023',
      total: created.quote.total,
      deposit: created.quote.deposit,
    })
    for (const detail of Object.values(CUSTOMER)) expect(text).not.toContain(detail)
  })

  it('follows the request through its states', async () => {
    const t = kit()
    const { id } = await t.create()
    await t.owner('POST', API.ownerConfirm(id))
    expect((await (await t.call('GET', API.request(id))).json()).status).toBe('confirmed')
  })

  it('an unknown id is 404; a malformed id is 404 without touching storage', async () => {
    const t = kit()
    const unknown = 'A'.repeat(43)
    expect(await errorOf(await t.call('GET', API.request(unknown)))).toMatchObject({ status: 404, code: 'NOT_FOUND' })
    expect(t.requestReads).toEqual([KEYS.request(unknown)])

    t.requestReads.length = 0
    for (const bad of ['abc', 'A'.repeat(42), 'A'.repeat(44), `${'A'.repeat(42)}.`, `${'A'.repeat(42)}%`]) {
      expect(await errorOf(await t.call('GET', `/api/requests/${bad}`))).toMatchObject({ status: 404, code: 'NOT_FOUND' })
    }
    expect(await errorOf(await t.call('GET', '/api/requests/%E0%A4%A'))).toMatchObject({ status: 404 })
    expect(t.requestReads).toEqual([])
  })
})
