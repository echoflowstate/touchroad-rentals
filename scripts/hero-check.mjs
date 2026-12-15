/**
 * The hero check: measures the home page hero on the built site at phone and
 * desktop sizes and asserts the rules of the phone road (docs: CLAUDE.md, Hero).
 *
 *   npm run build
 *   node scripts/hero-check.mjs            # check; exit code 1 on any failure
 *   node scripts/hero-check.mjs --record   # write the md+ baseline boxes (run on main)
 *   node scripts/hero-check.mjs --dir ../other-checkout   # serve and check another built checkout
 *
 * It serves dist/ with `vite preview` (no API: the bundle paints from its
 * defaults) and drives Chromium through Playwright. Phones are emulated as
 * mobile with touch: 390x664, 390x844 and 360x640. Then 768x1024 and 1440x900.
 *
 * Phones, motion on:
 *   - the ROAD band's height against its limits, and nothing over it: a grid of
 *     elementFromPoint hits inside the band finds no text, control or image;
 *   - the dates field ends above the tab bar (all phones); Show cars too (390 wide);
 *   - the horizon the scene is handed, and the one it frames, land in the band;
 *   - the headline sits on two lines, the price promise on one (390 wide).
 * Phones, reduced motion: the poster's horizon and the resting beam land in the band.
 * All sizes, motion on: from hero mount, the headline ends its entrance by 500 ms,
 *   the trip sign by 900 ms, the thumbnails by 1200 ms (from getAnimations timing,
 *   caught as each animation starts, never polled); every entrance starts hidden.
 * md and up: the boxes of the headline, trip sign and thumbnails equal the
 *   baseline recorded on main (scripts/hero-check.baseline.json).
 * Every size: no sideways scroll.
 */
import { spawn } from 'node:child_process'
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { chromium } from 'playwright'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..')
const args = process.argv.slice(2)
const flag = (name) => args.includes(name)
const option = (name, fallback) => {
  const at = args.indexOf(name)
  return at === -1 ? fallback : args[at + 1]
}
const DIR = resolve(option('--dir', ROOT))
const PORT = Number(option('--port', '4317'))
const RECORD = flag('--record')
const BASELINE = join(ROOT, 'scripts', 'hero-check.baseline.json')
const BASE = `http://127.0.0.1:${PORT}`

const PHONES = [
  { name: '390x664', width: 390, height: 664, road: [150, 310], showCarsAbove: true, carsAbove: false },
  { name: '390x844', width: 390, height: 844, road: [200, 310], showCarsAbove: true, carsAbove: true },
  { name: '360x640', width: 360, height: 640, road: [110, 310], showCarsAbove: false, carsAbove: false },
]
const WIDE = [
  { name: '768x1024', width: 768, height: 1024 },
  { name: '1440x900', width: 1440, height: 900 },
]
const LIMITS = { headline: 500, sign: 900, cars: 1200 }

const HERO = 'section[aria-labelledby="hero-title"]'

/* ---------- report ---------- */

let passed = 0
let failed = 0
const line = (label, value, ok) => {
  if (ok === undefined) {
    console.log(`  ${label.padEnd(26)} ${value}`)
    return
  }
  if (ok) passed += 1
  else failed += 1
  console.log(`  ${label.padEnd(26)} ${String(value).padEnd(58)} ${ok ? 'PASS' : 'FAIL'}`)
}
const px = (n) => `${Math.round(n)} px`

/* ---------- server and browser ---------- */

async function serve() {
  if (!existsSync(join(DIR, 'dist', 'index.html'))) {
    console.error(`No build in ${DIR}/dist. Run npm run build first.`)
    process.exit(2)
  }
  // vite itself (not through npx), so stopping it stops the server.
  const vite = join(ROOT, 'node_modules', 'vite', 'bin', 'vite.js')
  const child = spawn(process.execPath, [vite, 'preview', '--port', String(PORT), '--strictPort', '--host', '127.0.0.1'], {
    cwd: DIR,
    stdio: ['ignore', 'pipe', 'pipe'],
  })
  // A server already on the port would answer for a different build: refuse.
  try {
    await fetch(BASE)
    child.kill()
    console.error(`Something already answers on ${BASE}; stop it or pass --port.`)
    process.exit(2)
  } catch {
    // free, as it should be
  }
  let output = ''
  child.stdout.on('data', (d) => (output += d))
  child.stderr.on('data', (d) => (output += d))
  for (let i = 0; i < 100; i += 1) {
    try {
      const res = await fetch(BASE)
      if (res.ok) return child
    } catch {
      // not up yet
    }
    if (child.exitCode !== null) break
    await new Promise((r) => setTimeout(r, 150))
  }
  child.kill()
  console.error(`vite preview did not start:\n${output}`)
  process.exit(2)
}

