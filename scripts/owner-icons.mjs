// Owner app icons, made from the logo with sharp.
//
// The logo (src/assets/logo.jpg, 1548x472, artwork on pure black) is resized
// straight (its own ratio kept, nothing redrawn, cropped or recoloured) to 72%
// of the icon's width and centred on pure black. 72% keeps the whole logo
// inside the round safe zone, so the 512 icon also works as a maskable icon.
//
//   node scripts/owner-icons.mjs
//
// Writes public/owner-icon-192.png, public/owner-icon-512.png and
// public/owner-apple-touch-icon.png (180). Owner: OWNER.
import { fileURLToPath } from 'node:url'
import sharp from 'sharp'

const root = fileURLToPath(new URL('..', import.meta.url))
const LOGO = `${root}src/assets/logo.jpg`
const LOGO_W = 1548
const LOGO_H = 472
const FILL = 0.72
const BLACK = { r: 0, g: 0, b: 0 }

const ICONS = [
  { file: 'public/owner-icon-192.png', size: 192 },
  { file: 'public/owner-icon-512.png', size: 512 },
  { file: 'public/owner-apple-touch-icon.png', size: 180 },
]

const meta = await sharp(LOGO).metadata()
if (meta.width !== LOGO_W || meta.height !== LOGO_H) throw new Error(`Expected a ${LOGO_W}x${LOGO_H} logo, got ${meta.width}x${meta.height}`)

for (const { file, size } of ICONS) {
  // Width only: sharp keeps the logo's own ratio.
  const { data: logo, info } = await sharp(LOGO)
    .resize({ width: Math.round(size * FILL), kernel: 'lanczos3' })
    .png()
    .toBuffer({ resolveWithObject: true })
  const { width, height } = info
  await sharp({ create: { width: size, height: size, channels: 3, background: BLACK } })
    .composite([{ input: logo, left: Math.round((size - width) / 2), top: Math.round((size - height) / 2) }])
    .removeAlpha()
    .png({ compressionLevel: 9 })
    .toFile(`${root}${file}`)
  console.log(`${file}  ${size}x${size}  logo ${width}x${height}`)
}
