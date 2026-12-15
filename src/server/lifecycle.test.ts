import { describe, expect, it } from 'vitest'
import { API } from '../shared/api'
import { dayLabel } from '../shared/dates'
import type { BookingRequest } from '../shared/types'
import { CUSTOMER, errorOf, kit, NOON } from './test/kit'

const TRIP_DAYS = ['2026-12-20', '2026-12-21', '2026-12-22', '2026-12-23']

async function requestOf(res: Response): Promise<BookingRequest> {
  return ((await res.json()) as { request: BookingRequest }).request
}

describe('availability through the API', () => {
  it('a requested-only request takes no days; confirming takes start through end', async () => {
    const t = kit()
    const { id } = await t.create()
    expect((await t.state()).cars['mirage-2023'].taken).toEqual([])

    const res = await t.owner('POST', API.ownerConfirm(id))
    expect(res.status).toBe(200)
    expect(await requestOf(res)).toMatchObject({ id, status: 'confirmed', confirmedAt: NOON.toISOString() })
    expect((await t.state()).cars['mirage-2023'].taken).toEqual(TRIP_DAYS)
    expect((await t.state()).cars['mustang-2021'].taken).toEqual([])
    expect((await errorOf(await t.send({ start: '2026-12-23', end: '2026-12-26' }))).code).toBe('DATES_TAKEN')
  })

  it('two requests for the same days: the first confirms, the second is refused with the date and the ref', async () => {
    const t = kit()
    const first = await t.create()
    const second = await t.create()
    expect((await t.owner('POST', API.ownerConfirm(first.id))).status).toBe(200)

    const refused = await errorOf(await t.owner('POST', API.ownerConfirm(second.id)))
    expect(refused).toMatchObject({ status: 409, code: 'DATES_TAKEN' })
    expect(refused.message).toContain(dayLabel('2026-12-20'))
    expect(refused.message).toContain(first.ref)
    expect((await t.stored(second.id))?.status).toBe('requested')
  })

  it('an overlap of one day at either end is a clash too', async () => {
    const t = kit()
    const held = await t.create()
    const before = await t.create({ start: '2026-12-17', end: '2026-12-20' })
    const after = await t.create({ start: '2026-12-23', end: '2026-12-26' })
    const clear = await t.create({ start: '2026-12-24', end: '2026-12-26' })
    await t.owner('POST', API.ownerConfirm(held.id))
    for (const [r, day] of [[before, '2026-12-20'], [after, '2026-12-23']] as const) {
      const refused = await errorOf(await t.owner('POST', API.ownerConfirm(r.id)))
      expect(refused.code).toBe('DATES_TAKEN')
      expect(refused.message).toContain(dayLabel(day))
    }
    expect((await t.owner('POST', API.ownerConfirm(clear.id))).status).toBe(200)
  })

  it('an owner mark that clashes at confirm is refused, naming the date', async () => {
    const t = kit()
    const { id } = await t.create()
    await t.owner('POST', API.ownerDays, { body: { carId: 'mirage-2023', dates: ['2026-12-21'], action: 'taken' } })
    const refused = await errorOf(await t.owner('POST', API.ownerConfirm(id)))
    expect(refused).toMatchObject({ status: 409, code: 'DATES_TAKEN' })
    expect(refused.message).toContain(dayLabel('2026-12-21'))
    await t.owner('POST', API.ownerDays, { body: { carId: 'mirage-2023', dates: ['2026-12-21'], action: 'free' } })
    expect((await t.owner('POST', API.ownerConfirm(id))).status).toBe(200)
  })

  it('declining frees the days, and the other request can then confirm', async () => {
    const t = kit()
    const first = await t.create()
    const second = await t.create()
    await t.owner('POST', API.ownerConfirm(first.id))
    const declined = await requestOf(await t.owner('POST', API.ownerDecline(first.id)))
    expect(declined).toMatchObject({ status: 'declined', declinedAt: NOON.toISOString() })
    expect((await t.state()).cars['mirage-2023'].taken).toEqual([])
    expect((await t.owner('POST', API.ownerConfirm(second.id))).status).toBe(200)
    expect((await t.state()).cars['mirage-2023'].taken).toEqual(TRIP_DAYS)
  })

  it('deleting frees the days and removes the request', async () => {
    const t = kit()
    const { id } = await t.create()
    await t.owner('POST', API.ownerConfirm(id))
    expect((await t.state()).cars['mirage-2023'].taken).toEqual(TRIP_DAYS)
    const res = await t.owner('DELETE', API.ownerRequest(id))
    expect(res.status).toBe(200)
    expect(await res.json()).toEqual({ ok: true })
    expect((await t.state()).cars['mirage-2023'].taken).toEqual([])
    expect(await t.stored(id)).toBeNull()
    expect((await t.call('GET', API.request(id))).status).toBe(404)
    expect((await t.owner('DELETE', API.ownerRequest(id))).status).toBe(200)
    expect((await t.owner('DELETE', API.ownerRequest('not-an-id'))).status).toBe(404)
  })

  it('a paid request keeps its days taken', async () => {
    const t = kit()
    const { id } = await t.create()
    await t.owner('POST', API.ownerConfirm(id))
    await t.owner('POST', API.ownerPaid(id))
    expect((await t.state()).cars['mirage-2023'].taken).toEqual(TRIP_DAYS)
  })
})

