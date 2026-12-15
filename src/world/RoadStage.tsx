/**
 * RoadStage: the hero's world. Owner: WORLD. SHOP places it behind the hero.
 * Paints the committed poster first; after first paint, when WebGL works and
 * motion is allowed, lazy-loads the three.js scene (its own chunk) and fades
 * the canvas in over the poster. One WebGL context for the whole site.
 * The stage never takes input: the beam listens on window.
 *
 * Phones (the windshield): the hero hands over its ROAD band. On resize (never
 * per frame) the stage measures the band against its own box and puts the
 * horizon a quarter of the way down it: in the live scene (StageAim), in the
 * phone poster (object-position), and as the light's rest area (setBeamArea).
 * Once the lights are on, the light sweeps across the band and back, once per
 * visit, never under reduced motion. From md up nothing of this applies.
 */
import { useEffect, useLayoutEffect, useRef } from 'react'
import { useReducedMotion } from '../system/motion'
import { getBeam, setBeamArea, startBeam, subscribeBeam, sweepBeam, type BeamState } from './beam'
import frames from './poster/frames.json'
import roadM720Avif from './poster/road-m-720.avif'
import roadM720Webp from './poster/road-m-720.webp'
import roadP720Avif from './poster/road-p-720.avif'
import roadP720Webp from './poster/road-p-720.webp'
import road800Avif from './poster/road-800.avif'
import road800Webp from './poster/road-800.webp'
import road1600Avif from './poster/road-1600.avif'
import road1600Webp from './poster/road-1600.webp'

/** The ROAD band as measured against the stage: px from the stage's top. */
export interface RoadBand {
  top: number
  bottom: number
  height: number
  /** Where the horizon is put, px from the stage's top. */
  horizon: number
}

export interface RoadStageProps {
  className?: string
  /** Phones: the hero's ROAD band (display: none from md up, which means no band). */
  band?: HTMLElement | null
  /** Told the band as measured (or null without one) each time it is measured. */
  onBand?: (band: RoadBand | null) => void
  /** Once the lights are on, sweep the light across the band and back (once per visit). */
  sweep?: boolean
}

/** Phones held upright get the poster framed for the ROAD band. */
const PHONE = '(max-width: 767.98px) and (max-aspect-ratio: 4/5)'
/** Tablets held upright get the tall poster (the live scene frames the same way). */
const PORTRAIT = '(max-aspect-ratio: 4/5)'
/** React 18 does not know fetchPriority yet; the lowercase attribute passes straight through. */
const HIGH_PRIORITY = { fetchpriority: 'high' } as Record<string, string>
/** The horizon sits this far down the ROAD band. */
export const BAND_HORIZON = 0.25
/** The lights are on this long after the stage mounts (the hero's ignite), ms. */
const LIGHTS_ON_MS = 1300
/** The sweep waits for the canvas to fade in, ms. */
const AFTER_FIRST_FRAME_MS = 350
const SWEPT_KEY = 'tr-road-swept'

