/**
 * Light: the beam lights the signs.
 * Owner: SYSTEM.
 *
 * src/world/beam.ts writes the beam on <html> (--beam-x, --beam-y, --beam-s)
 * and notifies subscribers. Here every lit element (a sign, a plate) is kept
 * in one registry. One shared animation frame, run only while the beam moves,
 * the page scrolls or the viewport changes, reads the beam and the rect of
 * each lit element that is on screen (IntersectionObserver), then writes on
 * each:
 *   --lx, --ly  the beam position in px inside the element (may lie outside it)
 *   --ls        0..1, the beam strength faded by distance from the element
 * All reads happen first, then all writes: no layout thrash. Values that did
 * not change are not written again.
 *
 * Use: give the element the `lit` class (it draws the flare in index.css) and
 * register it with useLit(ref).
 */
import { useEffect, type RefObject } from 'react'
import { getBeam, subscribeBeam } from '../world/beam'

/** Class that draws the beam flare (see .lit::after in index.css). */
export const lit = 'lit'

interface Entry {
  visible: boolean
  lx: number
  ly: number
  ls: number
}

const registry = new Map<HTMLElement, Entry>()
let observer: IntersectionObserver | null = null
let frame = 0
let unsubscribe: (() => void) | null = null
let detachWindow: (() => void) | null = null

/** How far the light reaches from the beam, in px, for this viewport. */
export function reach(width: number, height: number): number {
  return Math.max(240, Math.min(680, 0.4 * Math.hypot(width, height)))
}

/** Strength 0..1 at an element: full over it, fading to 0 at `range` px away. */
export function strengthAt(
  beam: { x: number; y: number; strength: number },
  rect: { left: number; top: number; right: number; bottom: number },
  range: number,
): number {
  if (beam.strength <= 0) return 0
  const dx = Math.max(rect.left - beam.x, 0, beam.x - rect.right)
  const dy = Math.max(rect.top - beam.y, 0, beam.y - rect.bottom)
  const d = Math.hypot(dx, dy)
  if (d >= range) return 0
  const t = 1 - d / range
  return Math.min(1, beam.strength * t * t)
}

function update() {
  frame = 0
  if (registry.size === 0) return
  const beam = getBeam()
  const range = reach(window.innerWidth, window.innerHeight)

  // Read everything first.
  const writes: Array<[HTMLElement, Entry, number, number, number]> = []
  registry.forEach((entry, el) => {
    if (!entry.visible) return
    const r = el.getBoundingClientRect()
    const ls = Math.round(strengthAt(beam, r, range) * 100) / 100
    const lx = Math.round(beam.x - r.left)
    const ly = Math.round(beam.y - r.top)
    writes.push([el, entry, lx, ly, ls])
  })

  // Then write what changed.
  for (const [el, entry, lx, ly, ls] of writes) {
    if (ls === 0 && entry.ls === 0) continue
    if (ls !== entry.ls) {
      el.style.setProperty('--ls', String(ls))
      entry.ls = ls
    }
    if (lx !== entry.lx) {
      el.style.setProperty('--lx', `${lx}px`)
      entry.lx = lx
    }
    if (ly !== entry.ly) {
      el.style.setProperty('--ly', `${ly}px`)
      entry.ly = ly
    }
  }
}

function schedule() {
  if (frame || typeof window === 'undefined' || typeof window.requestAnimationFrame !== 'function') return
  frame = window.requestAnimationFrame(update)
}

function start() {
  if (typeof window === 'undefined') return
  if (typeof IntersectionObserver === 'function') {
    observer = new IntersectionObserver(
      (entries) => {
        for (const e of entries) {
          const entry = registry.get(e.target as HTMLElement)
          if (entry) entry.visible = e.isIntersecting
        }
        schedule()
      },
      { rootMargin: '64px' },
    )
  }
  unsubscribe = subscribeBeam(schedule)
  const onMove = () => schedule()
  window.addEventListener('scroll', onMove, { passive: true, capture: true })
  window.addEventListener('resize', onMove, { passive: true })
  detachWindow = () => {
    window.removeEventListener('scroll', onMove, { capture: true })
    window.removeEventListener('resize', onMove)
  }
}

function stop() {
  observer?.disconnect()
  observer = null
  unsubscribe?.()
  unsubscribe = null
  detachWindow?.()
  detachWindow = null
  if (frame) window.cancelAnimationFrame(frame)
  frame = 0
}

/** Register an element with the light. Returns the unregister function. */
export function registerLit(el: HTMLElement): () => void {
  if (registry.size === 0) start()
  // Without an IntersectionObserver every element counts as on screen.
  registry.set(el, { visible: observer === null, lx: NaN, ly: NaN, ls: 0 })
  observer?.observe(el)
  schedule()
  return () => {
    observer?.unobserve(el)
    registry.delete(el)
    if (registry.size === 0) stop()
  }
}

/** Light an element: registers ref.current while mounted. */
export function useLit(ref: RefObject<HTMLElement | null>): void {
  useEffect(() => {
    const el = ref.current
    if (!el) return
    return registerLit(el)
  }, [ref])
}

/** For tests: how many elements are lit right now. */
export function litCount(): number {
  return registry.size
}
