import { describe, expect, it } from 'vitest'
import { defaultCarSettings, FLEET } from '../data/fleet'
import { API } from '../shared/api'
import { addDays, eachDay } from '../shared/dates'
import { DEFAULT_RULES, STATE_WINDOW } from '../shared/rules'
import type { CarId } from '../shared/types'
import { KEYS, storeName } from './storage'
import { kit, TODAY } from './test/kit'

function defaults(carId: CarId) {
  const car = FLEET.find((c) => c.id === carId)
  if (!car) throw new Error(carId)
  return { ...defaultCarSettings(car), prices: {}, taken: [] }
}

describe('store names', () => {
  it('carry the deploy context, so previews and local runs never touch production data', () => {
    expect(storeName('requests', 'production')).toBe('tr-production-requests')
    expect(storeName('requests', 'deploy-preview')).toBe('tr-deploy-preview-requests')
    expect(storeName('requests', 'branch-deploy')).toBe('tr-branch-deploy-requests')
    expect(storeName('requests', 'dev')).toBe('tr-dev-requests')
    expect(storeName('requests', undefined)).toBe('tr-dev-requests')
    expect(storeName('requests', '')).toBe('tr-dev-requests')
    expect(storeName('fleet', 'Production')).toBe('tr-production-fleet')
    expect(storeName('private', 'deploy preview/1')).toBe('tr-deploypreview1-private')
    expect(storeName('private', '???')).toBe('tr-dev-private')
  })
})

describe('GET /api/state', () => {
  it('starts from the defaults: today in Chicago, default rules, every car at its fleet settings', async () => {
    const t = kit()
    const res = await t.call('GET', API.state)
    expect(res.status).toBe(200)
    expect(res.headers.get('content-type')).toBe('application/json')
    expect(res.headers.get('cache-control')).toBe('no-store')
    const state = await res.json()
    expect(state.today).toBe(TODAY)
    expect(state.rules).toEqual(DEFAULT_RULES)
    expect(state.hiddenReviews).toEqual([])
    expect(Object.keys(state.cars).sort()).toEqual(FLEET.map((car) => car.id).sort())
    for (const car of FLEET) expect(state.cars[car.id]).toEqual(defaults(car.id))
  })

  it('today is the date in America/Chicago, not in UTC', async () => {
    const t = kit()
    t.setNow(new Date('2026-12-16T05:30:00Z'))
    expect((await t.state()).today).toBe('2026-12-15')
    t.setNow(new Date('2026-12-16T06:00:00Z'))
    expect((await t.state()).today).toBe('2026-12-16')
  })

  it('carries owner marks and prices from 31 days back through 366 ahead, and nothing outside', async () => {
    const t = kit()
    const inside = [addDays(TODAY, -STATE_WINDOW.backDays), addDays(TODAY, STATE_WINDOW.aheadDays)]
    const outside = [addDays(TODAY, -STATE_WINDOW.backDays - 1), addDays(TODAY, STATE_WINDOW.aheadDays + 1)]
    const dates = [...inside, ...outside]
    await t.owner('POST', API.ownerDays, { body: { carId: 'gladiator-2023', dates, action: 'taken' } })
    await t.owner('POST', API.ownerDays, { body: { carId: 'gladiator-2023', dates, action: 'price', price: 12000 } })
    const car = (await t.state()).cars['gladiator-2023']
    expect(car.taken).toEqual(inside)
    expect(car.prices).toEqual({ [inside[0]]: 12000, [inside[1]]: 12000 })
  })

  it('shows the days of a confirmed request only inside the window', async () => {
    const t = kit()
    const start = addDays(TODAY, STATE_WINDOW.aheadDays - 3)
    const end = addDays(TODAY, STATE_WINDOW.aheadDays + 4)
    const { id } = await t.create({ carId: 'explorer-2025', start, end })
    await t.owner('POST', API.ownerConfirm(id))
    expect((await t.state()).cars['explorer-2025'].taken).toEqual(eachDay(start, addDays(TODAY, STATE_WINDOW.aheadDays)))
    expect((await t.stored(id))?.status).toBe('confirmed')
  })

  it('stored settings override the defaults per car; anything malformed falls back to the defaults', async () => {
    const t = kit()
    await t.stores.fleet.setJSON(KEYS.car('mustang-2021'), { basePrice: 7100, floor: 3000, deposit: 100, paused: true })
    await t.stores.fleet.setJSON(KEYS.car('mirage-2023'), { basePrice: 'cheap' })
    await t.stores.fleet.setJSON(KEYS.rules, { tiers: 'none' })
    await t.stores.fleet.setJSON(KEYS.reviewsHidden, ['mirage-2023-1', 'nobody-9', 42])
    await t.stores.fleet.setJSON(KEYS.days('explorer-2024'), {
      taken: ['2026-12-31', 'soon', '2026-12-30', '2026-12-31'],
      prices: { '2026-12-30': 6100, tomorrow: 5, '2026-12-29': 'x' },
    })
    const state = await t.state()
    expect(state.cars['mustang-2021']).toEqual({ basePrice: 7100, floor: 3000, deposit: 100, paused: true, prices: {}, taken: [] })
    expect(state.cars['mirage-2023']).toEqual(defaults('mirage-2023'))
    expect(state.rules).toEqual(DEFAULT_RULES)
    expect(state.hiddenReviews).toEqual(['mirage-2023-1'])
    expect(state.cars['explorer-2024'].taken).toEqual(['2026-12-30', '2026-12-31'])
    expect(state.cars['explorer-2024'].prices).toEqual({ '2026-12-30': 6100 })
  })

  it('a malformed request blob is skipped, not served', async () => {
    const t = kit()
    const { id } = await t.create()
    await t.owner('POST', API.ownerConfirm(id))
    await t.stores.requests.setJSON(KEYS.request('F'.repeat(43)), { id: 'F'.repeat(43), status: 'confirmed' })
    expect((await t.state()).cars['mirage-2023'].taken).toEqual(['2026-12-20', '2026-12-21', '2026-12-22', '2026-12-23'])
    const { requests } = await (await t.owner('GET', API.ownerRequests)).json()
    expect(requests.map((r: { id: string }) => r.id)).toEqual([id])
  })
})