async function launch() {
  try {
    return await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] })
  } catch {
    return await chromium.launch({
      executablePath: '/opt/pw-browsers/chromium',
      args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
    })
  }
}

/**
 * Runs in the page before any script: keeps every CSS animation in the hero,
 * caught the frame the hero is inserted (getAnimations) and again as each one
 * starts (animationstart). The objects are kept, so their timing can be read
 * after they end, even when the main thread was busy while they ran.
 */
function recordEntrances() {
  const kept = new Set()
  window.__heroAnimations = kept
  const grab = (root) => root?.getAnimations({ subtree: true }).forEach((a) => kept.add(a))
  const hero = () => document.querySelector('section[aria-labelledby="hero-title"]')
  let queued = false
  new MutationObserver(() => {
    if (queued || !hero()) return
    queued = true
    requestAnimationFrame(() => {
      queued = false
      grab(hero())
    })
  }).observe(document, { childList: true, subtree: true })
  document.addEventListener('animationstart', (e) => e.target instanceof Element && e.target.closest('section[aria-labelledby="hero-title"]') && grab(e.target), true)
}

/* ---------- measuring ---------- */

/** The hero's parts, measured in the page (final layout: entrances finished or cancelled). */
function measure() {
  const hero = document.querySelector('section[aria-labelledby="hero-title"]')
  const box = (el) => {
    if (!el) return null
    const r = el.getBoundingClientRect()
    return { x: r.x, y: r.y + window.scrollY, width: r.width, height: r.height, top: r.top, bottom: r.bottom }
  }
  const h1 = hero.querySelector('h1')
  const sign = hero.querySelector('.trip-sign')
  const cars = hero.querySelector('ul[aria-label^="Cars"]')
  const ps = [...hero.querySelectorAll('h1 ~ p')]
  const band = hero.querySelector('[data-hero-road]')
  const stage = hero.querySelector('[data-road-stage]') ?? hero.firstElementChild
  const poster = stage?.querySelector('img') ?? null
  const dates = hero.querySelector('button[aria-labelledby~="trip-dates-label"]')
  const showCars = [...hero.querySelectorAll('button')].find((b) => b.textContent.trim() === 'Show cars')
  const tabs = document.querySelector('nav[aria-label="Tabs"]')
  const tabsTop = tabs && getComputedStyle(tabs).display !== 'none' ? tabs.getBoundingClientRect().top : window.innerHeight

  // The road band: the marked band, or (before it existed) the gap between the words and the sign.
  let road
  if (band) {
    road = { from: 'band', ...box(band) }
  } else {
    const wordsBottom = Math.max(h1.getBoundingClientRect().bottom, ...ps.map((p) => p.getBoundingClientRect().bottom))
    const signTop = sign.getBoundingClientRect().top
    road = { from: 'gap', top: wordsBottom, bottom: signTop, height: signTop - wordsBottom, x: 0, width: window.innerWidth }
  }

  // Nothing over the road: elementFromPoint on a grid inside the band.
  const hits = []
  let points = 0
  if (road.height > 8) {
    const left = Math.max(2, road.x + 2)
    const right = Math.min(window.innerWidth - 2, road.x + road.width - 2)
    for (let y = road.top + 3; y <= road.bottom - 3; y += 12) {
      for (let x = left; x <= right; x += 16) {
        points += 1
        const el = document.elementFromPoint(x, y)
        if (!el) continue
        const control = el.closest('a, button, input, select, textarea, label, summary, [role="button"], [tabindex]:not([tabindex="-1"])')
        const image = el.closest('img, picture, svg, video, canvas')
        const text = [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim())
        if (control || image || text) {
          const tag = (control ?? image ?? el).tagName.toLowerCase()
          hits.push(`${tag}${control ? ' (control)' : image ? ' (image)' : ' (text)'} at ${Math.round(x)},${Math.round(y)}`)
        }
      }
    }
  }

  // Lines of the headline (word tops) and of the price promise (text rects).
  const tops = new Set([...h1.querySelectorAll('span')].map((s) => Math.round(s.getBoundingClientRect().top)))
  const promise = ps[0]
  const range = document.createRange()
  range.selectNodeContents(promise)
  const promiseLines = new Set([...range.getClientRects()].map((r) => Math.round(r.top))).size

  // The horizon: what the stage handed the scene, and what the scene framed.
  const stageBox = stage.getBoundingClientRect()
  const canvas = stage.querySelector('canvas')
  const handed = stage.dataset.horizon ? Number(stage.dataset.horizon) : null
  const framed = stage.dataset.sceneHorizon ? Number(stage.dataset.sceneHorizon) : null
  const smooth = (a, b, x) => {
    const t = Math.min(1, Math.max(0, (x - a) / (b - a)))
    return t * t * (3 - 2 * t)
  }
  // main's framing (framingFor before this pass): horizon 0.37 + 0.03 t of the canvas height.
  const mainHorizon = 0.37 + 0.03 * smooth(0.6, 1.6, stageBox.width / stageBox.height)

  // The poster's horizon on screen: object-fit cover, at its object-position.
  let posterHorizon = null
  if (poster && poster.naturalWidth) {
    const cs = getComputedStyle(poster)
    const pb = poster.getBoundingClientRect()
    const s = Math.max(pb.width / poster.naturalWidth, pb.height / poster.naturalHeight)
    const h = poster.naturalHeight * s
    const pos = cs.objectPosition.split(' ')[1] ?? '50%'
    const offset = pos.endsWith('%') ? (pb.height - h) * (parseFloat(pos) / 100) : parseFloat(pos)
    const frac = poster.dataset.horizon
      ? Number(poster.dataset.horizon)
      : 0.37 + 0.03 * smooth(0.6, 1.6, poster.naturalWidth / poster.naturalHeight)
    posterHorizon = { y: pb.top + offset + frac * h, frac, given: !!poster.dataset.horizon, src: poster.currentSrc.split('/').pop() }
  }

  const beamY = parseFloat(document.documentElement.style.getPropertyValue('--beam-y'))

  return {
    hero: box(hero),
    h1: box(h1),
    sign: box(sign),
    cars: box(cars),
    road,
    hits,
    points,
    headlineLines: tops.size,
    promiseLines,
    dates: box(dates),
    showCars: box(showCars),
    tabsTop,
    stage: { top: stageBox.top, height: stageBox.height, width: stageBox.width, canvas: !!canvas },
    handed,
    framed,
    mainHorizon,
    posterHorizon,
    beamY,
    sideways: document.documentElement.scrollWidth - window.innerWidth,
  }
}