export function RoadStage({ className = '', band = null, onBand, sweep = false }: RoadStageProps) {
  const host = useRef<HTMLDivElement>(null)
  const still = useReducedMotion()
  const aim = useRef<{ horizon: number | null }>({ horizon: null })
  const told = useRef(onBand)
  useEffect(() => {
    told.current = onBand
  })

  useEffect(() => startBeam(), [])

  // The band, measured against the stage on mount and whenever either changes size. No per-frame reads.
  useLayoutEffect(() => {
    const el = host.current
    if (!el) return
    const measure = () => {
      const img = el.querySelector('img')
      const box = el.getBoundingClientRect()
      const r = band && band.offsetHeight > 0 ? band.getBoundingClientRect() : null
      if (!r || box.height <= 0) {
        aim.current.horizon = null
        delete el.dataset.horizon
        if (img) {
          img.style.objectPosition = ''
          delete img.dataset.horizon
        }
        setBeamArea(null)
        told.current?.(null)
        return
      }
      const top = r.top - box.top
      const horizonPx = top + r.height * BAND_HORIZON
      aim.current.horizon = horizonPx / box.height
      el.dataset.horizon = aim.current.horizon.toFixed(4)
      if (img) placePoster(img, box, horizonPx)
      setBeamArea({ x: box.left, y: r.top + window.scrollY, width: box.width, height: r.height })
      told.current?.({ top, bottom: top + r.height, height: r.height, horizon: horizonPx })
    }
    measure()
    // Where ResizeObserver is missing (old browsers), a window resize is the next best signal.
    const ro = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(measure)
    ro?.observe(el)
    if (band) ro?.observe(band)
    if (!ro) window.addEventListener('resize', measure, { passive: true })
    let live = true
    document.fonts?.ready.then(() => live && measure()).catch(() => undefined)
    return () => {
      live = false
      ro?.disconnect()
      window.removeEventListener('resize', measure)
      setBeamArea(null)
    }
  }, [band])

  useEffect(() => {
    const el = host.current
    if (!el || still) return
    const mountedAt = performance.now()
    let timer = 0
    const sweepSoon = () => {
      if (!sweep) return
      window.clearTimeout(timer)
      const wait = Math.max(AFTER_FIRST_FRAME_MS, mountedAt + LIGHTS_ON_MS - performance.now())
      timer = window.setTimeout(sweepOnce, wait)
    }
    if (!canTryWebGL()) {
      sweepSoon()
      return () => window.clearTimeout(timer)
    }
    let cancelled = false
    let unmount: (() => void) | null = null
    const cancelWait = afterFirstPaint(() => {
      import('./scene/stage')
        .then(({ mountStage }) => {
          if (!cancelled) unmount = mountStage(el, { aim: aim.current, onFirstFrame: sweepSoon })
        })
        .catch(() => {
          // No WebGL after all (or the chunk failed): the poster stays, which is the designed fallback.
          if (!cancelled) sweepSoon()
        })
    })
    return () => {
      cancelled = true
      cancelWait()
      window.clearTimeout(timer)
      unmount?.()
    }
  }, [still, sweep])

  return (
    <div
      ref={host}
      className={`pointer-events-none absolute inset-0 select-none overflow-hidden bg-asphalt ${className}`}
      aria-hidden="true"
      data-road-stage=""
    >
      <picture>
        <source type="image/avif" media={PHONE} srcSet={`${roadM720Avif} 720w`} sizes="100vw" width={720} height={1280} />
        <source type="image/webp" media={PHONE} srcSet={`${roadM720Webp} 720w`} sizes="100vw" width={720} height={1280} />
        <source type="image/avif" media={PORTRAIT} srcSet={`${roadP720Avif} 720w`} sizes="100vw" width={720} height={1280} />
        <source type="image/webp" media={PORTRAIT} srcSet={`${roadP720Webp} 720w`} sizes="100vw" width={720} height={1280} />
        <source type="image/avif" srcSet={`${road800Avif} 800w, ${road1600Avif} 1600w`} sizes="100vw" />
        <source type="image/webp" srcSet={`${road800Webp} 800w, ${road1600Webp} 1600w`} sizes="100vw" />
        <img
          src={road1600Webp}
          width={1600}
          height={1000}
          alt=""
          decoding="async"
          draggable={false}
          {...HIGH_PRIORITY}
          className="absolute inset-0 h-full w-full object-cover"
        />
      </picture>
    </div>
  )
}

/**
 * The live light for anything that wants it: starts the beam (idempotent) and
 * calls `onFrame` every frame the beam moves, without re-rendering. Returns
 * the live beam (one object, updated in place).
 */
export function useBeam(onFrame?: (b: Readonly<BeamState>) => void): Readonly<BeamState> {
  const latest = useRef(onFrame)
  useEffect(() => {
    latest.current = onFrame
  })
  useEffect(() => {
    const stop = startBeam()
    const off = subscribeBeam((b) => latest.current?.(b))
    return () => {
      off()
      stop()
    }
  }, [])
  return getBeam()
}

/** The sweep, once per visit (this tab), only while the page is at the top. */
function sweepOnce() {
  try {
    if (window.sessionStorage.getItem(SWEPT_KEY)) return
  } catch {
    // No storage: the sweep may play again next visit, which is harmless.
  }
  if (window.scrollY > 40) return
  if (!sweepBeam()) return
  try {
    window.sessionStorage.setItem(SWEPT_KEY, '1')
  } catch {
    // as above
  }
}

/**
 * Puts the poster's horizon at `horizonPx` (from the stage's top) where cover
 * allows it: the poster in use is known from the same media queries as the
 * <picture>, and its horizon from frames.json (what scripts/poster.mjs rendered).
 */
function placePoster(img: HTMLImageElement, box: DOMRect, horizonPx: number) {
  const match = (q: string) => !!window.matchMedia?.(q).matches
  const frame = match(PHONE) ? frames['road-m'] : match(PORTRAIT) ? frames['road-p'] : frames.road
  const scale = Math.max(box.width / frame.width, box.height / frame.height)
  const height = frame.height * scale
  const offset = Math.min(0, Math.max(box.height - height, horizonPx - frame.horizon * height))
  img.style.objectPosition = `50% ${offset.toFixed(1)}px`
  img.dataset.horizon = String(frame.horizon)
}

/** WebGL2 exists and the visitor has not asked to save data. Never creates a context to find out. */
function canTryWebGL(): boolean {
  if (typeof window === 'undefined' || typeof WebGL2RenderingContext === 'undefined') return false
  const nav = navigator as Navigator & { connection?: { saveData?: boolean } }
  return !nav.connection?.saveData
}

/** Run `fn` once the page has painted and gone quiet: after load, in idle time. */
function afterFirstPaint(fn: () => void): () => void {
  let idle = 0
  let timer = 0
  const ric = window.requestIdleCallback?.bind(window)
  const schedule = () => {
    if (ric) idle = ric(fn, { timeout: 1500 })
    else timer = window.setTimeout(fn, 200)
  }
  const onLoad = () => schedule()
  if (document.readyState === 'complete') schedule()
  else window.addEventListener('load', onLoad, { once: true })
  return () => {
    window.removeEventListener('load', onLoad)
    if (idle) window.cancelIdleCallback?.(idle)
    if (timer) window.clearTimeout(timer)
  }
}
