/**
 * Small derived words the storefront repeats. Every figure is read from the data.
 * Owner: SHOP.
 */
import type { Car } from '../data/fleet'
import { fill, siteConfig } from '../site.config'

/** 'from 144 ratings'. */
export function ratingCount(car: Car): string {
  const { count } = car.rating
  return `from ${count} ${count === 1 ? 'rating' : 'ratings'}`
}

/** '4.97 from 144 ratings'. */
export function ratingText(car: Car): string {
  return `${car.rating.average.toFixed(2)} ${ratingCount(car)}`
}

/** The hero line with {count} filled from the cars offered right now. */
export function heroLine(count: number): string {
  return fill(siteConfig.copy.hero, { count })
}

/** Scroll to an element by id, smoothly unless motion is reduced. */
export function scrollToId(id: string, reduced: boolean): void {
  const el = document.getElementById(id)
  if (!el) return
  el.scrollIntoView({ behavior: reduced ? 'auto' : 'smooth', block: 'start' })
}
