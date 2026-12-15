import { describe, expect, it } from 'vitest'
import { API } from '../shared/api'
import { pushForPaid } from '../shared/messages'
import { SIGNATURE_TOLERANCE_SECONDS, stripeSignatureMatches } from './stripe'
import { checkoutEvent, errorOf, kit, stripeSignature, WEBHOOK_SECRET, type Kit } from './test/kit'

const DEVICE = { endpoint: 'https://push.example.test/send/owner-phone', keys: { p256dh: 'BKeyForOwnerPhone_1', auth: 'authOwner_1' } }

/** A confirmed request with one owner device subscribed. */
async function confirmedRequest(t: Kit) {
  const created = await t.create()
  await t.owner('POST', API.ownerConfirm(created.id))
  await t.owner('POST', API.ownerPushSubscribe, { body: { subscription: DEVICE } })
  return created
}

describe('POST /api/stripe/webhook', () => {
  it('a good signature for the right deposit marks the request paid and alerts the owners', async () => {
    const t = kit()
    const created = await confirmedRequest(t)
    t.advance(5 * 60_000)
    const res = await t.webhook(checkoutEvent({ id: created.id, amount: created.quote.deposit }))
    expect(res.status).toBe(200)
    expect(await res.json()).toEqual({ received: true })

    const stored = await t.stored(created.id)
    expect(stored).toMatchObject({ status: 'paid', paidBy: 'stripe', paidAt: t.now().toISOString(), updatedAt: t.now().toISOString() })
    expect(t.push.sent.map((p) => p.payload)).toEqual([
      pushForPaid({ ref: created.ref, carId: 'mirage-2023', start: '2026-12-20', end: '2026-12-23' }),
    ])
    expect(t.push.sent[0].endpoint).toBe(DEVICE.endpoint)
    expect((await (await t.call('GET', API.request(created.id))).json()).status).toBe('paid')
  })

  it('a bad signature changes nothing: wrong secret, edited body, missing or empty header', async () => {
    const t = kit()
    const created = await confirmedRequest(t)
    const event = checkoutEvent({ id: created.id, amount: created.quote.deposit })
    const raw = JSON.stringify(event)
    const edited = raw.replace('"paid"', '"paid" ')

    const attempts: Response[] = [
      await t.webhook(event, { secret: 'whsec_someone_else' }),
      await t.call('POST', API.stripeWebhook, { raw: edited, origin: null, headers: { 'stripe-signature': stripeSignature(raw, WEBHOOK_SECRET, Math.floor(t.now().getTime() / 1000)) } }),
      await t.call('POST', API.stripeWebhook, { raw, origin: null }),
      await t.call('POST', API.stripeWebhook, { raw, origin: null, headers: { 'stripe-signature': '' } }),
      await t.call('POST', API.stripeWebhook, { raw, origin: null, headers: { 'stripe-signature': 't=123,v0=abc' } }),
    ]
    for (const res of attempts) expect(await errorOf(res)).toMatchObject({ status: 400, code: 'BAD_SIGNATURE' })
    expect((await t.stored(created.id))?.status).toBe('confirmed')
    expect(t.push.sent).toEqual([])
  })

  it('a stale timestamp is refused; one inside five minutes passes', async () => {
    const t = kit()
    const created = await confirmedRequest(t)
    const event = checkoutEvent({ id: created.id, amount: created.quote.deposit })
    const nowSeconds = Math.floor(t.now().getTime() / 1000)
    expect(await errorOf(await t.webhook(event, { t: nowSeconds - SIGNATURE_TOLERANCE_SECONDS - 1 }))).toMatchObject({
      status: 400,
      code: 'BAD_SIGNATURE',
    })
    expect((await t.stored(created.id))?.status).toBe('confirmed')
    expect((await t.webhook(event, { t: nowSeconds - SIGNATURE_TOLERANCE_SECONDS + 10 })).status).toBe(200)
    expect((await t.stored(created.id))?.status).toBe('paid')
  })

  it('a wrong amount, a wrong currency, an unpaid session or another event changes nothing', async () => {
    const t = kit()
    const created = await confirmedRequest(t)
    const deposit = created.quote.deposit
    const events = [
      checkoutEvent({ id: created.id, amount: deposit - 1 }),
      checkoutEvent({ id: created.id, amount: deposit + 100 }),
      checkoutEvent({ id: created.id, amount: deposit, currency: 'eur' }),
      checkoutEvent({ id: created.id, amount: deposit, paymentStatus: 'unpaid' }),
      checkoutEvent({ id: created.id, amount: deposit, type: 'checkout.session.expired' }),
      { type: 'checkout.session.completed', data: null },
      { type: 'checkout.session.completed', data: { object: 'nope' } },
      { type: 'payment_intent.succeeded' },
    ]
    for (const event of events) {
      const res = await t.webhook(event)
      expect(res.status).toBe(200)
      expect(await res.json()).toEqual({ received: true })
    }
    expect((await t.stored(created.id))?.status).toBe('confirmed')
    expect(t.push.sent).toEqual([])
  })

  it('an unknown or malformed request id changes nothing', async () => {
    const t = kit()
    const created = await confirmedRequest(t)
    for (const id of ['D'.repeat(43), 'TR-ABCDE', '', null]) {
      const res = await t.webhook(checkoutEvent({ id: id as string, amount: created.quote.deposit }))
      expect(res.status).toBe(200)
    }
    expect((await t.stored(created.id))?.status).toBe('confirmed')
    expect(await t.stores.requests.list('req/')).toEqual([`req/${created.id}`])
  })

  it('a request that is not confirmed is not marked; one already paid is left as it is', async () => {
    const t = kit()
    const requested = await t.create()
    const res = await t.webhook(checkoutEvent({ id: requested.id, amount: requested.quote.deposit }))
    expect(res.status).toBe(200)
    expect((await t.stored(requested.id))?.status).toBe('requested')

    const paidByOwner = await confirmedRequest(t)
    await t.owner('POST', API.ownerPaid(paidByOwner.id))
    const before = await t.stored(paidByOwner.id)
    expect((await t.webhook(checkoutEvent({ id: paidByOwner.id, amount: paidByOwner.quote.deposit }))).status).toBe(200)
    expect(await t.stored(paidByOwner.id)).toEqual(before)
    expect(t.push.sent).toEqual([])
  })

  it('the same event twice marks paid once and alerts once', async () => {
    const t = kit()
    const created = await confirmedRequest(t)
    const event = checkoutEvent({ id: created.id, amount: created.quote.deposit })
    await t.webhook(event)
    const first = await t.stored(created.id)
    t.advance(60_000)
    expect((await t.webhook(event)).status).toBe(200)
    expect(await t.stored(created.id)).toEqual(first)
    expect(t.push.sent).toHaveLength(1)
  })

  it('a malformed body behind a good signature is 400 BAD_JSON, never 500', async () => {
    const t = kit()
    for (const raw of ['{not json', '"just a string"', '[1,2]', 'null', '']) {
      const res = await t.webhook(null, { raw })
      expect(await errorOf(res)).toMatchObject({ status: 400, code: 'BAD_JSON' })
    }
  })

  it('without STRIPE_WEBHOOK_SECRET the webhook answers 503 and changes nothing', async () => {
    for (const value of [undefined, '', ' ']) {
      const t = kit({ env: { STRIPE_WEBHOOK_SECRET: value } })
      const created = await confirmedRequest(t)
      const res = await t.webhook(checkoutEvent({ id: created.id, amount: created.quote.deposit }))
      expect(await errorOf(res)).toMatchObject({ status: 503, code: 'WEBHOOK_NOT_CONFIGURED' })
      expect((await t.stored(created.id))?.status).toBe('confirmed')
    }
  })
})

