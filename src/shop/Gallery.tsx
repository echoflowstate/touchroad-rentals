/**
 * The car's photos on black: swipe (CSS scroll snap), a counter, thumbnails,
 * previous and next on desktop, and full screen on tap (a dialog: swipe,
 * arrows, Escape, focus kept inside and handed back). The lead photo loads
 * first; the rest are lazy. Width and height are always set.
 * Owner: SHOP.
 */
import { useCallback, useEffect, useRef, useState, type KeyboardEvent } from 'react'
import { createPortal } from 'react-dom'
import type { Car } from '../data/fleet'
import type { CarPhoto } from '../media/types'
import { Icon } from '../system/icons'
import { useReducedMotion } from '../system/motion'
import { CarImage, NoPhoto, photosOf } from './Photo'

function useStrip(count: number) {
  const ref = useRef<HTMLDivElement>(null)
  const [index, setIndex] = useState(0)
  const frame = useRef(0)
  const reduced = useReducedMotion()

  const onScroll = useCallback(() => {
    cancelAnimationFrame(frame.current)
    frame.current = requestAnimationFrame(() => {
      const el = ref.current
      if (!el || el.clientWidth === 0) return
      setIndex(Math.max(0, Math.min(count - 1, Math.round(el.scrollLeft / el.clientWidth))))
    })
  }, [count])

  useEffect(() => () => cancelAnimationFrame(frame.current), [])

  const go = useCallback(
    (i: number, instant = false) => {
      const el = ref.current
      const next = Math.max(0, Math.min(count - 1, i))
      setIndex(next)
      if (!el) return
      if (typeof el.scrollTo === 'function') el.scrollTo({ left: next * el.clientWidth, behavior: instant || reduced ? 'auto' : 'smooth' })
      else el.scrollLeft = next * el.clientWidth
    },
    [count, reduced],
  )
  return { ref, index, onScroll, go }
}

export function Gallery({ car }: { car: Car }) {
  const photos = photosOf(car.id)
  if (photos.length === 0) {
    return (
      <div className="mx-auto aspect-[5/3] w-full max-w-[min(100%,calc(70vh*5/3))] md:rounded-[1.1rem] md:overflow-hidden">
        <NoPhoto title={car.title} />
      </div>
    )
  }
  return <PhotoGallery car={car} photos={photos} />
}