describe('owner request states', () => {
  it('confirming again changes nothing; a declined request cannot be confirmed', async () => {
    const t = kit()
    const { id } = await t.create()
    const once = await requestOf(await t.owner('POST', API.ownerConfirm(id)))
    t.advance(60_000)
    const twice = await t.owner('POST', API.ownerConfirm(id))
    expect(twice.status).toBe(200)
    expect(await requestOf(twice)).toEqual(once)

    const other = await t.create({ start: '2027-01-10', end: '2027-01-12' })
    await t.owner('POST', API.ownerDecline(other.id))
    expect(await errorOf(await t.owner('POST', API.ownerConfirm(other.id)))).toMatchObject({
      status: 409,
      code: 'WRONG_STATE',
    })
  })

  it('marks paid only from confirmed, by the owner; again on paid changes nothing', async () => {
    const t = kit()
    const { id } = await t.create()
    expect(await errorOf(await t.owner('POST', API.ownerPaid(id)))).toMatchObject({ status: 409, code: 'WRONG_STATE' })
    await t.owner('POST', API.ownerConfirm(id))
    t.advance(60_000)
    const paid = await requestOf(await t.owner('POST', API.ownerPaid(id)))
    expect(paid).toMatchObject({ status: 'paid', paidBy: 'owner', paidAt: t.now().toISOString() })
    t.advance(60_000)
    expect(await requestOf(await t.owner('POST', API.ownerPaid(id)))).toEqual(paid)
  })

  it('a paid request cannot be declined or confirmed again', async () => {
    const t = kit()
    const { id } = await t.create()
    await t.owner('POST', API.ownerConfirm(id))
    await t.owner('POST', API.ownerPaid(id))
    expect(await errorOf(await t.owner('POST', API.ownerDecline(id)))).toMatchObject({ status: 409, code: 'WRONG_STATE' })
    expect(await errorOf(await t.owner('POST', API.ownerConfirm(id)))).toMatchObject({ status: 409, code: 'WRONG_STATE' })
    expect((await t.stored(id))?.status).toBe('paid')
  })

  it('declining again changes nothing; a confirmed request can be declined', async () => {
    const t = kit()
    const { id } = await t.create()
    await t.owner('POST', API.ownerConfirm(id))
    const declined = await requestOf(await t.owner('POST', API.ownerDecline(id)))
    expect(declined.status).toBe('declined')
    t.advance(60_000)
    expect(await requestOf(await t.owner('POST', API.ownerDecline(id)))).toEqual(declined)
  })

  it('lists every request newest first, with the details the owner needs', async () => {
    const t = kit()
    const older = await t.create()
    t.advance(60_000)
    const newer = await t.create({ carId: 'gladiator-2023' })
    const res = await t.owner('GET', API.ownerRequests)
    expect(res.status).toBe(200)
    const { requests } = (await res.json()) as { requests: BookingRequest[] }
    expect(requests.map((r) => r.id)).toEqual([newer.id, older.id])
    expect(requests[0]).toMatchObject({ ...CUSTOMER, carId: 'gladiator-2023', status: 'requested' })
  })

  it('unknown and malformed ids are 404 for confirm, decline and paid', async () => {
    const t = kit()
    for (const path of [API.ownerConfirm, API.ownerDecline, API.ownerPaid]) {
      expect(await errorOf(await t.owner('POST', path('B'.repeat(43))))).toMatchObject({ status: 404, code: 'NOT_FOUND' })
      expect(await errorOf(await t.owner('POST', path('short')))).toMatchObject({ status: 404, code: 'NOT_FOUND' })
    }
  })
})