describe('stripeSignatureMatches', () => {
  const body = '{"id":"evt_1"}'
  const now = 1_800_000_000

  it('accepts any one matching v1 among several, and refuses when none match', () => {
    const good = stripeSignature(body, WEBHOOK_SECRET, now)
    const goodHex = good.split('v1=')[1]
    const wrongHex = 'f'.repeat(64)
    expect(stripeSignatureMatches(body, `t=${now},v1=${wrongHex},v1=${goodHex}`, WEBHOOK_SECRET, now)).toBe(true)
    expect(stripeSignatureMatches(body, `t=${now},v1=${wrongHex}`, WEBHOOK_SECRET, now)).toBe(false)
  })

  it('refuses a missing or repeated timestamp, and one too far ahead', () => {
    const goodHex = stripeSignature(body, WEBHOOK_SECRET, now).split('v1=')[1]
    expect(stripeSignatureMatches(body, `v1=${goodHex}`, WEBHOOK_SECRET, now)).toBe(false)
    expect(stripeSignatureMatches(body, `t=${now},t=${now},v1=${goodHex}`, WEBHOOK_SECRET, now)).toBe(false)
    expect(stripeSignatureMatches(body, stripeSignature(body, WEBHOOK_SECRET, now + 301), WEBHOOK_SECRET, now)).toBe(false)
    expect(stripeSignatureMatches(body, stripeSignature(body, WEBHOOK_SECRET, now + 30), WEBHOOK_SECRET, now)).toBe(true)
  })

  it('signs the raw text: the same JSON with other spacing does not match', () => {
    const header = stripeSignature(body, WEBHOOK_SECRET, now)
    expect(stripeSignatureMatches(body, header, WEBHOOK_SECRET, now)).toBe(true)
    expect(stripeSignatureMatches('{ "id": "evt_1" }', header, WEBHOOK_SECRET, now)).toBe(false)
  })
})
