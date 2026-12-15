/**
 * Proof stills into proof/<width>/ at 390 and 1440 wide, and the phone hero
 * on a short phone screen (proof/390/29-hero-664) and a small phone (proof/360).
 *
 * Needs the whole site running locally, functions and Blobs included:
 *   OWNER_PASSCODE=choose-one netlify dev --offline
 * then, with the same passcode:
 *   OWNER_PASSCODE=choose-one node scripts/shots.mjs
 *
 * It sets up its own test data through the owner API of the LOCAL site only
 * (it refuses any other host): it deletes every request in the local store,
 * clears the owner's marks and day prices, then marks a few days taken, sets a
 * lower day price, and sends four requests through the real request sheet as
 * "Test Renter" with a 555 number and an example.com address. No real
 * customer details ever appear in a still.
 *
 * Optional: BASE (default http://localhost:8888), CHROMIUM_PATH (a Chrome
 * binary when the installed Playwright has no browser of its own), PROOF_OUT
 * (write somewhere else than proof/, e.g. to copy back only some stills; the
 * folder is emptied first).
 */
import { mkdirSync, rmSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { chromium } from 'playwright'
import sharp from 'sharp'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..')
const OUT = process.env.PROOF_OUT ? join(process.env.PROOF_OUT) : join(ROOT, 'proof')
const BASE = process.env.BASE ?? 'http://localhost:8888'
const PASSCODE = process.env.OWNER_PASSCODE
const WIDTHS = [390, 1440]
const HEIGHT = { 390: 844, 1440: 900 }

const host = new URL(BASE).hostname
if (!['localhost', '127.0.0.1'].includes(host)) {
  console.error(`shots.mjs only runs against a local site (got ${host}).`)
  process.exit(1)
}
if (!PASSCODE) {
  console.error('Set OWNER_PASSCODE to the passcode the local site was started with.')
  process.exit(1)
}

const TEST = { name: 'Test Renter', mobile: '2025550134', email: 'test.renter@example.com' }

/* ---------- dates ---------- */

const toDate = (iso) => new Date(`${iso}T00:00:00Z`)
const iso = (d) => d.toISOString().slice(0, 10)
const add = (day, n) => iso(new Date(toDate(day).getTime() + n * 86400000))
const range = (a, b) => {
  const out = []
  for (let d = a; d <= b; d = add(d, 1)) out.push(d)
  return out
}
/** The start of a calendar cell's accessible name, e.g. "Sunday, December 20". */
const cellName = (day) =>
  toDate(day).toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric', timeZone: 'UTC' })
const cell = (scope, day) => scope.getByRole('gridcell', { name: new RegExp(`^${cellName(day)}(,|$)`) }).first()

/* ---------- output ---------- */

let count = 0
async function save(buffer, width, name) {
  const file = join(OUT, String(width), `${name}.png`)
  mkdirSync(dirname(file), { recursive: true })
  await sharp(buffer).png({ palette: true, quality: 90, effort: 8 }).toFile(file)
  count++
  console.log(`  ${width}/${name}.png`)
}
async function shot(page, width, name, opts = {}) {
  await page.waitForTimeout(opts.settle ?? 450)
  if (!opts.full) {
    await save(await page.screenshot({ animations: 'disabled' }), width, name)
    return
  }
  // A whole page: stretch the window to the page instead of stitching, so the
  // fixed tab bar sits at the bottom and fixed backgrounds paint as they do live.
  const before = page.viewportSize()
  const height = await page.evaluate(() => document.documentElement.scrollHeight)
  await page.setViewportSize({ width: before.width, height: Math.min(height, 12000) })
  await page.waitForTimeout(400)
  await save(await page.screenshot({ animations: 'disabled' }), width, name)
  await page.setViewportSize(before)
}
/**
 * A close-up of one element. Fixed and sticky bars that are not part of it
 * (the tab bar, the phone request bar) are hidden for the shot, so a tall
 * element is not crossed by them.
 */
async function shotOf(locator, width, name) {
  await locator.scrollIntoViewIfNeeded()
  const handle = await locator.elementHandle()
  await locator.page().evaluate((target) => {
    for (const el of document.querySelectorAll('body *')) {
      const pos = getComputedStyle(el).position
      if ((pos === 'fixed' || pos === 'sticky') && !el.contains(target) && !target.contains(el)) {
        el.setAttribute('data-shot-hidden', el.style.visibility)
        el.style.visibility = 'hidden'
      }
    }
  }, handle)
  await locator.page().waitForTimeout(450)
  await save(await locator.screenshot({ animations: 'disabled' }), width, name)
  await locator.page().evaluate(() => {
    for (const el of document.querySelectorAll('[data-shot-hidden]')) {
      el.style.visibility = el.getAttribute('data-shot-hidden')
      el.removeAttribute('data-shot-hidden')
    }
  })
}

/* ---------- the owner API, from inside an owner page (same Origin) ---------- */

async function ownerCall(page, method, path, body) {
  return page.evaluate(
    async ({ method, path, body }) => {
      const res = await fetch(path, {
        method,
        headers: body ? { 'content-type': 'application/json' } : {},
        body: body ? JSON.stringify(body) : undefined,
        credentials: 'same-origin',
      })
      const text = await res.text()
      if (!res.ok) throw new Error(`${method} ${path}: ${res.status} ${text}`)
      return text ? JSON.parse(text) : null
    },
    { method, path, body },
  )
}

/* ---------- the renter's path ---------- */

/** Clicks a day in the car page calendar, paging forward on desktop until it shows. */
async function clickDay(cal, day) {
  for (let i = 0; i < 13 && !(await cell(cal, day).isVisible()); i++) {
    await cal.getByRole('button', { name: 'Next month' }).click()
  }
  await cell(cal, day).click()
}

async function pickOnCarPage(page, carId, start, end) {
  await page.evaluate((key) => sessionStorage.removeItem(key), 'tr.trip.v1')
  await page.goto(`${BASE}/car/${carId}`, { waitUntil: 'networkidle' })
  const cal = page.getByRole('region', { name: 'Pick your dates' })
  await clickDay(cal, start)
  await clickDay(cal, end)
}

async function openRequest(page) {
  await page.getByRole('button', { name: 'Request these dates' }).filter({ visible: true }).first().click()
  return page.getByRole('dialog').first()
}

/** Steps through the request sheet. Shoots each step when width is given. */
async function sendRequest(page, { width, spot, addOn, payRest = 'Zelle', expectSent = true } = {}) {
  const sheet = await openRequest(page)
  if (spot) await sheet.getByText(spot, { exact: false }).first().click()
  if (addOn) await sheet.getByText(addOn, { exact: false }).first().click()
  if (width) await shot(page, width, '10-request-trip')
  await sheet.getByRole('button', { name: 'Next' }).click()
  await sheet.getByRole('textbox', { name: 'Name' }).fill(TEST.name)
  await sheet.getByRole('textbox', { name: 'Mobile' }).fill(TEST.mobile)
  await sheet.getByRole('textbox', { name: 'Email' }).fill(TEST.email)
  await sheet.getByText(payRest, { exact: true }).click()
  if (width) await shot(page, width, '11-request-you')
  await sheet.getByRole('button', { name: 'Next' }).click()
  if (width) await shot(page, width, '12-request-send')
  await sheet.getByRole('button', { name: 'Send request' }).click()
  if (!expectSent) {
    await sheet.getByText('Your request was not sent.').waitFor()
    return null
  }
  await sheet.getByText(/^Request sent/).waitFor()
  const ref = (await sheet.innerText()).match(/TR-[0-9A-Z]{5}/)?.[0]
  if (width) await shot(page, width, '13-request-sent')
  await sheet.getByRole('button', { name: 'Done' }).click()
  return ref
}

/* ---------- run ---------- */

const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined })
const errors = []
const watch = (page, label) => {
  page.on('pageerror', (e) => errors.push(`${label}: ${e.message}`))
  page.on('console', (m) => {
    if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) errors.push(`${label}: ${m.text()}`)
  })
}

