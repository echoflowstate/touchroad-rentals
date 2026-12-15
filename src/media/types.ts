/**
 * The photo manifest contract. scripts/media.mjs (SHOP) writes
 * src/media/manifest.ts from the originals in src/assets/cars/<id>/.
 * Every card uses one 5:3 aspect ratio with the whole car in frame.
 */
import type { CarId } from '../shared/types'

export interface ImageSet {
  /** 'url 480w, url 960w' */
  avif: string
  webp: string
  /** Fallback src (the middle WebP). */
  src: string
  width: number
  height: number
}

export interface CarPhoto {
  /** Original file id, e.g. '2c'. */
  id: string
  carId: CarId
  /** Factual alt: car title and view, e.g. '2024 Ford Explorer ST-Line, front three-quarter view'. */
  alt: string
  /** The photo's average colour ('#2b2c2e'): the frame behind it while it loads, so nothing flashes. */
  tone: string
  /** 5:3 crop for cards and the hero row. */
  card: ImageSet
  /** Gallery slides (letterboxed on black when not 5:3) and full screen: the largest clean crop, never wider than the source. */
  full: ImageSet
  /** Small 5:3 thumbnail. */
  thumb: ImageSet
}

export type CarMedia = Record<CarId, CarPhoto[]>