function PhotoGallery({ car, photos }: { car: Car; photos: readonly CarPhoto[] }) {
  const n = photos.length
  const strip = useStrip(n)
  const [full, setFull] = useState<number | null>(null)
  const slideButtons = useRef<(HTMLButtonElement | null)[]>([])

  const onKey = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key === 'ArrowRight') {
      e.preventDefault()
      strip.go(strip.index + 1)
    } else if (e.key === 'ArrowLeft') {
      e.preventDefault()
      strip.go(strip.index - 1)
    }
  }

  const closeFull = (at: number) => {
    setFull(null)
    strip.go(at, true)
    requestAnimationFrame(() => slideButtons.current[at]?.focus({ preventScroll: true }))
  }

  return (
    <section aria-label={`${car.title} photos`} aria-roledescription="carousel" className="relative">
      <div className="relative mx-auto w-full max-w-[min(100%,calc(70vh*5/3))]">
        <div
          ref={strip.ref}
          onScroll={strip.onScroll}
          onKeyDown={onKey}
          className="snap-strip flex snap-x snap-mandatory overflow-x-auto bg-black md:rounded-[1.1rem]"
        >
          {photos.map((photo, i) => (
            <div
              key={photo.id}
              role="group"
              aria-roledescription="slide"
              aria-label={`${i + 1} of ${n}`}
              className="relative aspect-[5/3] w-full shrink-0 snap-center snap-always"
            >
              <button
                ref={(el) => {
                  slideButtons.current[i] = el
                }}
                type="button"
                onClick={() => setFull(i)}
                aria-label={`${photo.alt}. Photo ${i + 1} of ${n}, open full screen`}
                className="block h-full w-full cursor-zoom-in focus-visible:outline-offset-[-4px]"
              >
                <CarImage
                  photo={photo}
                  kind="full"
                  fit="contain"
                  sizes="(min-width: 1280px) 1200px, 100vw"
                  priority={i === 0}
                  alt=""
                  draggable={false}
                />
              </button>
            </div>
          ))}
        </div>

        <span
          aria-hidden="true"
          className="plate plate-black pointer-events-none absolute bottom-3 right-3 px-2.5 py-1 font-display text-[0.8125rem] font-bold tabular-nums [--bw:1.5px] [--inset:3px] [--r:0.4rem]"
        >
          {strip.index + 1} / {n}
        </span>
        <p className="sr-only" aria-live="polite">
          Photo {strip.index + 1} of {n}
        </p>

        {n > 1 ? (
          <>
            <StepButton dir="left" onClick={() => strip.go(strip.index - 1)} disabled={strip.index === 0} className="absolute left-3 top-1/2 hidden -translate-y-1/2 md:flex" />
            <StepButton dir="right" onClick={() => strip.go(strip.index + 1)} disabled={strip.index === n - 1} className="absolute right-3 top-1/2 hidden -translate-y-1/2 md:flex" />
          </>
        ) : null}
      </div>

      {n > 1 ? (
        <div className="mt-3 px-5 sm:px-7 md:mt-4 md:px-0">
          <ul className="snap-strip flex gap-2 overflow-x-auto p-0.5 pb-1 md:mx-auto md:w-max md:max-w-full" aria-label="Photos">
            {photos.map((photo, i) => (
              <li key={photo.id} className="shrink-0">
                <button
                  type="button"
                  onClick={() => strip.go(i)}
                  aria-label={`Show photo ${i + 1}: ${photo.alt}`}
                  aria-current={i === strip.index ? 'true' : undefined}
                  className={`block w-[4.5rem] overflow-hidden rounded-[0.45rem] transition-[opacity,box-shadow] duration-150 ease-metal md:w-[5.5rem] ${
                    i === strip.index ? 'opacity-100 shadow-[0_0_0_2px_#F4F4F0]' : 'opacity-55 hover:opacity-90'
                  }`}
                  style={{ backgroundColor: photo.tone }}
                >
                  <span className="block aspect-[5/3]">
                    <CarImage photo={photo} kind="thumb" sizes="88px" alt="" draggable={false} />
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      {full !== null ? <Lightbox car={car} photos={photos} start={full} onClose={closeFull} /> : null}
    </section>
  )
}

function StepButton({
  dir,
  onClick,
  disabled,
  className = '',
  label,
}: {
  dir: 'left' | 'right'
  onClick: () => void
  disabled?: boolean
  className?: string
  label?: string
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-label={label ?? (dir === 'left' ? 'Previous photo' : 'Next photo')}
      className={`h-12 w-12 items-center justify-center rounded-full bg-black/70 text-line ring-1 ring-white/25 transition-opacity duration-150 ease-metal hover:bg-black disabled:opacity-0 ${className}`}
    >
      <Icon name={dir === 'left' ? 'chevron-left' : 'chevron-right'} size={24} />
    </button>
  )
}

const FOCUSABLE = 'button:not([disabled]), [href], [tabindex]:not([tabindex="-1"])'

function Lightbox({
  car,
  photos,
  start,
  onClose,
}: {
  car: Car
  photos: readonly CarPhoto[]
  start: number
  onClose: (at: number) => void
}) {
  const n = photos.length
  const strip = useStrip(n)
  const dialog = useRef<HTMLDivElement>(null)
  const closeBtn = useRef<HTMLButtonElement>(null)
  const { go } = strip

  useEffect(() => {
    go(start, true)
    closeBtn.current?.focus({ preventScroll: true })
    const body = document.body
    const before = body.style.overflow
    body.style.overflow = 'hidden'
    return () => {
      body.style.overflow = before
    }
  }, [go, start])

  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key === 'Escape') {
      e.preventDefault()
      e.stopPropagation()
      onClose(strip.index)
    } else if (e.key === 'ArrowRight') {
      e.preventDefault()
      strip.go(strip.index + 1)
    } else if (e.key === 'ArrowLeft') {
      e.preventDefault()
      strip.go(strip.index - 1)
    } else if (e.key === 'Tab') {
      const items = Array.from(dialog.current?.querySelectorAll<HTMLElement>(FOCUSABLE) ?? [])
      if (items.length === 0) return
      const first = items[0]
      const last = items[items.length - 1]
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault()
        last.focus()
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault()
        first.focus()
      }
    }
  }

  return createPortal(
    <div
      ref={dialog}
      role="dialog"
      aria-modal="true"
      aria-label={`${car.title} photos, full screen`}
      onKeyDown={onKeyDown}
      className="fixed inset-0 z-[70] flex animate-fade-in flex-col bg-black text-line"
    >
      <div className="flex items-center justify-between gap-3 px-4 pb-2 pt-[max(0.75rem,env(safe-area-inset-top))]">
        <p className="font-display text-[0.9375rem] font-bold tabular-nums" aria-live="polite">
          {strip.index + 1} / {n}
        </p>
        <button
          ref={closeBtn}
          type="button"
          onClick={() => onClose(strip.index)}
          aria-label="Close full screen"
          className="flex h-12 w-12 items-center justify-center rounded-full bg-white/10 hover:bg-white/20"
        >
          <Icon name="close" size={24} />
        </button>
      </div>
      <div className="relative min-h-0 flex-1">
        <div ref={strip.ref} onScroll={strip.onScroll} className="snap-strip flex h-full snap-x snap-mandatory overflow-x-auto">
          {photos.map((photo, i) => (
            <div
              key={photo.id}
              role="group"
              aria-roledescription="slide"
              aria-label={`${i + 1} of ${n}`}
              className="flex h-full w-full shrink-0 snap-center snap-always items-center justify-center"
            >
              <CarImage
                photo={photo}
                kind="full"
                fit="contain"
                sizes="100vw"
                eager={Math.abs(i - start) <= 1}
                className="block h-full w-full"
                draggable={false}
              />
            </div>
          ))}
        </div>
        {n > 1 ? (
          <>
            <StepButton dir="left" onClick={() => strip.go(strip.index - 1)} disabled={strip.index === 0} className="absolute left-3 top-1/2 flex -translate-y-1/2" />
            <StepButton dir="right" onClick={() => strip.go(strip.index + 1)} disabled={strip.index === n - 1} className="absolute right-3 top-1/2 flex -translate-y-1/2" />
          </>
        ) : null}
      </div>
      <p className="px-4 pb-[max(1rem,env(safe-area-inset-bottom))] pt-3 text-center text-[0.875rem] text-silver">{photos[strip.index]?.alt}</p>
    </div>,
    document.body,
  )
}
