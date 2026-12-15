/**
 * Brand files from src/assets/logo.jpg (1548x472), made with sharp.
 * Owner: SYSTEM. Run: node scripts/brand.mjs
 *
 * The logo is used as it is: never redrawn, retyped, recoloured, cropped or
 * stretched. Straight resizes only (1548:472 kept), padded with pure black
 * (the logo's own ground), nothing else added.
 *
 * Writes:
 *   public/favicon.png (48), public/favicon-32.png (32)
 *   public/apple-touch-icon.png (180)
 *   public/icon-192.png, public/icon-512.png (logo inside the maskable safe zone)
 *   public/og.png (1200x630)
 *   public/site.webmanifest (names and description from src/site.config.ts)
 *   src/system/brand/logo-{160,320,480}.webp (what the Logo component shows)
 */
import { mkdirSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import sharp from 'sharp'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..')
const SOURCE = join(ROOT, 'src/assets/logo.jpg')
const PUBLIC = join(ROOT, 'public')
const LOGOS = join(ROOT, 'src/system/brand')
const BLACK = { r: 0, g: 0, b: 0, alpha: 1 }

const { siteConfig } = await import('../src/site.config.ts')

const meta = await sharp(SOURCE).metadata()
if (meta.width !== 1548 || meta.height !== 472) {
  throw new Error(`Expected the 1548x472 logo, found ${meta.width}x${meta.height}`)
}
const RATIO = meta.width / meta.height

/** The logo at `width` px wide, its height from the ratio: a straight resize. */
function resized(width) {
  const height = Math.round(width / RATIO)
  return { height, image: sharp(SOURCE).resize(width, height, { fit: 'fill', kernel: 'lanczos3' }) }
}

/** The logo `logoWidth` px wide, centred on a black canvas `w` x `h`. */
async function onBlack(w, h, logoWidth) {
  const { height, image } = resized(logoWidth)
  const left = Math.floor((w - logoWidth) / 2)
  const top = Math.floor((h - height) / 2)
  return image
    .extend({ left, right: w - logoWidth - left, top, bottom: h - height - top, background: BLACK })
    .flatten({ background: BLACK })
    .png({ compressionLevel: 9 })
    .toBuffer()
}

function write(path, buffer) {
  mkdirSync(dirname(path), { recursive: true })
  writeFileSync(path, buffer)
  console.log(`wrote ${path.replace(`${ROOT}/`, '')} (${buffer.length} bytes)`)
}

// Square icons: the logo fills ~92% of a favicon (it has to be read at 16 px),
// ~84% of the touch icon, and 76% of the app icons so it sits inside the
// maskable safe circle (a 3.28:1 box of that width fits a circle of 80%).
const squares = [
  ['favicon.png', 48, 44],
  ['favicon-32.png', 32, 30],
  ['apple-touch-icon.png', 180, 152],
  ['icon-192.png', 192, 146],
  ['icon-512.png', 512, 389],
]
for (const [name, size, logoWidth] of squares) {
  write(join(PUBLIC, name), await onBlack(size, size, logoWidth))
}

// Share card: the logo alone on black with generous room.
write(join(PUBLIC, 'og.png'), await onBlack(1200, 630, 780))

// The Logo component's files: straight resizes, WebP.
for (const width of [160, 320, 480]) {
  const { image } = resized(width)
  write(join(LOGOS, `logo-${width}.webp`), await image.webp({ quality: 92, smartSubsample: true, effort: 6 }).toBuffer())
}

const manifest = {
  name: siteConfig.name,
  short_name: siteConfig.shortName,
  description: siteConfig.meta.description,
  start_url: '/',
  scope: '/',
  display: 'standalone',
  background_color: '#000000',
  theme_color: '#000000',
  icons: [
    { src: '/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
    { src: '/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
    { src: '/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
  ],
}
write(join(PUBLIC, 'site.webmanifest'), Buffer.from(`${JSON.stringify(manifest, null, 2)}\n`))