try {
  rmSync(OUT, { recursive: true, force: true })
  // This run sends four requests; the public write limit is six per ten
  // minutes per connection. Clear the LOCAL counter so reruns are not refused.
  rmSync(join(ROOT, '.netlify/blobs-serve/entries/unlinked/site:tr-dev-private/rate/write'), { recursive: true, force: true })

  /* Owner: sign in, wipe the local store's requests and marks, set the scene. */
  const ownerCtx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 })
  const owner = await ownerCtx.newPage()
  watch(owner, 'owner')
  await owner.goto(`${BASE}/owner`, { waitUntil: 'networkidle' })
  await ownerCall(owner, 'POST', '/api/owner/login', { passcode: PASSCODE })
  const state = await ownerCall(owner, 'GET', '/api/state')
  const T = state.today
  const { requests } = await ownerCall(owner, 'GET', '/api/owner/requests')
  for (const r of requests) await ownerCall(owner, 'DELETE', `/api/owner/requests/${encodeURIComponent(r.id)}`)
  const all = range(T, add(T, 365))
  for (const carId of Object.keys(state.cars)) {
    await ownerCall(owner, 'POST', '/api/owner/days', { carId, dates: all, action: 'free' })
    await ownerCall(owner, 'POST', '/api/owner/days', { carId, dates: all, action: 'base' })
    if (state.cars[carId].paused) await ownerCall(owner, 'PATCH', `/api/owner/cars/${carId}`, { paused: false })
  }

  // Mirage: taken on both sides of a short free run (a gap deal), and three
  // days at a lower price. Days in the same month as the trip where possible.
  const GAP_A = add(T, 18)
  const GAP_B = add(T, 23)
  await ownerCall(owner, 'POST', '/api/owner/days', { carId: 'mirage-2023', dates: [GAP_A, GAP_B], action: 'taken' })
  await ownerCall(owner, 'POST', '/api/owner/days', {
    carId: 'mirage-2023',
    dates: range(add(T, 26), add(T, 28)),
    action: 'price',
    price: Math.round((state.cars['mirage-2023'].basePrice * 0.78) / 100) * 100, // whole dollars
  })
  await ownerCall(owner, 'POST', '/api/owner/days', { carId: 'explorer-2025', dates: range(add(T, 3), add(T, 5)), action: 'taken' })
  const GAP_TRIP = [add(GAP_A, 1), add(GAP_B, -1)] // inside the gap, both ends free

  /* Renter: one device for every width, so Trips shows every request. */
  const renterCtx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 })
  const page = await renterCtx.newPage()
  watch(page, 'renter')
  const refs = {}

  for (const width of WIDTHS) {
    await page.setViewportSize({ width, height: HEIGHT[width] })
    await page.evaluate(() => sessionStorage.clear()).catch(() => {})
    console.log(`renter ${width}`)

    // Home: the road with the beam in two places.
    await page.goto(`${BASE}/`, { waitUntil: 'networkidle' })
    await page.waitForTimeout(2200)
    await page.mouse.move(width * 0.2, HEIGHT[width] * 0.3, { steps: 12 })
    await shot(page, width, '01-hero-beam-left', { settle: 900 })
    await page.mouse.move(width * 0.82, HEIGHT[width] * 0.55, { steps: 12 })
    await shot(page, width, '02-hero-beam-right', { settle: 900 })

    // The fleet without dates.
    await page.locator('#cars').scrollIntoViewIfNeeded()
    await page.locator('#cars').evaluate((el) => el.scrollIntoView({ block: 'start' }))
    await shot(page, width, '03-fleet-no-dates')

    // Pick the gap dates in the hero picker; the fleet shows totals and the deal.
    await page.evaluate(() => window.scrollTo(0, 0))
    await page.getByRole('button', { name: /Add your dates/ }).first().click()
    const picker = page.getByRole('dialog', { name: 'Pick your dates' })
    await cell(picker, GAP_TRIP[0]).click()
    await cell(picker, GAP_TRIP[1]).hover()
    if (width >= 768) await shot(page, width, '04-dates-picker')
    await cell(picker, GAP_TRIP[1]).click()
    // On a phone the sheet stays open with Done; on desktop the popover closes itself.
    if (width < 768) {
      await shot(page, width, '04-dates-picker')
      await picker.getByRole('button', { name: 'Done' }).click()
    }
    await page.locator('#cars').evaluate((el) => el.scrollIntoView({ block: 'start' }))
    await shot(page, width, '05-fleet-with-dates')
    const dealCard = page.getByRole('list', { name: 'Cars', exact: true }).getByRole('listitem').filter({ hasText: 'Mirage' }).first()
    await shotOf(dealCard, width, '06-deal-card')

    // The car page, its price calendar and the price box with the discount.
    await page.goto(`${BASE}/car/mirage-2023`, { waitUntil: 'networkidle' })
    await shot(page, width, '07-car-page', { settle: 900 })
    const calendar = page.getByRole('region', { name: 'Pick your dates' })
    const monthName = toDate(GAP_TRIP[0]).toLocaleDateString('en-US', { month: 'long', year: 'numeric', timeZone: 'UTC' })
    // A phone lists every month; desktop shows two, starting at the trip's month.
    const month = width < 768 ? calendar.getByRole('region', { name: monthName }) : calendar
    await shotOf(month, width, '08-price-calendar-taken-and-deals')
    const box = page.getByTestId('price-box')
    await shotOf(box, width, '09-price-box-discount')

    // The three request steps and the sent screen.
    if (width === 390) {
      refs.requested = await sendRequest(page, { width, spot: 'Palm Street', addOn: 'Igloo 12-qt cooler' })
    } else {
      await pickOnCarPage(page, 'gladiator-2023', add(T, 9), add(T, 12))
      refs.confirmed = await sendRequest(page, { width, payRest: 'Venmo' })
    }

    // A send that fails never shows "sent".
    await page.route('**/api/requests', (route) => route.abort('internetdisconnected'))
    await pickOnCarPage(page, 'mustang-2021', add(T, 40), add(T, 43))
    await sendRequest(page, { expectSent: false })
    await shot(page, width, '14-request-failed')
    await page.unroute('**/api/requests')
    await page.keyboard.press('Escape')
  }

  // Two more requests to show every status in Trips.
  await page.setViewportSize({ width: 390, height: 844 })
  await pickOnCarPage(page, 'explorer-2025', add(T, 30), add(T, 34))
  refs.paid = await sendRequest(page, { payRest: 'PayPal' })
  await pickOnCarPage(page, 'mustang-2021', add(T, 50), add(T, 52))
  refs.declined = await sendRequest(page, { payRest: 'Apple Pay' })

  const { requests: sent } = await ownerCall(owner, 'GET', '/api/owner/requests')
  const idOf = (ref) => sent.find((r) => r.ref === ref).id
  await ownerCall(owner, 'POST', `/api/owner/requests/${idOf(refs.confirmed)}/confirm`)
  await ownerCall(owner, 'POST', `/api/owner/requests/${idOf(refs.paid)}/confirm`)
  await ownerCall(owner, 'POST', `/api/owner/requests/${idOf(refs.paid)}/paid`)
  await ownerCall(owner, 'POST', `/api/owner/requests/${idOf(refs.declined)}/decline`)

  for (const width of WIDTHS) {
    await page.setViewportSize({ width, height: HEIGHT[width] })
    console.log(`pages ${width}`)
    await page.goto(`${BASE}/trips`, { waitUntil: 'networkidle' })
    await page.getByText('Paid', { exact: false }).first().waitFor()
    await shot(page, width, '15-trips-every-status', { full: true, settle: 900 })
    await page.goto(`${BASE}/how-it-works`, { waitUntil: 'networkidle' })
    await shot(page, width, '16-how-it-works', { full: true })
    await page.goto(`${BASE}/contact`, { waitUntil: 'networkidle' })
    await shot(page, width, '17-contact', { full: true })
    await page.goto(`${BASE}/`, { waitUntil: 'networkidle' })
    const exits = page.getByRole('region').filter({ hasText: 'Niceville' }).first()
    await shotOf(exits, width, '18-exit-signs')
    await shotOf(page.getByRole('banner'), width, '19-header')
    await shotOf(page.getByRole('contentinfo'), width, '20-footer')
  }

  /* Every owner screen. */
  for (const width of WIDTHS) {
    await owner.setViewportSize({ width, height: HEIGHT[width] })
    console.log(`owner ${width}`)
    const fresh = await browser.newContext({ viewport: { width, height: HEIGHT[width] }, deviceScaleFactor: 2 })
    const signIn = await fresh.newPage()
    await signIn.goto(`${BASE}/owner`, { waitUntil: 'networkidle' })
    await shot(signIn, width, '21-owner-sign-in')
    await fresh.close()
    const screens = [
      ['', '22-owner-requests'],
      ['/calendar', '23-owner-calendar'],
      ['/cars', '24-owner-cars'],
      ['/rules', '25-owner-rules'],
      ['/reviews', '26-owner-reviews'],
      ['/alerts', '27-owner-alerts'],
    ]
    for (const [path, name] of screens) {
      await owner.goto(`${BASE}/owner${path}`, { waitUntil: 'networkidle' })
      await shot(owner, width, name, { settle: 700, full: name === '22-owner-requests' })
    }
  }

  /* Home with reduced motion. */
  for (const width of WIDTHS) {
    const calm = await browser.newContext({
      viewport: { width, height: HEIGHT[width] },
      deviceScaleFactor: 2,
      reducedMotion: 'reduce',
    })
    const p = await calm.newPage()
    watch(p, 'reduced')
    await p.goto(`${BASE}/`, { waitUntil: 'networkidle' })
    await shot(p, width, '28-home-reduced-motion', { settle: 1500 })
    await calm.close()
  }

  /* The phone hero (the windshield) on a short screen and on a small phone, as phones are: touch, mobile. */
  for (const [width, height, folder, name] of [
    [390, 664, 390, '29-hero-664'],
    [360, 640, 360, '01-hero'],
  ]) {
    const phone = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: 2, isMobile: true, hasTouch: true })
    const p = await phone.newPage()
    watch(p, `hero ${width}x${height}`)
    await p.goto(`${BASE}/`, { waitUntil: 'networkidle' })
    await p.waitForTimeout(3500)
    await shot(p, folder, name, { settle: 900 })
    await phone.close()
  }

  console.log(`${count} stills in ${OUT}`)
  if (errors.length) {
    console.log('Console errors:')
    for (const e of errors) console.log(`  ${e}`)
  }
} finally {
  await browser.close()
}
