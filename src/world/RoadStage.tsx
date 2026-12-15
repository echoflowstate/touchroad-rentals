/**
 * RoadStage: the hero's world. Owner: WORLD. SHOP places it behind the hero.
 * Paints the committed poster first; after first paint, when WebGL works and
 * motion is allowed, lazy-loads the three.js scene (its own chunk) and fades
 * the canvas in over the poster. One WebGL context for the whole site.
 * The stage never takes input: the beam listens on window.
 */
import { useEffect, useRef } from 'react'
import { useReducedMotion } from '../system/motion'
import { getBeam, startBeam, subscribeBeam, type BeamState } from './beam'
import roadP720Avif from './poster/road-p-720.avif'
import roadP720Webp from './poster/road-p-720.webp'
import road800Avif from './poster/road-800.avif'
import road800Webp from './poster/road-800.webp'
import road1600Avif from './poster/road-1600.avif'
import road1600Webp from './poster/road-1600.webp'

export interface RoadStageProps {
  className?: string
}

/** Phones held upright get the poster framed for them (the live scene frames the same way). */
const PORTRAIT = '(max-aspect-ratio: 4/5)'
/** React 18 does not know fetchPriority yet; the lowercase attribute passes straight through. */
const HIGH_PRIORITY = { fetchpriority: 'high' } as Record<string, string>

export function RoadStage({ className = '' }: RoadStageProps) {
  const host = useRef<HTMLDivElement>(null)
  const still = useReducedMotion()

  useEffect(() => startBeam(), [])

  useEffect(() => {
    const el = host.current
    if (!el || still || !canTryWebGL()) return
    let cancelled = false
    let unmount: (() => void) | null = null
    const cancelWait = afterFirstPaint(() => {
      import('./scene/stage')
        .then(({ mountStage }) => {
          if (!cancelled) unmount = mountStage(el)
        })
        .catch(() => {
          // No WebGL after all (or the chunk failed): the poster stays, which is the designed fallback.
        })
    })
    return () => {
      cancelled = true
      cancelWait()
      unmount?.()
    }
  }, [still])

  return (
    <div
      ref={host}
      className={`pointer-events-none absolute inset-0 select-none overflow-hidden bg-asphalt ${className}`}
      aria-hidden="true"
    >
      <picture>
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
