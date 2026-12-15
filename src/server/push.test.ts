import { describe, expect, it } from 'vitest'
import { API } from '../shared/api'
import { shortDate } from '../shared/dates'
import { carTitle, pushForNewRequest, pushTest } from '../shared/messages'
import { mobileDigits } from '../shared/validate'
import { siteConfig } from '../site.config'
import { sha256Hex } from './crypto'
import { KEYS } from './storage'
import { CUSTOMER, errorOf, kit, NOON, type Kit } from './test/kit'

const PHONE_A = { endpoint: 'https://push.example.test/send/phone-a', keys: { p256dh: 'BPhoneA_key-0001', auth: 'authA_0001' } }
const PHONE_B = {
  endpoint: 'https://push.example.test/send/phone-b',
  expirationTime: null,
  keys: { p256dh: 'BPhoneB_key-0002', auth: 'authB_0002' },
}
const PHONE_C = { endpoint: 'https://push.example.test/send/phone-c', keys: { p256dh: 'BPhoneC_key-0003', auth: 'authC_0003' } }

const deviceKey = (endpoint: string) => KEYS.push(sha256Hex(endpoint))

async function subscribe(t: Kit, subscription: unknown): Promise<Response> {
  return t.owner('POST', API.ownerPushSubscribe, { body: { subscription } })
}

