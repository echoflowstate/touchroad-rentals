/**
 * A car's real photo from the manifest, or, when a car has no usable photo, a
 * calm panel with its name in type. Never a drawing.
 * Owner: SHOP.
 *
 * Width and height are always set (nothing shifts) and the frame is painted in
 * the photo's own average tone while it loads. Phones never fetch a card wider
 * than 640 px (at most 60 KB).
 */
import type { ReactNode } from 'react'
import { CAR_MEDIA } from '../media/manifest'
import type { CarPhoto, ImageSet } from '../media/types'
import type { CarId } from '../shared/types'

export type PhotoKind = 'card' | 'full' | 'thumb'

/** The widest card a phone may fetch. */
export const PHONE_CARD_MAX = 640
const PHONE = '(max-width: 767px)'

export function photosOf(carId: CarId): readonly CarPhoto[] {
  return CAR_MEDIA[carId] ?? []
}

export function leadPhoto(carId: CarId): CarPhoto | null {
  return photosOf(carId)[0] ?? null
}

/** Keep the srcset entries no wider than `max` px (at least the smallest one). */
export function srcsetUpTo(srcset: string, max: number): string {
  const entries = srcset.split(',').map((part) => part.trim())
  const keep = entries.filter((entry) => Number(/(\d+)w$/.exec(entry)?.[1] ?? 0) <= max)
  return (keep.length > 0 ? keep : entries.slice(0, 1)).join(', ')
}

export interface CarImageProps {
  photo: CarPhoto
  kind: PhotoKind
  /** The sizes attribute: how wide the image is drawn. */
  sizes: string
  /** The lead image of the page: fetched first, never lazy. */
  priority?: boolean
  /** Above the fold: not lazy, normal priority. */
  eager?: boolean
  /** 'cover' fills the frame (cards, thumbs); 'contain' letterboxes on black (gallery). */
  fit?: 'cover' | 'contain'
  /** Cap what phones fetch, px. */
  phoneMax?: number
  /** Override the alt (e.g. '' where a caption already names the car). */
  alt?: string
  className?: string
  imgClassName?: string
  draggable?: boolean
}

export function CarImage({
  photo,
  kind,
  sizes,
  priority = false,
  eager = false,
  fit = 'cover',
  phoneMax,
  alt,
  className = '',
  imgClassName = '',
  draggable,
}: CarImageProps) {
  const set: ImageSet = photo[kind]
  const priorityAttr: Record<string, string> = priority ? { fetchpriority: 'high' } : {}
  return (
    <picture className={className}>
      {phoneMax ? <source type="image/avif" media={PHONE} srcSet={srcsetUpTo(set.avif, phoneMax)} sizes={sizes} /> : null}
      {phoneMax ? <source type="image/webp" media={PHONE} srcSet={srcsetUpTo(set.webp, phoneMax)} sizes={sizes} /> : null}
      <source type="image/avif" srcSet={set.avif} sizes={sizes} />
      <source type="image/webp" srcSet={set.webp} sizes={sizes} />
      <img
        src={set.src}
        width={set.width}
        height={set.height}
        alt={alt ?? photo.alt}
        loading={priority || eager ? 'eager' : 'lazy'}
        decoding="async"
        draggable={draggable}
        className={`h-full w-full ${fit === 'cover' ? 'object-cover' : 'object-contain'} ${imgClassName}`}
        {...priorityAttr}
      />
    </picture>
  )
}

/** When a car has no usable photo: its name in type on a calm panel. */
export function NoPhoto({ title, size = 'md', className = '' }: { title: string; size?: 'sm' | 'md'; className?: string }) {
  return (
    <div
      className={`flex h-full w-full items-center justify-center bg-asphalt-800 p-3 text-center font-display font-extrabold leading-tight text-silver-light ${
        size === 'sm' ? 'text-[0.6rem]' : 'text-xl md:text-2xl'
      } ${className}`}
    >
      <span>{title}</span>
    </div>
  )
}

/** A 5:3 frame holding a car's lead photo (or its calm panel). */
export function CarFrame({
  carId,
  title,
  kind,
  sizes,
  priority,
  eager,
  phoneMax,
  alt,
  className = '',
  imgClassName = '',
  children,
}: {
  carId: CarId
  title: string
  kind: 'card' | 'thumb'
  sizes: string
  priority?: boolean
  eager?: boolean
  phoneMax?: number
  alt?: string
  className?: string
  imgClassName?: string
  children?: ReactNode
}) {
  const photo = leadPhoto(carId)
  return (
    <div className={`relative aspect-[5/3] overflow-hidden ${className}`} style={{ backgroundColor: photo?.tone ?? undefined }}>
      {photo ? (
        <CarImage
          photo={photo}
          kind={kind}
          sizes={sizes}
          priority={priority}
          eager={eager}
          phoneMax={phoneMax}
          alt={alt}
          imgClassName={imgClassName}
        />
      ) : (
        <NoPhoto title={title} size={kind === 'thumb' ? 'sm' : 'md'} />
      )}
      {children}
    </div>
  )
}
