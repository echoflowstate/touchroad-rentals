/**
 * The logo: src/assets/logo.jpg as it is, on pure black with room around it.
 * Never redrawn, retyped, recoloured, cropped or stretched: straight resizes
 * only (width and height keep 1548:472). scripts/brand.mjs makes the resized
 * files in ./brand from the original. Exactly twice per page: header and footer.
 * Owner: SYSTEM.
 */
import { siteConfig } from '../site.config'
import logo160 from './brand/logo-160.webp'
import logo320 from './brand/logo-320.webp'
import logo480 from './brand/logo-480.webp'

export const LOGO_RATIO = 1548 / 472

export interface LogoProps {
  /** Height in px; the width follows the ratio. Default 32. */
  height?: number
  className?: string
  /** Addition: 'lazy' for a logo below the fold (the footer). Default 'eager'. */
  loading?: 'eager' | 'lazy'
}

export function Logo({ height = 32, className = '', loading = 'eager' }: LogoProps) {
  const width = Math.round(height * LOGO_RATIO)
  return (
    <span className={`inline-block bg-black ${className}`}>
      <img
        src={logo320}
        srcSet={`${logo160} 160w, ${logo320} 320w, ${logo480} 480w`}
        sizes={`${width}px`}
        width={width}
        height={height}
        alt={siteConfig.name}
        decoding="async"
        loading={loading}
        className="block"
      />
    </span>
  )
}
