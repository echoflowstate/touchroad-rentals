/**
 * The logo: src/assets/logo.jpg as it is, on pure black with room around it.
 * Never redrawn, retyped, recoloured, cropped or stretched: straight resizes
 * only (width and height keep 1548:472). Exactly twice per page: header and footer.
 * Owner: SYSTEM.
 */
import logoUrl from '../assets/logo.jpg'

export const LOGO_RATIO = 1548 / 472

export function Logo({ height = 32, className = '' }: { height?: number; className?: string }) {
  const width = Math.round(height * LOGO_RATIO)
  return (
    <span className={`inline-block bg-black ${className}`}>
      <img src={logoUrl} width={width} height={height} alt="Touch Road Rentals" decoding="async" />
    </span>
  )
}
