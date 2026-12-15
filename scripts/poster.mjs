#!/usr/bin/env node
/**
 * The poster: renders the road from the same scene the site shows (the beam at
 * rest, where the live scene starts) and writes the committed images that
 * RoadStage paints first. Owner: WORLD.
 *
 *   node scripts/poster.mjs                       starts its own dev server
 *   node scripts/poster.mjs http://host:p         uses a running dev server
 *   node scripts/poster.mjs [url] road-m road-p   only the frames named
 *
 * Writes src/world/poster/road-1600.{avif,webp}, road-800.{avif,webp} (16:10),
 * road-p-720.{avif,webp} (9:16, tablets held upright) and road-m-720.{avif,webp}
 * (9:16, phones: framed for the ROAD band, the horizon at the fraction in
 * frames.json, the beam where it rests in the band). The frames and their
 * horizons live in src/world/poster/frames.json, which RoadStage reads to place
 * the phone poster. Each frame is rendered at twice the size and downsampled,
 * so paint edges and stone glints are clean.
 */
import { readFileSync } from 'node:fs'
import { mkdir, stat } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { chromium } from 'playwright'
import sharp from 'sharp'

const ROOT = fileURLToPath(new URL('..', import.meta.url))
const OUT = fileURLToPath(new URL('../src/world/poster/', import.meta.url))
const FRAMES = Object.entries(JSON.parse(readFileSync(new URL('../src/world/poster/frames.json', import.meta.url), 'utf8'))).map(
  ([name, frame]) => ({ name, ...frame }),
)
const SUPERSAMPLE = 2
const AVIF = { quality: 50, effort: 7, chromaSubsampling: '4:2:0' }
const WEBP = { quality: 72, effort: 6 }

async function launch() {
  try {
    return await chromium.launch()
  } catch {
    return await chromium.launch({ executablePath: '/opt/pw-browsers/chromium' })
  }
}

async function devServer() {
  const { createServer } = await import('vite')
  const server = await createServer({ root: ROOT, logLevel: 'warn', server: { port: 5211, strictPort: false } })
  await server.listen()
  const url = server.resolvedUrls?.local?.[0]
  if (!url) throw new Error('the dev server did not report a URL')
  return { url: url.replace(/\/$/, ''), close: () => server.close() }
}

async function renderFrame(browser, base, frame) {
  const page = await browser.newPage({ viewport: { width: 640, height: 400 } })
  const problems = []
  page.on('pageerror', (e) => problems.push(e.message))
  page.on('console', (m) => {
    if (m.type() === 'error') problems.push(m.text())
  })
  const size = `${frame.width}x${frame.height}`
  const band = frame.band ? `&horizon=${frame.horizon}&beam=${frame.beam[0]},${frame.beam[1]},0.62` : ''
  await page.goto(`${base}/src/world/scene/poster.html?still=${size}&ss=${SUPERSAMPLE}${band}`)
  try {
    await page.waitForFunction(() => window.__still, null, { timeout: 240_000 })
  } catch (error) {
    throw new Error(`no still for ${size}: ${problems.join(' | ') || error.message}`)
  }
  const dataUrl = await page.evaluate(() => window.__still)
  await page.close()
  return Buffer.from(dataUrl.slice(dataUrl.indexOf(',') + 1), 'base64')
}

async function write(png, frame) {
  const written = []
  for (const width of frame.sizes) {
    const height = Math.round((width * frame.height) / frame.width)
    const base = sharp(png).resize(width, height, { kernel: 'lanczos3' })
    const stem = `${OUT}${frame.name}-${width}`
    await base.clone().avif(AVIF).toFile(`${stem}.avif`)
    await base.clone().webp(WEBP).toFile(`${stem}.webp`)
    for (const ext of ['avif', 'webp']) {
      const { size } = await stat(`${stem}.${ext}`)
      written.push(`${frame.name}-${width}.${ext} ${width}x${height} ${(size / 1024).toFixed(1)} KB`)
    }
  }
  return written
}

async function main() {
  await mkdir(OUT, { recursive: true })
  const given = process.argv.slice(2).find((a) => /^https?:/.test(a))
  const only = process.argv.slice(2).filter((a) => !/^https?:/.test(a))
  const frames = only.length ? FRAMES.filter((f) => only.includes(f.name)) : FRAMES
  if (!frames.length) throw new Error(`no frame named ${only.join(', ')}`)
  const server = given ? { url: given.replace(/\/$/, ''), close: async () => {} } : await devServer()
  const browser = await launch()
  try {
    for (const frame of frames) {
      const png = await renderFrame(browser, server.url, frame)
      for (const line of await write(png, frame)) console.log(line)
    }
  } finally {
    await browser.close()
    await server.close()
  }
}

main().catch((error) => {
  console.error(error)
  process.exit(1)
})