async function open(browser, size, { reduced = false, mobile = false } = {}) {
  const context = await browser.newContext({
    viewport: { width: size.width, height: size.height },
    deviceScaleFactor: 1,
    isMobile: mobile,
    hasTouch: mobile,
    reducedMotion: reduced ? 'reduce' : 'no-preference',
  })
  const page = await context.newPage()
  await page.addInitScript(recordEntrances)
  await page.goto(`${BASE}/`, { waitUntil: 'load' })
  await page.waitForSelector(`${HERO} h1`)
  await page.evaluate(() => document.fonts.ready)
  return { context, page }
}

/** Waits for every hero entrance to finish (motion on), then a frame. */
async function settle(page) {
  await page.evaluate(async () => {
    const hero = document.querySelector('section[aria-labelledby="hero-title"]')
    const anims = hero.getAnimations({ subtree: true }).filter((a) => !String(a.animationName).startsWith('ignite'))
    await Promise.race([Promise.all(anims.map((a) => a.finished.catch(() => null))), new Promise((r) => setTimeout(r, 6000))])
    await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))
  })
}

/** Entrance ends, ms after hero mount (the hero's mark, or the first entrance's start before the mark existed). */
async function entrances(page) {
  await settle(page)
  return page.evaluate(() => {
    const list = [...(window.__heroAnimations ?? [])].map((anim) => {
      const el = anim.effect.target
      const timing = anim.effect.getComputedTiming()
      const first = anim.effect.getKeyframes()[0] ?? {}
      let part = 'other'
      if (el.closest('h1')) part = 'headline'
      else if (el.classList.contains('trip-sign')) part = 'sign'
      else if (el.closest('ul[aria-label^="Cars"]')) part = 'cars'
      else if (el.classList.contains('ignite')) part = 'ignite'
      return {
        part,
        name: anim.animationName,
        startTime: anim.startTime,
        delay: timing.delay,
        endTime: timing.endTime,
        fill: timing.fill,
        firstOpacity: first.opacity ?? null,
        firstOffset: first.offset ?? null,
      }
    })
    const mark = performance.getEntriesByName('hero:mount')[0]?.startTime ?? null
    const entries = list.filter((a) => a.startTime !== null && a.part !== 'ignite' && a.part !== 'other')
    const t0 = mark ?? Math.min(...entries.map((a) => a.startTime))
    const end = (part) => {
      const xs = entries.filter((a) => a.part === part)
      return xs.length ? Math.max(...xs.map((a) => a.startTime + a.endTime - t0)) : null
    }
    const flashes = entries.filter((a) => {
      const hiddenFirst = a.firstOffset === 0 && String(a.firstOpacity) === '0'
      const heldBack = a.delay <= 0 || a.fill === 'backwards' || a.fill === 'both'
      return !(hiddenFirst && heldBack)
    })
    return {
      mark: mark !== null,
      headline: end('headline'),
      sign: end('sign'),
      cars: end('cars'),
      count: entries.length,
      flashes: flashes.map((a) => `${a.part}:${a.name}`),
    }
  })
}

