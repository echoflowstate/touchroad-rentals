import { describe, expect, it } from 'vitest'
import { REVIEWS } from '../data/reviews'
import { API } from '../shared/api'
import { addDays } from '../shared/dates'
import { DEFAULT_RULES } from '../shared/rules'
import { SESSION_SECONDS } from './auth'
import { KEYS } from './storage'
import { errorOf, kit, NOON, ORIGIN, PASSCODE, TODAY, type Kit } from './test/kit'

const SOME_ID = 'C'.repeat(43)
const ENDPOINT = 'https://push.example.test/send/abc123'
const SUBSCRIPTION = { endpoint: ENDPOINT, expirationTime: null, keys: { p256dh: 'BPublicKey_-0123', auth: 'authSecret_-01' } }

/** Every route behind the owner gate, with a body it would take. */
const OWNER_ROUTES: readonly [method: string, path: string, body?: unknown][] = [
  ['POST', API.ownerLogout],
  ['GET', API.ownerRequests],
  ['POST', API.ownerConfirm(SOME_ID)],
  ['POST', API.ownerDecline(SOME_ID)],
  ['POST', API.ownerPaid(SOME_ID)],
  ['DELETE', API.ownerRequest(SOME_ID)],
  ['PATCH', API.ownerCar('mirage-2023'), { paused: true }],
  ['POST', API.ownerDays, { carId: 'mirage-2023', dates: ['2026-12-20'], action: 'taken' }],
  ['PUT', API.ownerRules, { ...DEFAULT_RULES, gap: { pct: 40, maxDays: 5 } }],
  ['PUT', API.ownerReview(REVIEWS[0].id), { hidden: true }],
  ['GET', API.ownerPushKey],
  ['POST', API.ownerPushSubscribe, { subscription: SUBSCRIPTION }],
  ['POST', API.ownerPushUnsubscribe, { endpoint: ENDPOINT }],
  ['POST', API.ownerPushTest],
]

async function login(t: Kit, passcode: string, origin?: string | null): Promise<Response> {
  return t.call('POST', API.ownerLogin, { body: { passcode }, origin })
}

async function sessionOf(t: Kit, cookie?: string): Promise<{ signedIn: boolean; configured: boolean }> {
  return (await t.call('GET', API.ownerSession, { cookie })).json()
}

/** Nothing an owner route could change has changed. */
async function untouched(t: Kit): Promise<void> {
  const state = await t.state()
  expect(state.cars['mirage-2023'].paused).toBe(false)
  expect(state.cars['mirage-2023'].taken).toEqual([])
  expect(state.rules).toEqual(DEFAULT_RULES)
  expect(state.hiddenReviews).toEqual([])
  expect(await t.stores.private.list(KEYS.pushPrefix)).toEqual([])
}

