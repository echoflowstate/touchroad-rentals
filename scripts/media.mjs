/**
 * The photo pipeline. Owner: SHOP.
 *
 *   node scripts/media.mjs                  write the photos and src/media/manifest.ts
 *   node scripts/media.mjs --sheet <dir>    also write contact sheets (one per car) into <dir>
 *
 * Reads the originals in src/assets/cars/<id>/ (AVIF inside a .jpg name: sharp reads them by
 * content) and never changes them. Crop and resize only: no grading, no sharpening, no
 * upscaling, metadata stripped. Writes AVIF and WebP into
 * public/media/cars/<id>/<photo>-<kind>-<w>.<hash8>.<ext> (content hash in the name, so
 * /media/* can be served as immutable), removes files from earlier runs that are no longer
 * written, and generates a typed src/media/manifest.ts in photoOrder order (lead first).
 *
 * Kinds:
 *   card   5:3, the whole car in frame, at 400 / 640 / 960 (never wider than the crop)
 *   full   the largest clean crop, at 720 and the crop's own width
 *   thumb  5:3, at 160 / 320
 */
import { createHash } from 'node:crypto'
import { mkdirSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import sharp from 'sharp'

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const SRC = join(ROOT, 'src/assets/cars')
const OUT = join(ROOT, 'public/media/cars')
const MANIFEST = join(ROOT, 'src/media/manifest.ts')
const URL_BASE = '/media/cars'

const AVIF = { quality: 50, effort: 6 }
const WEBP = { quality: 72, effort: 6 }
const WIDTHS = { card: [400, 640, 960], full: [720, Infinity], thumb: [160, 320] }
/** The `src` fallback of each set: this width, or the nearest below it. */
const FALLBACK = { card: 640, full: Infinity, thumb: 320 }

/**
 * What each photo shows, and where it must be cropped. A crop is { left, top, width, height }
 * in original pixels. Without a crop, `card` is the largest centred 5:3 region and `full` is the
 * whole frame. Every crop below removes something that must not be shown.
 */
const PHOTOS = {
  'explorer-2024': {
    '2c': { view: 'front three-quarter view' },
    // A house number sits near x 185, y 62: everything above y 82 goes.
    '3c': {
      view: 'side view',
      card: { left: 68, top: 82, width: 1105, height: 663 },
      full: { left: 0, top: 82, width: 1242, height: 663 },
    },
  },
  'explorer-2025': {
    '4d': { view: 'front three-quarter view' },
    '8d': { view: 'front three-quarter view, driver side' },
    '3d': { view: 'side view' },
    '1d': { view: 'front view' },
    '5d': { view: 'front seats' },
    '6d': { view: 'second-row seats' },
    '7d': { view: 'instrument display' },
    // A readable rear plate starts near x 1028: everything right of x 1010 goes.
    '2d': {
      view: 'rear three-quarter view',
      card: { left: 0, top: 21, width: 1010, height: 606 },
      full: { left: 0, top: 0, width: 1010, height: 648 },
    },
  },
  'mustang-2021': {
    '3g': { view: 'front three-quarter view' },
    '1g': { view: 'front three-quarter view, from above' },
    '2g': { view: 'front view' },
    '4g': { view: 'dashboard and steering wheel' },
  },
  'mirage-2023': {
    '2f': { view: 'side view' },
    '1f': { view: 'front three-quarter view, from above' },
  },
  'gladiator-2023': {
    '1e': { view: 'front view' },
    '6e': { view: 'rear three-quarter view' },
    // A person's reflection shows in the door glass at the far left: everything left of x 232 goes.
    '2e': {
      view: 'front seat and dashboard through the open door',
      card: { left: 232, top: 60, width: 1010, height: 606 },
      full: { left: 232, top: 60, width: 1010, height: 606 },
    },
    '3e': { view: 'dashboard' },
    '4e': { view: 'rear seats' },
    '5e': { view: 'rear bench seat' },
    // Cropped above the bumper (no plate, no dealer plate frame) and right of a street number
    // on a sign at the far left (x < 170).
    '7e': {
      view: 'rear view',
      card: { left: 288, top: 2, width: 910, height: 546 },
      full: { left: 180, top: 0, width: 1062, height: 548 },
    },
  },
}

/** Originals the fleet does not show, and why. Reported, never written. */
const LEFT_OUT = {
  'explorer-2024/1c': 'only 480 px wide',
  'mirage-2023/3f': 'a readable plate and a phone number',
}

function largest53(width, height) {
  const w = Math.min(width, Math.floor((height * 5) / 3))
  const h = Math.round((w * 3) / 5)
  return { left: Math.floor((width - w) / 2), top: Math.floor((height - h) / 2), width: w, height: h }
}

function hash8(buffer) {
  return createHash('sha256').update(buffer).digest('hex').slice(0, 8)
}

function widthsFor(kind, cropWidth) {
  const out = []
  for (const w of WIDTHS[kind]) {
    const real = Math.min(w, cropWidth)
    if (out.indexOf(real) === -1) out.push(real)
  }
  return out
}

async function encode(input, crop, width, aspect) {
  const height = Math.round(width / aspect)
  const base = sharp(input).extract(crop).resize(width, height, { fit: 'fill', withoutEnlargement: true })
  const [avif, webp] = await Promise.all([base.clone().avif(AVIF).toBuffer(), base.clone().webp(WEBP).toBuffer()])
  return { width, height, avif, webp }
}

async function buildSet({ carId, photoId, kind, input, crop, written, sizes }) {
  const aspect = kind === 'full' ? crop.width / crop.height : 5 / 3
  const variants = []
  for (const w of widthsFor(kind, crop.width)) {
    const v = await encode(input, crop, w, aspect)
    const names = {}
    for (const ext of ['avif', 'webp']) {
      const name = `${photoId}-${kind}-${v.width}.${hash8(v[ext])}.${ext}`
      writeFileSync(join(OUT, carId, name), v[ext])
      written.add(join(carId, name))
      names[ext] = `${URL_BASE}/${carId}/${name}`
      sizes.push({ kind, ext, width: v.width, bytes: v[ext].length, file: `${carId}/${name}` })
    }
    variants.push({ ...v, names })
  }
  const top = variants[variants.length - 1]
  const fallback = [...variants].reverse().find((v) => v.width <= FALLBACK[kind]) ?? variants[0]
  return {
    avif: variants.map((v) => `${v.names.avif} ${v.width}w`).join(', '),
    webp: variants.map((v) => `${v.names.webp} ${v.width}w`).join(', '),
    src: fallback.names.webp,
    width: top.width,
    height: top.height,
  }
}

async function tone(input, crop) {
  const { data } = await sharp(input).extract(crop).resize(1, 1, { fit: 'fill' }).removeAlpha().raw().toBuffer({ resolveWithObject: true })
  return `#${[...data.subarray(0, 3)].map((n) => n.toString(16).padStart(2, '0')).join('')}`
}

function setLiteral(set, indent) {
  const pad = ' '.repeat(indent)
  return [
    '{',
    `${pad}  avif: '${set.avif}',`,
    `${pad}  webp: '${set.webp}',`,
    `${pad}  src: '${set.src}',`,
    `${pad}  width: ${set.width},`,
    `${pad}  height: ${set.height},`,
    `${pad}}`,
  ].join('\n')
}

function manifestSource(media) {
  const lines = [
    '/**',
    ' * Generated by scripts/media.mjs (SHOP). Do not edit by hand: run `node scripts/media.mjs`.',
    ' * Every car, its photos in photoOrder order (lead first), every crop checked by eye.',
    ' */',
    "import type { CarMedia } from './types'",
    '',
    'export const CAR_MEDIA: CarMedia = {',
  ]
  for (const [carId, photos] of Object.entries(media)) {
    lines.push(`  '${carId}': [`)
    for (const p of photos) {
      lines.push('    {')
      lines.push(`      id: '${p.id}',`)
      lines.push(`      carId: '${carId}',`)
      lines.push(`      alt: '${p.alt.replace(/'/g, "\\'")}',`)
      lines.push(`      tone: '${p.tone}',`)
      lines.push(`      card: ${setLiteral(p.card, 6)},`)
      lines.push(`      full: ${setLiteral(p.full, 6)},`)
      lines.push(`      thumb: ${setLiteral(p.thumb, 6)},`)
      lines.push('    },')
    }
    lines.push('  ],')
  }
  lines.push('}', '')
  return lines.join('\n')
}

async function contactSheets(dir, media) {
  mkdirSync(dir, { recursive: true })
  for (const [carId, photos] of Object.entries(media)) {
    const tiles = []
    const W = 640
    let y = 0
    for (const p of photos) {
      const cardFile = join(ROOT, 'public', p.card.src)
      const fullFile = join(ROOT, 'public', p.full.src)
      const card = await sharp(cardFile).resize(W).png().toBuffer()
      const cardMeta = await sharp(card).metadata()
      const full = await sharp(fullFile).resize(W).png().toBuffer()
      const fullMeta = await sharp(full).metadata()
      tiles.push({ input: card, left: 0, top: y }, { input: full, left: W + 16, top: y })
      y += Math.max(cardMeta.height, fullMeta.height) + 16
    }
    await sharp({ create: { width: W * 2 + 16, height: y, channels: 3, background: '#000000' } })
      .composite(tiles)
      .png()
      .toFile(join(dir, `sheet-${carId}.png`))
  }
}

async function main() {
  const { FLEET } = await import('../src/data/fleet.ts')
  const sheetAt = process.argv.indexOf('--sheet')
  const sheetDir = sheetAt === -1 ? null : process.argv[sheetAt + 1]

  const written = new Set()
  const sizes = []
  const media = {}

  for (const car of FLEET) {
    const table = PHOTOS[car.id]
    if (!table) throw new Error(`No photo table for ${car.id}`)
    const listed = Object.keys(table)
    if (listed.join() !== car.photoOrder.join()) {
      throw new Error(`${car.id}: photoOrder ${car.photoOrder.join()} does not match the crop table ${listed.join()}`)
    }
    mkdirSync(join(OUT, car.id), { recursive: true })
    media[car.id] = []
    for (const photoId of car.photoOrder) {
      const spec = table[photoId]
      const input = join(SRC, car.id, `${photoId}.jpg`)
      const meta = await sharp(input).metadata()
      const card = spec.card ?? largest53(meta.width, meta.height)
      const full = spec.full ?? { left: 0, top: 0, width: meta.width, height: meta.height }
      const ctx = { carId: car.id, photoId, input, written, sizes }
      media[car.id].push({
        id: photoId,
        alt: `${car.title}, ${spec.view}`,
        tone: await tone(input, card),
        card: await buildSet({ ...ctx, kind: 'card', crop: card }),
        full: await buildSet({ ...ctx, kind: 'full', crop: full }),
        thumb: await buildSet({ ...ctx, kind: 'thumb', crop: card }),
      })
    }
  }

  for (const carDir of readdirSync(OUT)) {
    for (const file of readdirSync(join(OUT, carDir))) {
      if (!written.has(join(carDir, file))) rmSync(join(OUT, carDir, file))
    }
  }

  writeFileSync(MANIFEST, manifestSource(media))
  if (sheetDir) await contactSheets(sheetDir, media)

  const kb = (n) => `${(n / 1024).toFixed(1)} KB`
  for (const kind of ['card', 'full', 'thumb']) {
    const biggest = sizes.filter((s) => s.kind === kind).sort((a, b) => b.bytes - a.bytes)[0]
    console.log(`largest ${kind}: ${kb(biggest.bytes)} (${biggest.file})`)
  }
  const phoneCards = sizes.filter((s) => s.kind === 'card' && s.width <= 640)
  console.log(`largest phone card (<= 640 w): ${kb(Math.max(...phoneCards.map((s) => s.bytes)))}`)
  const count = Object.values(media).reduce((n, list) => n + list.length, 0)
  console.log(`${count} photos, ${written.size} files`)
  for (const [file, why] of Object.entries(LEFT_OUT)) console.log(`left out ${file}: ${why}`)
}

main().catch((error) => {
  console.error(error)
  process.exitCode = 1
})