function timingLines(t) {
  const from = t.mark ? 'from hero:mount' : 'from first entrance (no mount mark)'
  line('entrances seen', `${t.count} (${from})`)
  for (const part of ['headline', 'sign', 'cars']) {
    const v = t[part]
    line(`${part} in place`, v === null ? 'no entrance found' : `${Math.round(v)} ms (<= ${LIMITS[part]} ms)`, v !== null && v <= LIMITS[part])
  }
  line('first keyframe hidden', t.flashes.length ? `shown early: ${t.flashes.join(', ')}` : 'every entrance starts hidden', !t.flashes.length)
}

/* ---------- the run ---------- */

const server = await serve()
const browser = await launch()
const baseline = existsSync(BASELINE) ? JSON.parse(readFileSync(BASELINE, 'utf8')) : null
const record = {}

try {
  for (const size of PHONES) {
    console.log(`\n${size.name} phone (mobile, touch)`)
    const { context, page } = await open(browser, size, { mobile: true })
    const t = await entrances(page)
    // The scene: wait for the live canvas (WebGL is lazy, after load and idle).
    const live = await page
      .waitForSelector(`${HERO} canvas`, { timeout: 20000 })
      .then(() => page.waitForFunction(() => document.querySelector('section[aria-labelledby="hero-title"] canvas')?.style.opacity === '1', null, { timeout: 30000 }))
      .then(() => true)
      .catch(() => false)
    const m = await page.evaluate(measure)
    const [lo, hi] = size.road
    const where = m.road.from === 'band' ? 'marked band' : 'no band: gap between words and sign'
    line('ROAD band', `${px(m.road.height)} at ${px(m.road.top)}-${px(m.road.bottom)} (${where}; ${lo}-${hi})`, m.road.height >= lo && m.road.height <= hi)
    line('ROAD clear', m.hits.length ? `${m.hits.length} hits, e.g. ${m.hits.slice(0, 2).join('; ')}` : `0 hits in ${m.points} points`, m.points > 0 && !m.hits.length)
    line('tab bar top', px(m.tabsTop))
    line('dates field bottom', `${px(m.dates.bottom)} (above ${px(m.tabsTop)})`, m.dates.bottom <= m.tabsTop)
    const showOk = m.showCars.bottom <= m.tabsTop
    line('Show cars bottom', `${px(m.showCars.bottom)}${size.showCarsAbove ? ` (above ${px(m.tabsTop)})` : ''}`, size.showCarsAbove ? showOk : undefined)
    line('trip sign', `${px(m.sign.top)}-${px(m.sign.bottom)}, ${px(m.sign.height)} tall`)
    const carsLabel = `${px(m.cars.top)}-${px(m.cars.bottom)}${m.cars.bottom <= m.tabsTop ? ' (on the first screen)' : ' (below the fold)'}`
    line('thumbnails', carsLabel, size.carsAbove ? m.cars.bottom <= m.tabsTop : undefined)
    const handed = m.handed ?? m.mainHorizon
    const handedY = m.stage.top + handed * m.stage.height
    const inBand = (y) => y > m.road.top && y < m.road.bottom
    const at = (y) => (m.road.height > 0 ? ` (${Math.round(((y - m.road.top) / m.road.height) * 100)}% down ROAD)` : '')
    line(
      'horizon handed to scene',
      `${handed.toFixed(3)} of stage = ${px(handedY)}${at(handedY)}${m.handed === null ? ' [not exposed: main framing]' : ''}`,
      inBand(handedY),
    )
    if (live) {
      const framed = m.framed ?? m.mainHorizon
      const framedY = m.stage.top + framed * m.stage.height
      line('horizon the scene framed', `${framed.toFixed(3)} = ${px(framedY)}${m.framed === null ? ' [not exposed: main framing]' : ''}`, inBand(framedY))
    } else {
      line('live scene', 'did not start (no WebGL here?)', false)
    }
    line('headline lines', `${m.headlineLines} (2)`, m.headlineLines === 2)
    if (size.width === 390) line('price promise lines', `${m.promiseLines} (1)`, m.promiseLines === 1)
    line('sideways scroll', `${m.sideways} px`, m.sideways <= 0)
    timingLines(t)
    await context.close()

    const still = await open(browser, size, { mobile: true, reduced: true })
    const r = await still.page.evaluate(measure)
    if (r.posterHorizon) {
      const ph = r.posterHorizon
      line(
        'reduced: poster horizon',
        `${px(ph.y)}${at(ph.y)} in ${ph.src}${ph.given ? '' : ' [no data-horizon: main framing]'}`,
        ph.y > r.road.top && ph.y < r.road.bottom,
      )
    } else {
      line('reduced: poster horizon', 'no poster image', false)
    }
    line('reduced: beam rests', `${px(r.beamY)}${at(r.beamY)}`, r.beamY > r.road.top && r.beamY < r.road.bottom)
    line('reduced: no canvas', r.stage.canvas ? 'a canvas mounted' : 'poster only', !r.stage.canvas)
    await still.context.close()
  }

  for (const size of WIDE) {
    console.log(`\n${size.name}`)
    const { context, page } = await open(browser, size)
    const t = await entrances(page)
    const m = await page.evaluate(measure)
    const boxes = { h1: m.h1, sign: m.sign, cars: m.cars }
    for (const key of Object.keys(boxes)) {
      const b = boxes[key]
      boxes[key] = { x: Math.round(b.x * 10) / 10, y: Math.round(b.y * 10) / 10, width: Math.round(b.width * 10) / 10, height: Math.round(b.height * 10) / 10 }
    }
    record[size.name] = boxes
    for (const [key, b] of Object.entries(boxes)) {
      const text = `${b.x},${b.y} ${b.width}x${b.height}`
      if (RECORD || !baseline) {
        line(`${key} box`, text)
        continue
      }
      const want = baseline[size.name]?.[key]
      const same = want && ['x', 'y', 'width', 'height'].every((k) => Math.abs(want[k] - b[k]) <= 0.5)
      line(`${key} box`, same ? `${text} (= main)` : `${text} (main ${want ? `${want.x},${want.y} ${want.width}x${want.height}` : 'not recorded'})`, !!same)
    }
    line('sideways scroll', `${m.sideways} px`, m.sideways <= 0)
    timingLines(t)
    await context.close()
  }
} finally {
  await browser.close()
  server.kill()
}

if (RECORD) {
  writeFileSync(BASELINE, `${JSON.stringify(record, null, 2)}\n`)
  console.log(`\nRecorded the md+ boxes in ${BASELINE}`)
}
console.log(`\nhero-check: ${passed} passed, ${failed} failed`)
process.exit(failed ? 1 : 0)