describe('push alerts', () => {
  it('a new request alerts every device with car, dates and ref, and none of the customer details', async () => {
    const t = kit()
    await subscribe(t, PHONE_A)
    await subscribe(t, PHONE_B)
    const created = await t.create()
    expect(t.push.sent.map((p) => p.endpoint).sort()).toEqual([PHONE_A.endpoint, PHONE_B.endpoint])

    const { payload } = t.push.sent[0]
    expect(payload).toEqual(pushForNewRequest({ ref: created.ref, carId: 'mirage-2023', start: '2026-12-20', end: '2026-12-23' }))
    const text = JSON.stringify(payload)
    expect(text).toContain(carTitle('mirage-2023'))
    expect(text).toContain(shortDate('2026-12-20'))
    expect(text).toContain(shortDate('2026-12-23'))
    expect(text).toContain(created.ref)
    for (const detail of [...Object.values(CUSTOMER), CUSTOMER.name.split(' ')[0], mobileDigits(CUSTOMER.mobile)]) {
      expect(text).not.toContain(detail)
    }
  })

  it('a 410 or 404 from the push service removes that device; a 500 keeps it', async () => {
    const t = kit()
    for (const phone of [PHONE_A, PHONE_B, PHONE_C]) await subscribe(t, phone)
    t.push.status.set(PHONE_A.endpoint, 410)
    t.push.status.set(PHONE_B.endpoint, 404)
    t.push.status.set(PHONE_C.endpoint, 500)
    await t.create()
    expect(await t.stores.private.list(KEYS.pushPrefix)).toEqual([deviceKey(PHONE_C.endpoint)])
  })

  it('push test answers how many devices took it, and drops the ones that are gone', async () => {
    const t = kit()
    expect(await (await t.owner('POST', API.ownerPushTest)).json()).toEqual({ sent: 0 })
    await subscribe(t, PHONE_A)
    await subscribe(t, PHONE_B)
    t.push.status.set(PHONE_B.endpoint, 410)
    expect(await (await t.owner('POST', API.ownerPushTest)).json()).toEqual({ sent: 1 })
    expect(t.push.sent.map((p) => p.payload)).toEqual([pushTest(), pushTest()])
    expect(await (await t.owner('POST', API.ownerPushTest)).json()).toEqual({ sent: 1 })
    expect(t.push.sent).toHaveLength(3)
  })

  it('VAPID keys are made once, kept in the private store, and sent with the site email as subject', async () => {
    const t = kit()
    expect(await t.stores.private.getJSON(KEYS.vapid)).toBeNull()
    const first = await (await t.owner('GET', API.ownerPushKey)).json()
    expect(first.publicKey).toMatch(/^[A-Za-z0-9_-]{87}$/)
    expect(await (await t.owner('GET', API.ownerPushKey)).json()).toEqual(first)

    const stored = await t.stores.private.getJSON<{ publicKey: string; privateKey: string }>(KEYS.vapid)
    expect(stored?.publicKey).toBe(first.publicKey)
    expect(Object.keys(first)).toEqual(['publicKey'])

    await subscribe(t, PHONE_A)
    await t.owner('POST', API.ownerPushTest)
    expect(t.push.sent[0].vapid).toEqual({
      subject: `mailto:${siteConfig.email}`,
      publicKey: first.publicKey,
      privateKey: stored?.privateKey,
    })
  })

  it('stores one entry per device; the same device twice is one entry; unsubscribe removes it', async () => {
    const t = kit()
    expect(await (await subscribe(t, PHONE_A)).json()).toEqual({ ok: true })
    await subscribe(t, PHONE_A)
    await subscribe(t, PHONE_B)
    expect(await t.stores.private.list(KEYS.pushPrefix)).toEqual([deviceKey(PHONE_A.endpoint), deviceKey(PHONE_B.endpoint)].sort())
    expect(await t.stores.private.getJSON(deviceKey(PHONE_A.endpoint))).toEqual({
      endpoint: PHONE_A.endpoint,
      expirationTime: null,
      keys: PHONE_A.keys,
      createdAt: NOON.toISOString(),
    })

    const res = await t.owner('POST', API.ownerPushUnsubscribe, { body: { endpoint: PHONE_A.endpoint } })
    expect(await res.json()).toEqual({ ok: true })
    expect(await t.stores.private.list(KEYS.pushPrefix)).toEqual([deviceKey(PHONE_B.endpoint)])
  })

  it('refuses anything that is not a real subscription', async () => {
    const t = kit()
    const bad = [
      null,
      'https://push.example.test/send/phone-a',
      { endpoint: 'http://push.example.test/send/phone-a', keys: PHONE_A.keys },
      { endpoint: 'not a url', keys: PHONE_A.keys },
      { endpoint: PHONE_A.endpoint },
      { endpoint: PHONE_A.endpoint, keys: { p256dh: 'has spaces', auth: 'authA_0001' } },
      { endpoint: PHONE_A.endpoint, keys: { p256dh: 'BPhoneA_key-0001' } },
      { endpoint: PHONE_A.endpoint, keys: PHONE_A.keys, expirationTime: 'soon' },
      { endpoint: `https://push.example.test/${'x'.repeat(2100)}`, keys: PHONE_A.keys },
    ]
    for (const subscription of bad) {
      expect(await errorOf(await subscribe(t, subscription))).toMatchObject({ status: 400, code: 'INVALID', field: 'subscription' })
    }
    expect(await t.stores.private.list(KEYS.pushPrefix)).toEqual([])
    expect(await errorOf(await t.owner('POST', API.ownerPushUnsubscribe, { body: {} }))).toMatchObject({
      status: 400,
      code: 'INVALID',
      field: 'endpoint',
    })
  })

  it('a push service that cannot be reached never fails the request, and keeps the device', async () => {
    const t = kit()
    await subscribe(t, PHONE_A)
    t.push.setUnreachable(true)
    expect((await t.send()).status).toBe(201)
    expect(await t.stores.requests.list(KEYS.requestPrefix)).toHaveLength(1)
    expect(await t.stores.private.list(KEYS.pushPrefix)).toEqual([deviceKey(PHONE_A.endpoint)])
  })

  it('a device list that cannot be read never fails the request either', async () => {
    const t = kit()
    await subscribe(t, PHONE_A)
    t.stores.private.list = async () => {
      throw new Error('store offline')
    }
    expect((await t.send()).status).toBe(201)
    expect(await t.stores.requests.list(KEYS.requestPrefix)).toHaveLength(1)
    expect(t.push.sent).toEqual([])
  })

  it('with no devices a new request sends nothing and makes no keys', async () => {
    const t = kit()
    await t.create()
    expect(t.push.sent).toEqual([])
    expect(await t.stores.private.getJSON(KEYS.vapid)).toBeNull()
  })
})