describe('owner sign-in', () => {
  it('a wrong passcode is 401 and sets no cookie', async () => {
    const t = kit()
    const res = await login(t, 'not-the-passcode')
    expect(await errorOf(res.clone())).toMatchObject({ status: 401, code: 'WRONG_PASSCODE', field: 'passcode' })
    expect(res.headers.get('set-cookie')).toBeNull()
  })

  it('the sixth try in 15 minutes is refused with 429 even with the right passcode', async () => {
    const t = kit()
    for (let i = 0; i < 5; i++) expect((await login(t, `wrong-${i}`)).status).toBe(401)
    const sixth = await login(t, PASSCODE)
    expect(await errorOf(sixth.clone())).toMatchObject({ status: 429, code: 'TOO_MANY_TRIES' })
    expect(sixth.headers.get('set-cookie')).toBeNull()
    expect(Number(sixth.headers.get('retry-after'))).toBeGreaterThan(0)

    t.setIp('198.51.100.20')
    expect((await login(t, PASSCODE)).status).toBe(200)
    t.setIp('203.0.113.7')
    t.advance(15 * 60_000)
    expect((await login(t, PASSCODE)).status).toBe(200)
  })

  it('a success clears the count for that address', async () => {
    const t = kit()
    for (let i = 0; i < 4; i++) expect((await login(t, `wrong-${i}`)).status).toBe(401)
    expect((await login(t, PASSCODE)).status).toBe(200)
    for (let i = 0; i < 5; i++) expect((await login(t, `wrong-${i}`)).status).toBe(401)
    expect((await login(t, PASSCODE)).status).toBe(429)
  })

  it('a success sets an HttpOnly, Secure, SameSite=Strict cookie for 30 days', async () => {
    const t = kit()
    const res = await login(t, `  ${PASSCODE} `)
    expect(res.status).toBe(200)
    expect(await res.clone().json()).toEqual({ signedIn: true, configured: true })
    const setCookie = res.headers.get('set-cookie') ?? ''
    const [pair, ...attributes] = setCookie.split(';').map((part) => part.trim())
    expect(pair).toMatch(/^tr_owner=[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/)
    expect(attributes).toEqual(['HttpOnly', 'Secure', 'SameSite=Strict', 'Path=/', `Max-Age=${SESSION_SECONDS}`])
    expect(SESSION_SECONDS).toBe(2_592_000)
    expect(await sessionOf(t, pair)).toEqual({ signedIn: true, configured: true })
    expect(await sessionOf(t)).toEqual({ signedIn: false, configured: true })
  })

  it('keeps one cookie secret, made on first use', async () => {
    const t = kit()
    expect(await t.stores.private.getJSON(KEYS.cookieSecret)).toBeNull()
    const first = await t.signIn()
    const secret = await t.stores.private.getJSON<{ secret: string }>(KEYS.cookieSecret)
    expect(secret?.secret).toMatch(/^[A-Za-z0-9_-]{43}$/)
    await t.signIn()
    expect(await t.stores.private.getJSON(KEYS.cookieSecret)).toEqual(secret)
    expect(await sessionOf(t, first)).toEqual({ signedIn: true, configured: true })
  })

  it('logout clears the cookie', async () => {
    const t = kit()
    const res = await t.owner('POST', API.ownerLogout)
    expect(res.status).toBe(200)
    expect(await res.json()).toEqual({ ok: true })
    expect(res.headers.get('set-cookie')).toMatch(/^tr_owner=; HttpOnly; Secure; SameSite=Strict; Path=\/; Max-Age=0$/)
  })

  it('checks the Origin of a login, and a refused one is not a try', async () => {
    const t = kit()
    for (let i = 0; i < 6; i++) {
      expect(await errorOf(await login(t, PASSCODE, 'https://elsewhere.test'))).toMatchObject({ status: 403, code: 'BAD_ORIGIN' })
    }
    expect(await errorOf(await login(t, PASSCODE, null))).toMatchObject({ status: 403, code: 'BAD_ORIGIN' })
    expect((await login(t, PASSCODE)).status).toBe(200)
  })

  it('refuses a login without a passcode string', async () => {
    const t = kit()
    expect(await errorOf(await t.call('POST', API.ownerLogin, { body: {} }))).toMatchObject({ status: 400, code: 'INVALID', field: 'passcode' })
    expect(await errorOf(await t.call('POST', API.ownerLogin, { raw: 'passcode' }))).toMatchObject({ status: 400, code: 'BAD_JSON' })
  })
})

describe('the owner gate', () => {
  it('without a cookie every owner route is 401 and nothing changes', async () => {
    const t = kit()
    for (const [method, path, body] of OWNER_ROUTES) {
      const refused = await errorOf(await t.call(method, path, { body }))
      expect({ path, ...refused }).toMatchObject({ path, status: 401, code: 'UNAUTHORIZED' })
    }
    await untouched(t)
  })

  it('with the cookie every owner route answers (an unknown request id is 404)', async () => {
    const t = kit()
    for (const [method, path, body] of OWNER_ROUTES) {
      const res = await t.owner(method, path, { body })
      const expected = method === 'POST' && path.startsWith(API.ownerRequests) ? 404 : 200
      expect({ path, status: res.status }).toEqual({ path, status: expected })
    }
  })

  it('a tampered cookie is 401, and the answer clears it', async () => {
    const t = kit()
    const good = await t.signIn()
    const [body, sig] = good.slice('tr_owner='.length).split('.')
    const claims = JSON.parse(Buffer.from(body, 'base64url').toString('utf8'))
    const longer = Buffer.from(JSON.stringify({ ...claims, exp: claims.exp + 10_000_000 })).toString('base64url')
    const flipped = sig.slice(0, -1) + (sig.endsWith('A') ? 'B' : 'A')
    for (const cookie of [`tr_owner=${body}.${flipped}`, `tr_owner=${longer}.${sig}`, 'tr_owner=abc', `tr_owner=${body}`, `tr_owner=${body}.${sig}.x`]) {
      const res = await t.call('GET', API.ownerRequests, { cookie })
      expect(await errorOf(res.clone())).toMatchObject({ status: 401, code: 'UNAUTHORIZED' })
      expect(res.headers.get('set-cookie')).toContain('Max-Age=0')
      expect(await sessionOf(t, cookie)).toEqual({ signedIn: false, configured: true })
    }
    expect((await t.call('GET', API.ownerRequests, { cookie: good })).status).toBe(200)
  })

  it('a cookie signed with another secret is 401', async () => {
    const a = kit()
    const b = kit()
    const fromA = await a.signIn()
    await b.signIn()
    expect((await b.call('GET', API.ownerRequests, { cookie: fromA })).status).toBe(401)
  })

  it('an expired cookie is 401; one second before it expires it still works', async () => {
    const t = kit()
    const cookie = await t.signIn()
    t.setNow(new Date(NOON.getTime() + SESSION_SECONDS * 1000 - 1000))
    expect((await t.call('GET', API.ownerRequests, { cookie })).status).toBe(200)
    t.setNow(new Date(NOON.getTime() + SESSION_SECONDS * 1000))
    expect(await errorOf(await t.call('GET', API.ownerRequests, { cookie }))).toMatchObject({ status: 401, code: 'UNAUTHORIZED' })
    expect(await sessionOf(t, cookie)).toEqual({ signedIn: false, configured: true })
  })

  it('changing the passcode signs every phone out', async () => {
    const t = kit()
    const cookie = await t.signIn()
    t.env.OWNER_PASSCODE = 'a-brand-new-passcode'
    expect((await t.call('GET', API.ownerRequests, { cookie })).status).toBe(401)
    expect((await login(t, PASSCODE)).status).toBe(401)
    expect((await login(t, 'a-brand-new-passcode')).status).toBe(200)
  })

  it('a missing or blank OWNER_PASSCODE closes sign-in and every owner route with 503', async () => {
    for (const value of [undefined, '', '   ']) {
      const t = kit({ env: { OWNER_PASSCODE: value } })
      expect(await sessionOf(t)).toEqual({ signedIn: false, configured: false })
      expect(await errorOf(await login(t, PASSCODE))).toMatchObject({ status: 503, code: 'OWNER_SIGNIN_CLOSED' })
      expect(await errorOf(await login(t, ''))).toMatchObject({ status: 503, code: 'OWNER_SIGNIN_CLOSED' })
      for (const [method, path, body] of OWNER_ROUTES) {
        expect(await errorOf(await t.call(method, path, { body, cookie: 'tr_owner=abc.def' }))).toMatchObject({
          status: 503,
          code: 'OWNER_SIGNIN_CLOSED',
        })
      }
      await untouched(t)
    }
  })

  it('a POST with a foreign or missing Origin is 403, even signed in', async () => {
    const t = kit()
    const cookie = await t.signIn()
    for (const origin of ['https://elsewhere.test', 'http://touchroad.test', 'null', null]) {
      const res = await t.call('PATCH', API.ownerCar('mirage-2023'), { body: { paused: true }, cookie, origin })
      expect(await errorOf(res)).toMatchObject({ status: 403, code: 'BAD_ORIGIN' })
    }
    const crossSite = await t.call('POST', API.ownerPushTest, { cookie, headers: { 'sec-fetch-site': 'cross-site' } })
    expect(await errorOf(crossSite)).toMatchObject({ status: 403, code: 'BAD_ORIGIN' })
    await untouched(t)
    const same = await t.call('PATCH', API.ownerCar('mirage-2023'), {
      body: { paused: true },
      cookie,
      origin: ORIGIN,
      headers: { 'sec-fetch-site': 'same-origin' },
    })
    expect(same.status).toBe(200)
  })

  it('a GET with a foreign Origin or a cross-site fetch is 403; same-origin passes', async () => {
    const t = kit()
    const cookie = await t.signIn()
    expect((await t.call('GET', API.ownerRequests, { cookie, origin: 'https://elsewhere.test' })).status).toBe(403)
    expect((await t.call('GET', API.ownerRequests, { cookie, headers: { 'sec-fetch-site': 'same-site' } })).status).toBe(403)
    expect((await t.call('GET', API.ownerSession, { cookie, headers: { 'sec-fetch-site': 'cross-site' } })).status).toBe(403)
    expect((await t.call('GET', API.ownerRequests, { cookie, origin: ORIGIN })).status).toBe(200)
    expect((await t.call('GET', API.ownerRequests, { cookie, headers: { 'sec-fetch-site': 'same-origin' } })).status).toBe(200)
    expect((await t.call('GET', API.ownerRequests, { cookie, headers: { 'sec-fetch-site': 'none' } })).status).toBe(200)
  })
})

describe('owner settings', () => {
  it('a car patch overrides the defaults in state; bad values name the field; an unknown car is 404', async () => {
    const t = kit()
    const res = await t.owner('PATCH', API.ownerCar('mirage-2023'), { body: { basePrice: 3900, deposit: 150 } })
    expect(res.status).toBe(200)
    const { car } = await res.json()
    const before = (await kit().state()).cars['mirage-2023']
    expect(car).toEqual({ basePrice: 3900, floor: before.floor, deposit: 150, paused: false })
    const state = await t.state()
    expect(state.cars['mirage-2023']).toMatchObject({ basePrice: 3900, deposit: 150 })
    expect(state.cars['mustang-2021']).toEqual((await kit().state()).cars['mustang-2021'])

    expect(await errorOf(await t.owner('PATCH', API.ownerCar('mirage-2023'), { body: { deposit: 120 } }))).toMatchObject({
      status: 400,
      code: 'INVALID',
      field: 'deposit',
    })
    expect(await errorOf(await t.owner('PATCH', '/api/owner/cars/delorean-1985', { body: { paused: true } }))).toMatchObject({
      status: 404,
      code: 'UNKNOWN_CAR',
    })
    expect((await t.state()).cars['mirage-2023'].deposit).toBe(150)
  })

  it('days: taken, free, price and base, kept sorted, marks over 60 days old dropped', async () => {
    const t = kit()
    const days = (body: unknown) => t.owner('POST', API.ownerDays, { body })
    const marks = async (body: unknown) => (await days(body)).json()

    const car = 'mirage-2023'
    expect(await marks({ carId: car, dates: ['2026-12-22', '2026-12-20'], action: 'taken' })).toEqual({
      carId: car,
      taken: ['2026-12-20', '2026-12-22'],
      prices: {},
    })
    expect(await marks({ carId: car, dates: ['2026-12-26', '2026-12-25'], action: 'price', price: 9900 })).toEqual({
      carId: car,
      taken: ['2026-12-20', '2026-12-22'],
      prices: { '2026-12-25': 9900, '2026-12-26': 9900 },
    })
    expect(await marks({ carId: car, dates: ['2026-12-25'], action: 'base' })).toEqual({
      carId: car,
      taken: ['2026-12-20', '2026-12-22'],
      prices: { '2026-12-26': 9900 },
    })
    expect(await marks({ carId: car, dates: ['2026-12-20'], action: 'free' })).toEqual({
      carId: car,
      taken: ['2026-12-22'],
      prices: { '2026-12-26': 9900 },
    })

    const state = (await t.state()).cars[car]
    expect(state.taken).toEqual(['2026-12-22'])
    expect(state.prices).toEqual({ '2026-12-26': 9900 })
    expect((await t.state()).cars['mustang-2021'].taken).toEqual([])

    const old = await marks({ carId: car, dates: [addDays(TODAY, -61), addDays(TODAY, -60)], action: 'taken' })
    expect(old.taken).toEqual([addDays(TODAY, -60), '2026-12-22'])
    expect(await t.stores.fleet.getJSON(KEYS.days(car))).toEqual({ taken: old.taken, prices: old.prices })

    expect(await errorOf(await days({ carId: 'mirage-2023', dates: ['2026-12-20'], action: 'paint' }))).toMatchObject({
      status: 400,
      code: 'INVALID',
      field: 'action',
    })
    expect(await errorOf(await days({ carId: 'mirage-2023', dates: ['2026-12-20'], action: 'price' }))).toMatchObject({
      code: 'INVALID',
      field: 'price',
    })
    expect(await errorOf(await days({ carId: 'delorean-1985', dates: ['2026-12-20'], action: 'taken' }))).toMatchObject({
      code: 'INVALID',
      field: 'carId',
    })
  })

  it('rules are stored and served in state; invalid rules are refused with the field', async () => {
    const t = kit()
    const rules = { ...DEFAULT_RULES, gap: { pct: 40, maxDays: 5 } }
    const res = await t.owner('PUT', API.ownerRules, { body: rules })
    expect(res.status).toBe(200)
    expect(await res.json()).toEqual({ rules })
    expect((await t.state()).rules).toEqual(rules)

    const refused = await errorOf(await t.owner('PUT', API.ownerRules, { body: { ...rules, gap: { pct: 95, maxDays: 5 } } }))
    expect(refused).toMatchObject({ status: 400, code: 'INVALID', field: 'gap.pct' })
    expect((await t.state()).rules).toEqual(rules)
  })

  it('reviews: known ids hide and show; an unknown id is 404; hidden must be on or off', async () => {
    const t = kit()
    const [first, second] = REVIEWS
    await t.owner('PUT', API.ownerReview(second.id), { body: { hidden: true } })
    const res = await t.owner('PUT', API.ownerReview(first.id), { body: { hidden: true } })
    expect(await res.json()).toEqual({ hiddenReviews: [first.id, second.id] })
    expect((await t.state()).hiddenReviews).toEqual([first.id, second.id])

    await t.owner('PUT', API.ownerReview(first.id), { body: { hidden: false } })
    expect((await t.state()).hiddenReviews).toEqual([second.id])

    expect(await errorOf(await t.owner('PUT', API.ownerReview('made-up-1'), { body: { hidden: true } }))).toMatchObject({
      status: 404,
      code: 'NOT_FOUND',
    })
    expect(await errorOf(await t.owner('PUT', API.ownerReview(first.id), { body: { hidden: 'yes' } }))).toMatchObject({
      status: 400,
      code: 'INVALID',
      field: 'hidden',
    })
    expect((await t.state()).hiddenReviews).toEqual([second.id])
  })
})
